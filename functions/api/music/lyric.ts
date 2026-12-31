import { apiResponse, ApiError, errorResponse, getRequestId } from "../../lib/api";
import { cachedResponse } from "../../lib/cache";
import { resolveNeteaseLyrics, resolveTencentLyrics } from "../../lib/music";
import type { PagesContext } from "../../lib/types";

export const onRequestGet = async (context: PagesContext) => {
  const requestId = getRequestId(context.request);
  try {
    const params = new URL(context.request.url).searchParams;
    const server = (params.get("server")?.trim() || "netease").toLowerCase();
    const id = params.get("id")?.trim() || "";

    if (server === "tencent") {
      if (!/^[A-Za-z0-9]{4,32}$/.test(id)) {
        throw new ApiError(400, "MUSIC_TRACK_ID_INVALID", "歌曲 MID 格式无效");
      }
      const cacheUrl = new URL(`/__edge-cache/music/lyric/tencent/${id}`, context.request.url).toString();
      return await cachedResponse(cacheUrl, 30 * 24 * 60 * 60, context, async () => {
        const lyrics = await resolveTencentLyrics(id);
        return apiResponse(lyrics, requestId, {}, "public, max-age=2592000, immutable");
      });
    }

    if (server !== "netease") {
      throw new ApiError(400, "MUSIC_SERVER_UNSUPPORTED", "目前仅支持网易云音乐与 QQ 音乐歌词");
    }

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
