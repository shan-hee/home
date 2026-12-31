import { ApiError } from "./api";
import { hmacSha256Hex, secureTextEqual } from "./crypto";
import { withTimeout } from "./http";
import type { AppEnvironment } from "./types";

const NXVAV_ENDPOINT = "https://api.nxvav.cn/api/music/";
const CHKSZ_NETEASE_ENDPOINT = "https://api.chksz.com/api/163_music";
const CHKSZ_NETEASE_LEVEL = "lossless";
const NETEASE_LYRIC_ENDPOINT = "https://music.163.com/api/song/lyric";
const NETEASE_USER_PLAYLIST_ENDPOINT = "https://music.163.com/api/user/playlist";
const RESOLVE_TOKEN_WINDOW_MS = 6 * 60 * 60 * 1000;
const RESOLVE_TOKEN_MAX_AGE_WINDOWS = 4;

interface MusicUpstreamItem {
  title?: unknown;
  author?: unknown;
  url?: unknown;
  pic?: unknown;
  lrc?: unknown;
}

export interface MusicQuery {
  server: string;
  type: string;
  id: string;
}

export interface PlaylistItem {
  id: string;
  name: string;
  artist: string;
  url: string;
  cover: string;
  lrc: string;
  resolveToken?: string;
}

export interface MusicPlaylistSummary {
  id: string;
  name: string;
  cover: string;
  trackCount: number;
}

export interface MusicCatalog {
  playlists: MusicPlaylistSummary[];
  playlistId: string;
  tracks: PlaylistItem[];
}

interface MusicResource {
  id: string;
  url: string;
}

interface ChkszMusicPayload {
  code?: unknown;
  data?: unknown;
}

interface NeteaseLyricPayload {
  code?: unknown;
  lrc?: { lyric?: unknown };
  yrc?: { lyric?: unknown };
  tlyric?: { lyric?: unknown };
}

interface NeteaseUserPlaylistPayload {
  playlist?: unknown;
}

const text = (value: unknown, fallback: string, maxLength: number) => {
  if (typeof value !== "string") return fallback;
  return value.trim().slice(0, maxLength) || fallback;
};

const currentResolveBucket = () => Math.floor(Date.now() / RESOLVE_TOKEN_WINDOW_MS);

const resolveSignature = async (secret: string, trackId: string, bucket: number) => {
  const digest = await hmacSha256Hex(secret, `music-resolve:${trackId}:${bucket}`);
  return digest.slice(0, 32);
};

export const signMusicResolveToken = async (
  env: Pick<AppEnvironment, "IP_HASH_SECRET">,
  trackId: string,
) => {
  const secret = env.IP_HASH_SECRET || "";
  if (secret.length < 32 || !/^\d{1,20}$/.test(trackId)) return "";
  const bucket = currentResolveBucket();
  const signature = await resolveSignature(secret, trackId, bucket);
  return `${bucket}.${signature}`;
};

export const attachMusicResolveTokens = async (
  env: Pick<AppEnvironment, "IP_HASH_SECRET">,
  server: string,
  tracks: PlaylistItem[],
) => {
  if (server !== "netease" || (env.IP_HASH_SECRET || "").length < 32) return tracks;
  return Promise.all(tracks.map(async (track) => {
    const resolveToken = await signMusicResolveToken(env, track.id);
    return resolveToken ? { ...track, resolveToken } : track;
  }));
};

export const verifyMusicResolveToken = async (
  env: Pick<AppEnvironment, "IP_HASH_SECRET" | "APP_ENV">,
  trackId: string,
  token: string,
) => {
  const secret = env.IP_HASH_SECRET || "";
  if (secret.length < 32) {
    if (env.APP_ENV === "development") return;
    throw new ApiError(503, "MUSIC_RESOLVE_NOT_CONFIGURED", "音乐解析服务未就绪");
  }
  const match = token.trim().match(/^(\d{1,12})\.([a-f0-9]{32})$/);
  if (!match) {
    throw new ApiError(403, "MUSIC_RESOLVE_FORBIDDEN", "音乐解析令牌无效或已过期");
  }
  const bucket = Number(match[1]);
  const current = currentResolveBucket();
  if (!Number.isInteger(bucket) || bucket > current + 1 || bucket < current - RESOLVE_TOKEN_MAX_AGE_WINDOWS) {
    throw new ApiError(403, "MUSIC_RESOLVE_FORBIDDEN", "音乐解析令牌无效或已过期");
  }
  const expected = await resolveSignature(secret, trackId, bucket);
  if (!await secureTextEqual(match[2]!, expected)) {
    throw new ApiError(403, "MUSIC_RESOLVE_FORBIDDEN", "音乐解析令牌无效或已过期");
  }
};

const musicResource = (value: unknown, type: "url" | "pic" | "lrc", server: string): MusicResource | null => {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value);
    const id = url.searchParams.get("id") || "";
    if (
      url.protocol !== "https:"
      || url.hostname !== "api.nxvav.cn"
      || !["/api/music", "/api/music/"].includes(url.pathname)
      || url.username
      || url.password
      || url.searchParams.get("server") !== server
      || url.searchParams.get("type") !== type
      || !id
      || !/^[a-f0-9]{40}$/i.test(url.searchParams.get("auth") || "")
    ) return null;
    return { id, url: url.toString() };
  } catch {
    return null;
  }
};

const normalizeTrack = (value: unknown, server: string): PlaylistItem | null => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const item = value as MusicUpstreamItem;
  const playback = musicResource(item.url, "url", server);
  if (!playback) return null;
  return {
    id: playback.id,
    name: text(item.title, "未知歌曲", 200),
    artist: text(item.author, "未知歌手", 300),
    url: playback.url,
    cover: musicResource(item.pic, "pic", server)?.url || "",
    lrc: musicResource(item.lrc, "lrc", server)?.url || "",
  };
};

const chkszMediaUrl = (value: unknown) => {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value);
    if (
      !["http:", "https:"].includes(url.protocol)
      || url.username
      || url.password
      || url.port
      || (url.hostname !== "music.126.net" && !url.hostname.endsWith(".music.126.net"))
    ) return "";
    url.protocol = "https:";
    return url.toString();
  } catch {
    return "";
  }
};

const neteaseImageUrl = (value: unknown) => {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value);
    if (
      !["http:", "https:"].includes(url.protocol)
      || url.username
      || url.password
      || url.port
      || (url.hostname !== "music.126.net" && !url.hostname.endsWith(".music.126.net"))
    ) return "";
    url.protocol = "https:";
    return url.toString();
  } catch {
    return "";
  }
};

export const normalizeNeteaseUserId = (value: string) => {
  const normalized = value.trim();
  if (/^\d{1,20}$/.test(normalized)) return normalized;
  try {
    const url = new URL(normalized);
    if (
      !["http:", "https:"].includes(url.protocol)
      || !["music.163.com", "y.music.163.com"].includes(url.hostname)
      || url.username
      || url.password
      || url.port
    ) return "";
    let id = url.searchParams.get("id") || "";
    if (!id && url.hash) {
      const hashQueryIndex = url.hash.indexOf("?");
      if (hashQueryIndex >= 0) {
        id = new URLSearchParams(url.hash.slice(hashQueryIndex + 1)).get("id") || "";
      }
    }
    return /^\d{1,20}$/.test(id) ? id : "";
  } catch {
    return "";
  }
};

export const fetchNeteaseUserPlaylists = async (input: string): Promise<{ userId: string; playlists: MusicPlaylistSummary[] }> => {
  const userId = normalizeNeteaseUserId(input);
  if (!userId) {
    throw new ApiError(400, "MUSIC_USER_ID_INVALID", "请输入有效的网易云用户 ID 或用户主页地址");
  }

  const upstream = new URL(NETEASE_USER_PLAYLIST_ENDPOINT);
  upstream.searchParams.set("uid", userId);
  upstream.searchParams.set("limit", "1000");
  upstream.searchParams.set("offset", "0");

  let payload: NeteaseUserPlaylistPayload;
  try {
    payload = await withTimeout(async (signal) => {
      const response = await fetch(upstream, {
        headers: {
          accept: "application/json",
          referer: "https://music.163.com/",
        },
        signal,
      });
      if (!response.ok) {
        throw new ApiError(502, "MUSIC_USER_PLAYLISTS_FAILED", "用户歌单暂时无法查询");
      }
      try {
        return await response.json() as NeteaseUserPlaylistPayload;
      } catch {
        throw new ApiError(502, "MUSIC_USER_PLAYLISTS_INVALID", "用户歌单服务返回无效数据");
      }
    }, 10000);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(502, "MUSIC_USER_PLAYLISTS_FAILED", "用户歌单暂时无法查询");
  }

  if (!Array.isArray(payload.playlist)) {
    throw new ApiError(502, "MUSIC_USER_PLAYLISTS_INVALID", "用户歌单服务返回无效数据");
  }

  const playlists = payload.playlist.slice(0, 500).map((item): MusicPlaylistSummary | null => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return null;
    const value = item as Record<string, unknown>;
    const id = String(value.id ?? "");
    if (!/^\d{1,20}$/.test(id)) return null;
    const trackCount = Number(value.trackCount);
    return {
      id,
      name: text(value.name, "未命名歌单", 200),
      cover: neteaseImageUrl(value.coverImgUrl),
      trackCount: Number.isInteger(trackCount) && trackCount >= 0 ? Math.min(trackCount, 100000) : 0,
    };
  }).filter((playlist): playlist is MusicPlaylistSummary => playlist !== null);

  if (payload.playlist.length > 0 && playlists.length === 0) {
    throw new ApiError(502, "MUSIC_USER_PLAYLISTS_INVALID", "用户歌单服务返回无效数据");
  }
  return { userId, playlists };
};

export const resolveNeteasePlaybackUrl = async (id: string, apiKey: string | undefined) => {
  if (!/^\d{1,20}$/.test(id)) {
    throw new ApiError(400, "MUSIC_TRACK_ID_INVALID", "歌曲 ID 格式无效");
  }
  const normalizedApiKey = apiKey?.trim();
  if (!normalizedApiKey) {
    throw new ApiError(503, "MUSIC_RESOLVE_NOT_CONFIGURED", "音乐解析服务 API 密钥未配置");
  }

  const upstream = new URL(CHKSZ_NETEASE_ENDPOINT);
  upstream.searchParams.set("id", id);
  upstream.searchParams.set("level", CHKSZ_NETEASE_LEVEL);
  upstream.searchParams.set("apikey", normalizedApiKey);

  let payload: ChkszMusicPayload;
  try {
    payload = await withTimeout(async (signal) => {
      const response = await fetch(upstream, {
        headers: { accept: "application/json" },
        signal,
      });
      if (!response.ok) {
        throw new ApiError(502, "MUSIC_RESOLVE_FAILED", "音乐播放地址暂时无法解析");
      }
      try {
        return await response.json() as ChkszMusicPayload;
      } catch {
        throw new ApiError(502, "MUSIC_RESOLVE_INVALID", "音乐解析服务返回无效数据");
      }
    }, 8000);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(502, "MUSIC_RESOLVE_FAILED", "音乐播放地址暂时无法解析");
  }

  if (payload.code !== 200 || typeof payload.data !== "object" || payload.data === null || Array.isArray(payload.data)) {
    throw new ApiError(502, "MUSIC_RESOLVE_FAILED", "音乐播放地址暂时无法解析");
  }

  const data = payload.data as Record<string, unknown>;
  if (String(data.id ?? "") !== id) {
    throw new ApiError(502, "MUSIC_RESOLVE_INVALID", "音乐解析服务返回无效数据");
  }
  const url = chkszMediaUrl(data.url);
  if (!url) {
    throw new ApiError(502, "MUSIC_RESOLVE_INVALID", "音乐解析服务返回无效数据");
  }
  return url;
};

export const resolveNeteaseLyrics = async (id: string) => {
  if (!/^\d{1,20}$/.test(id)) {
    throw new ApiError(400, "MUSIC_TRACK_ID_INVALID", "歌曲 ID 格式无效");
  }

  const upstream = new URL(NETEASE_LYRIC_ENDPOINT);
  upstream.searchParams.set("id", id);
  upstream.searchParams.set("lv", "-1");
  upstream.searchParams.set("kv", "-1");
  upstream.searchParams.set("tv", "-1");
  upstream.searchParams.set("yv", "-1");
  upstream.searchParams.set("rv", "-1");

  let payload: NeteaseLyricPayload;
  try {
    payload = await withTimeout(async (signal) => {
      const response = await fetch(upstream, {
        headers: {
          accept: "application/json",
          referer: "https://music.163.com/",
        },
        signal,
      });
      if (!response.ok) {
        throw new ApiError(502, "MUSIC_LYRIC_FAILED", "逐字歌词暂时无法获取");
      }
      try {
        return await response.json() as NeteaseLyricPayload;
      } catch {
        throw new ApiError(502, "MUSIC_LYRIC_INVALID", "歌词服务返回无效数据");
      }
    }, 8000);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(502, "MUSIC_LYRIC_FAILED", "逐字歌词暂时无法获取");
  }

  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    throw new ApiError(502, "MUSIC_LYRIC_INVALID", "歌词服务返回无效数据");
  }
  if (typeof payload.code === "number" && payload.code !== 200) {
    throw new ApiError(502, "MUSIC_LYRIC_FAILED", "逐字歌词暂时无法获取");
  }

  const lrc = typeof payload.lrc?.lyric === "string" ? payload.lrc.lyric : "";
  const yrc = typeof payload.yrc?.lyric === "string" ? payload.yrc.lyric : "";
  const tlyric = typeof payload.tlyric?.lyric === "string" ? payload.tlyric.lyric : "";
  if (!lrc && !yrc) {
    throw new ApiError(404, "MUSIC_LYRIC_EMPTY", "这首歌曲暂无歌词");
  }
  return { lrc, yrc, tlyric };
};

export const fetchMusicPlaylist = async ({ server, type, id }: MusicQuery) => {
  const upstream = new URL(NXVAV_ENDPOINT);
  upstream.searchParams.set("server", server);
  upstream.searchParams.set("type", type);
  upstream.searchParams.set("id", id);

  let payload: unknown;
  try {
    payload = await withTimeout(async (signal) => {
      const response = await fetch(upstream, {
        headers: { accept: "application/json" },
        signal,
      });
      if (!response.ok) {
        throw new ApiError(502, "MUSIC_UPSTREAM_FAILED", "音乐服务暂时不可用");
      }
      try {
        return await response.json() as unknown;
      } catch {
        throw new ApiError(502, "MUSIC_UPSTREAM_INVALID", "音乐服务返回无效数据");
      }
    }, 10000);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(502, "MUSIC_UPSTREAM_FAILED", "音乐服务暂时不可用");
  }

  if (!Array.isArray(payload)) {
    throw new ApiError(502, "MUSIC_UPSTREAM_INVALID", "音乐服务返回无效数据");
  }

  const tracks = payload.map((item) => normalizeTrack(item, server)).filter((track): track is PlaylistItem => track !== null);
  if (payload.length > 0 && tracks.length === 0) {
    throw new ApiError(502, "MUSIC_UPSTREAM_INVALID", "音乐服务返回无效数据");
  }
  return tracks;
};
