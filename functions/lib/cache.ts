type CacheContext = {
  waitUntil?: (promise: Promise<unknown>) => void;
};

interface CachedResponseOptions {
  maxCacheBytes?: number;
}

const getEdgeCache = () => {
  if (typeof caches === "undefined") return null;
  return (caches as unknown as { default?: Cache }).default || null;
};

export const deleteCachedResponse = async (cacheUrl: string) => {
  const cache = getEdgeCache();
  if (!cache) return false;
  return cache.delete(new Request(cacheUrl, { method: "GET" }));
};

export const putCachedResponse = async (
  cacheUrl: string,
  response: Response,
  context: CacheContext,
) => {
  const cache = getEdgeCache();
  if (!cache || !response.ok) return;
  const write = cache.put(new Request(cacheUrl, { method: "GET" }), response.clone());
  if (context.waitUntil) context.waitUntil(write);
  else await write;
};

export const cachedResponse = async (
  cacheUrl: string,
  ttlSeconds: number,
  context: CacheContext,
  loader: () => Promise<Response>,
  options: CachedResponseOptions = {},
) => {
  const cache = getEdgeCache();
  const cacheKey = new Request(cacheUrl, { method: "GET" });
  if (cache) {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  }

  const response = await loader();
  if (!cache || !response.ok) return response;

  const existingCacheControl = response.headers.get("cache-control")?.toLowerCase() || "";
  if (existingCacheControl.includes("no-store") || existingCacheControl.includes("private")) {
    return response;
  }

  const declaredSize = Number(response.headers.get("content-length") || 0);
  if (
    options.maxCacheBytes !== undefined
    && Number.isFinite(declaredSize)
    && declaredSize > options.maxCacheBytes
  ) {
    return response;
  }

  const cacheable = new Response(response.body, response);
  if (!existingCacheControl.includes("public")) {
    cacheable.headers.set("cache-control", `public, max-age=${ttlSeconds}`);
  }
  const write = cache.put(cacheKey, cacheable.clone());
  if (context.waitUntil) context.waitUntil(write);
  else await write;
  return cacheable;
};

export const cacheCoordinate = (value: number) => value.toFixed(2);
