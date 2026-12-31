import { apiResponse, ApiError, errorResponse, getRequestId } from "../../lib/api";
import { cachedResponse } from "../../lib/cache";
import { resolveNeteaseLyrics } from "../../lib/music";
import type { PagesContext } from "../../lib/types";

export const onRequestGet = async (context: PagesContext) => {
  const requestId = getRequestId(context.request);
  try {
    const id = new URL(context.request.url).searchParams.get("id")?.trim() || "";
    if (!/^\d{1,20}$/.test(id)) {
      throw new ApiError(400, "MUSIC_TRACK_ID_INVALID", "歌曲 ID 格式无效");
    }
    const cacheUrl = new URL(`/__edge-cache/music/lyric/${id}`, context.request.url).toString();
    return await cachedResponse(cacheUrl, 30 * 24 * 60 * 60, context, async () => {
      const lyrics = await resolveNeteaseLyrics(id);
      return apiResponse(lyrics, requestId, {}, "public, max-age=2592000, immutable");
    });
  } catch (error) {
    return errorResponse(error, requestId);
  }
};
