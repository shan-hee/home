import { apiResponse, ApiError, errorResponse, getRequestId } from "../lib/api";
import { cachedResponse } from "../lib/cache";
import {
  attachMusicResolveTokens,
  fetchMusicPlaylist,
  fetchNeteaseUserPlaylists,
} from "../lib/music";
import type { MusicCatalog, MusicPlaylistSummary } from "../lib/music";
import {
  loadContentSection,
  musicCacheUrl,
  userPlaylistsCacheUrl,
} from "../lib/siteContent";
import type { PagesContext } from "../lib/types";

const loadCachedUserPlaylists = async (
  context: PagesContext,
  requestId: string,
  userId: string,
): Promise<MusicPlaylistSummary[]> => {
  const response = await cachedResponse(
    userPlaylistsCacheUrl(context.request, userId),
    3600,
    context,
    async () => {
      const catalog = await fetchNeteaseUserPlaylists(userId);
      return apiResponse(catalog, requestId, {}, "public, max-age=3600, stale-while-revalidate=86400");
    },
  );
  const payload = await response.json() as { playlists?: MusicPlaylistSummary[] };
  return Array.isArray(payload.playlists) ? payload.playlists : [];
};

export const onRequestGet = async (context: PagesContext) => {
  const requestId = getRequestId(context.request);
  try {
    const { content: music, revision } = await loadContentSection(context.env.DB, "music");
    if (!music.id) {
      const empty: MusicCatalog = { playlists: [], playlistId: "", tracks: [] };
      return apiResponse(empty, requestId, {}, "public, max-age=3600");
    }

    if (music.type === "user") {
      const requestedId = new URL(context.request.url).searchParams.get("playlistId")?.trim() || "";
      const targetId = music.playlistIds.includes(requestedId) ? requestedId : (music.playlistIds[0] || "");
      if (!targetId) {
        throw new ApiError(404, "MUSIC_PLAYLIST_EMPTY", "已选择的用户歌单均不可用");
      }

      return await cachedResponse(
        musicCacheUrl(context.request, revision, targetId),
        3600,
        context,
        async () => {
          const allPlaylists = await loadCachedUserPlaylists(context, requestId, music.id);
          const byId = new Map(allPlaylists.map((playlist) => [playlist.id, playlist]));
          const playlists = music.playlistIds
            .map((id) => byId.get(id))
            .filter((playlist): playlist is MusicPlaylistSummary => playlist !== undefined);
          if (!playlists.length) {
            throw new ApiError(404, "MUSIC_PLAYLIST_EMPTY", "已选择的用户歌单均不可用");
          }
          const playlistId = playlists.some((playlist) => playlist.id === targetId)
            ? targetId
            : playlists[0]!.id;
          const rawTracks = await fetchMusicPlaylist({ server: "netease", type: "playlist", id: playlistId });
          if (!rawTracks.length) {
            throw new ApiError(404, "MUSIC_PLAYLIST_EMPTY", "所选歌单中没有可播放内容");
          }
          const tracks = await attachMusicResolveTokens(context.env, "netease", rawTracks);
          const result: MusicCatalog = { playlists, playlistId, tracks };
          return apiResponse(result, requestId, {}, "public, max-age=3600, stale-while-revalidate=86400");
        },
      );
    }

    return await cachedResponse(
      musicCacheUrl(context.request, revision),
      3600,
      context,
      async () => {
        const rawTracks = await fetchMusicPlaylist(music);
        if (!rawTracks.length) {
          throw new ApiError(404, "MUSIC_PLAYLIST_EMPTY", "未找到可播放内容");
        }
        const tracks = await attachMusicResolveTokens(context.env, music.server, rawTracks);
        const result: MusicCatalog = {
          playlists: [{ id: "default", name: "全部歌曲", cover: tracks[0]?.cover || "", trackCount: tracks.length }],
          playlistId: "default",
          tracks,
        };
        return apiResponse(result, requestId, {}, "public, max-age=3600, stale-while-revalidate=86400");
      },
    );
  } catch (error) {
    return errorResponse(error, requestId);
  }
};
