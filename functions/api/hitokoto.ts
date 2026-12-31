import { apiResponse, errorResponse, getRequestId } from "../lib/api";
import { cachedResponse } from "../lib/cache";
import { fetchJson } from "../lib/http";
import { hitokotoCacheUrl, loadContentSection } from "../lib/siteContent";
import type { PagesContext } from "../lib/types";

interface HitokotoResponse {
  hitokoto?: string;
  from?: string;
}

export const onRequestGet = async (context: PagesContext) => {
  const requestId = getRequestId(context.request);
  try {
    const { content: hitokoto, revision } = await loadContentSection(context.env.DB, "hitokoto");
    if (hitokoto.mode === "fixed") {
      return await cachedResponse(hitokotoCacheUrl(context.request, revision), 86400, context, async () => {
        return apiResponse({
          hitokoto: hitokoto.fixedText || hitokoto.fallbackText,
          from: hitokoto.fixedFrom || hitokoto.fallbackFrom,
        }, requestId, {}, "public, max-age=86400, stale-while-revalidate=604800");
      });
    }

    return await cachedResponse(hitokotoCacheUrl(context.request, revision), 3600, context, async () => {
      try {
        const upstream = new URL("https://v1.hitokoto.cn");
        hitokoto.categories.forEach((category) => upstream.searchParams.append("c", category));
        const payload = await fetchJson<HitokotoResponse>(upstream, {}, 5000);
        if (!payload.hitokoto?.trim()) throw new Error("一言响应缺少文本");
        return apiResponse({
          hitokoto: payload.hitokoto.trim(),
          from: payload.from?.trim() || hitokoto.fallbackFrom,
        }, requestId, {}, "public, max-age=3600, stale-while-revalidate=86400");
      } catch {
        return apiResponse({
          hitokoto: hitokoto.fallbackText,
          from: hitokoto.fallbackFrom,
        }, requestId, {}, "no-store");
      }
    });
  } catch (error) {
    return errorResponse(error, requestId);
  }
};
