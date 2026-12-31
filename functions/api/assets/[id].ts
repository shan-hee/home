import { ApiError, errorResponse, getRequestId } from "../../lib/api";
import { cachedResponse } from "../../lib/cache";
import { assetCacheUrl, UUID_PATTERN } from "../../lib/siteContent";
import type { PagesContext } from "../../lib/types";

interface AssetRow {
  object_key: string;
  mime_type: string;
  original_name: string;
  size_bytes: number;
}

type AssetKind = "wallpaper" | "site_icon";

const MAX_EDGE_CACHE_BYTES = 10 * 1024 * 1024;

const routeId = (context: PagesContext) => {
  const value = context.params?.id;
  return (Array.isArray(value) ? value[0] : value)?.trim() || "";
};

export const onRequestGet = async (context: PagesContext) => {
  const requestId = getRequestId(context.request);
  const id = routeId(context);
  const url = new URL(context.request.url);
  const download = url.searchParams.get("download") === "1";
  const kind: AssetKind = url.searchParams.get("kind") === "site-icon" ? "site_icon" : "wallpaper";
  try {
    if (!UUID_PATTERN.test(id)) {
      throw new ApiError(404, "ASSET_NOT_FOUND", "资源不存在");
    }
    const cacheUrl = assetCacheUrl(context.request, id, kind, download);
    return await cachedResponse(cacheUrl, 31536000, context, async () => {
      const asset = await context.env.DB.prepare(
        "SELECT object_key, mime_type, original_name, size_bytes FROM assets WHERE id = ? AND kind = ?",
      ).bind(id, kind).first<AssetRow>();
      if (!asset) throw new ApiError(404, "ASSET_NOT_FOUND", "资源不存在");
      const object = await context.env.ASSET_BUCKET.get(asset.object_key);
      if (!object) throw new ApiError(404, "ASSET_OBJECT_NOT_FOUND", "资源文件不存在");
      const contentType = object.httpMetadata?.contentType || asset.mime_type;
      const contentLength = Number.isFinite(object.size) && object.size > 0
        ? object.size
        : Number(asset.size_bytes || 0);
      const headers = new Headers({
        "content-type": contentType,
        "cache-control": "public, max-age=31536000, immutable",
        etag: object.httpEtag,
        "x-content-type-options": "nosniff",
        "x-request-id": requestId,
      });
      if (contentLength > 0) headers.set("content-length", String(contentLength));
      if (contentType.toLowerCase().startsWith("image/svg+xml")) {
        headers.set("content-security-policy", "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:");
        headers.set("referrer-policy", "no-referrer");
        headers.set("x-frame-options", "DENY");
      }
      if (download) headers.set("content-disposition", `attachment; filename="asset"; filename*=UTF-8''${encodeURIComponent(asset.original_name)}`);
      return new Response(object.body, { headers });
    }, { maxCacheBytes: MAX_EDGE_CACHE_BYTES });
  } catch (error) {
    return errorResponse(error, requestId);
  }
};
