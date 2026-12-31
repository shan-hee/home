import { ApiError, errorResponse, getRequestId } from "../lib/api";
import { requireOwnerSession } from "../lib/auth";
import { fetchWithTimeout, securityHeaders } from "../lib/http";
import { remoteWallpaperImageUrl } from "../lib/wallpaper";
import type { PagesContext } from "../lib/types";

const MAX_DOWNLOAD_SIZE = 50 * 1024 * 1024;
const MAX_REDIRECTS = 2;
const imageTypes = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/avif", "avif"],
]);

const createSizeLimitedStream = (maxBytes: number) => {
  let total = 0;
  return new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      total += chunk.byteLength;
      if (total > maxBytes) {
        controller.error(new ApiError(413, "WALLPAPER_DOWNLOAD_TOO_LARGE", "壁纸文件超过 50MB"));
        return;
      }
      controller.enqueue(chunk);
    },
  });
};

export const onRequestGet = async (context: PagesContext) => {
  const requestId = getRequestId(context.request);
  try {
    await requireOwnerSession(context.request, context.env, context.waitUntil);
    const initialSource = remoteWallpaperImageUrl(new URL(context.request.url).searchParams.get("url"));
    if (!initialSource) throw new ApiError(400, "WALLPAPER_URL_INVALID", "壁纸下载地址无效");
    let source: string = initialSource;

    let response: Response | null = null;
    for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect += 1) {
      try {
        response = await fetchWithTimeout(source, {
          headers: { accept: "image/avif,image/webp,image/png,image/jpeg" },
          redirect: "manual",
        }, 15000);
      } catch {
        throw new ApiError(502, "WALLPAPER_DOWNLOAD_FAILED", "壁纸暂时无法下载");
      }

      if ([301, 302, 303, 307, 308].includes(response.status)) {
        await response.body?.cancel();
        if (redirect === MAX_REDIRECTS) {
          throw new ApiError(502, "WALLPAPER_DOWNLOAD_FAILED", "壁纸下载重定向次数过多");
        }
        const location = response.headers.get("location");
        const nextUrl = location ? remoteWallpaperImageUrl(new URL(location, source).toString()) : null;
        if (!nextUrl) throw new ApiError(400, "WALLPAPER_URL_INVALID", "壁纸下载地址无效");
        source = nextUrl;
        response = null;
        continue;
      }
      break;
    }

    if (!response || !response.ok || !response.body) {
      await response?.body?.cancel();
      throw new ApiError(502, "WALLPAPER_DOWNLOAD_FAILED", "壁纸暂时无法下载");
    }

    const contentType = response.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase() || "";
    const extension = imageTypes.get(contentType);
    const declaredSize = Number(response.headers.get("content-length") || 0);
    if (!extension || (Number.isFinite(declaredSize) && declaredSize > MAX_DOWNLOAD_SIZE)) {
      await response.body.cancel();
      throw new ApiError(415, "WALLPAPER_DOWNLOAD_INVALID", "壁纸文件格式或大小无效");
    }

    const headers = new Headers({
      "cache-control": "private, no-store",
      "content-disposition": `attachment; filename="wallpaper.${extension}"`,
      "content-type": contentType,
      "x-request-id": requestId,
    });
    if (Number.isFinite(declaredSize) && declaredSize > 0) {
      headers.set("content-length", String(declaredSize));
    }
    Object.entries(securityHeaders).forEach(([name, value]) => headers.set(name, value));
    const limitedBody = response.body.pipeThrough(createSizeLimitedStream(MAX_DOWNLOAD_SIZE));
    return new Response(limitedBody, { headers });
  } catch (error) {
    return errorResponse(error, requestId);
  }
};
