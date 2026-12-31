import { apiResponse, errorResponse, getRequestId } from "../lib/api";
import { cachedResponse } from "../lib/cache";
import { fetchJson } from "../lib/http";
import { hitokotoCacheUrl, loadContentSection } from "../lib/siteContent";
import type { PagesContext } from "../lib/types";

interface HitokotoResponse {
  hitokoto?: string;
  from?: string;
}

const fetchRemoteHitokoto = async (
  categories: string[],
  fallbackText: string,
  fallbackFrom: string,
) => {
  try {
    const upstream = new URL("https://v1.hitokoto.cn");
    categories.forEach((category) => upstream.searchParams.append("c", category));
    const payload = await fetchJson<HitokotoResponse>(upstream, {}, 5000);
    if (!payload.hitokoto?.trim()) throw new Error("一言响应缺少文本");
    return {
      ok: true,
      hitokoto: payload.hitokoto.trim(),
      from: payload.from?.trim() || fallbackFrom,
    };
  } catch {
    return {
      ok: false,
      hitokoto: fallbackText,
      from: fallbackFrom,
    };
  }
};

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

    const wantsFresh = new URL(context.request.url).searchParams.get("fresh") === "1";
    if (wantsFresh) {
      const result = await fetchRemoteHitokoto(hitokoto.categories, hitokoto.fallbackText, hitokoto.fallbackFrom);
      return apiResponse({ hitokoto: result.hitokoto, from: result.from }, requestId, {}, "no-store");
    }

    return await cachedResponse(hitokotoCacheUrl(context.request, revision), 3600, context, async () => {
      const result = await fetchRemoteHitokoto(hitokoto.categories, hitokoto.fallbackText, hitokoto.fallbackFrom);
      return apiResponse(
        { hitokoto: result.hitokoto, from: result.from },
        requestId,
        {},
        result.ok ? "public, max-age=3600, stale-while-revalidate=86400" : "no-store",
      );
    });
  } catch (error) {
    return errorResponse(error, requestId);
  }
};
