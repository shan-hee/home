import { apiResponse, ApiError, errorResponse, getRequestId } from "../../lib/api";
import { cachedResponse } from "../../lib/cache";
import { resolveNeteasePlaybackUrl, verifyMusicResolveToken } from "../../lib/music";
import type { PagesContext } from "../../lib/types";

export const onRequestGet = async (context: PagesContext) => {
  const requestId = getRequestId(context.request);
  try {
    const params = new URL(context.request.url).searchParams;
    const id = params.get("id")?.trim() || "";
    if (!/^\d{1,20}$/.test(id)) {
      throw new ApiError(400, "MUSIC_TRACK_ID_INVALID", "歌曲 ID 格式无效");
    }
    const token = params.get("token")?.trim() || "";
    await verifyMusicResolveToken(context.env, id, token);

    const cacheUrl = new URL(`/__edge-cache/music/resolve/${id}`, context.request.url).toString();
    return await cachedResponse(cacheUrl, 300, context, async () => {
      const url = await resolveNeteasePlaybackUrl(id, context.env.CHKSZ_API_KEY);
      return apiResponse({ url }, requestId, {}, "public, max-age=300");
    });
  } catch (error) {
    return errorResponse(error, requestId);
  }
};
