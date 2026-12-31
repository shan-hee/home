import { apiResponse, errorResponse, getRequestId } from "../lib/api";
import { getOwnerSession } from "../lib/auth";
import { cachedResponse, putCachedResponse } from "../lib/cache";
import { loadSiteContent, siteConfigCacheUrl } from "../lib/siteContent";
import type { PagesContext } from "../lib/types";

const CACHE_CONTROL = "public, max-age=60, stale-while-revalidate=86400";

export const onRequestGet = async (context: PagesContext) => {
  const requestId = getRequestId(context.request);
  try {
    const cacheUrl = siteConfigCacheUrl(context.request);
    const wantsRefresh = new URL(context.request.url).searchParams.has("refresh");
    const bypassCache = wantsRefresh && Boolean(await getOwnerSession(context.request, context.env, false));

    const loadFresh = async () => {
      const config = await loadSiteContent(context.env.DB);
      return apiResponse(config, requestId, {
        headers: { etag: config.etag },
      }, CACHE_CONTROL);
    };

    const response = bypassCache
      ? await loadFresh()
      : await cachedResponse(cacheUrl, 60, context, loadFresh);

    if (bypassCache && response.ok) {
      await putCachedResponse(cacheUrl, response, context);
    }

    const etag = response.headers.get("etag");
    if (!bypassCache && etag && context.request.headers.get("if-none-match") === etag) {
      await response.body?.cancel();
      const headers = new Headers(response.headers);
      headers.set("x-request-id", requestId);
      headers.set("cache-control", CACHE_CONTROL);
      return new Response(null, { status: 304, headers });
    }
    const headers = new Headers(response.headers);
    headers.set("x-request-id", requestId);
    headers.set("cache-control", CACHE_CONTROL);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  } catch (error) {
    return errorResponse(error, requestId);
  }
};
