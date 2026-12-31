import { ApiError } from "./api";
import { createHmacSigner, hmacSha256Hex, secureTextEqual } from "./crypto";
import { withTimeout } from "./http";
import type { AppEnvironment } from "./types";

const CHKSZ_NETEASE_ENDPOINT = "https://api.chksz.com/api/163_music";
const CHKSZ_NETEASE_LEVEL = "lossless";

const NETEASE_PLAYLIST_DETAIL_ENDPOINT = "https://music.163.com/api/v6/playlist/detail";
const NETEASE_SONG_DETAIL_ENDPOINT = "https://music.163.com/api/v3/song/detail";
const NETEASE_ALBUM_ENDPOINT = "https://music.163.com/api/v1/album/";
const NETEASE_ARTIST_ENDPOINT = "https://music.163.com/api/v1/artist/";
const NETEASE_SEARCH_ENDPOINT = "https://music.163.com/api/cloudsearch/pc";
const NETEASE_LYRIC_ENDPOINT = "https://music.163.com/api/song/lyric";
const NETEASE_USER_PLAYLIST_ENDPOINT = "https://music.163.com/api/user/playlist";

const QQ_PLAYLIST_ENDPOINT = "https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg";
const QQ_ALBUM_ENDPOINT = "https://c.y.qq.com/v8/fcg-bin/fcg_v8_album_info_cp.fcg";
const QQ_LYRIC_ENDPOINT = "https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg";
const QQ_MUSICU_ENDPOINT = "https://u.y.qq.com/cgi-bin/musicu.fcg";

const BROWSER_USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const NETEASE_HEADERS = {
  accept: "application/json",
  referer: "https://music.163.com/",
  "user-agent": BROWSER_USER_AGENT,
};
const QQ_HEADERS = {
  accept: "application/json",
  referer: "https://y.qq.com/",
  origin: "https://y.qq.com",
  "user-agent": BROWSER_USER_AGENT,
};

const RESOLVE_TOKEN_WINDOW_MS = 6 * 60 * 60 * 1000;
const RESOLVE_TOKEN_MAX_AGE_WINDOWS = 4;
const MAX_PLAYLIST_TRACKS = 300;
const NETEASE_DETAIL_BATCH_SIZE = 200;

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

interface ChkszMusicPayload {
  code?: unknown;
  data?: unknown;
}

interface NeteaseUserPlaylistPayload {
  playlist?: unknown;
}

const isRecord = (value: unknown): value is Record<string, unknown> => (
  typeof value === "object" && value !== null && !Array.isArray(value)
);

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
  const secret = env.IP_HASH_SECRET || "";
  if (server !== "netease" || secret.length < 32) return tracks;
  const bucket = currentResolveBucket();
  const sign = await createHmacSigner(secret);
  return Promise.all(tracks.map(async (track) => {
    if (!/^\d{1,20}$/.test(track.id)) return track;
    const digest = await sign(`music-resolve:${track.id}:${bucket}`);
    return { ...track, resolveToken: `${bucket}.${digest.slice(0, 32)}` };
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

const fetchOfficialJson = async <Payload>(
  url: string | URL,
  init: RequestInit,
  timeoutMs: number,
  failedCode: string,
  failedMessage: string,
  invalidCode: string,
  invalidMessage: string,
): Promise<Payload> => {
  try {
    return await withTimeout(async (signal) => {
      const response = await fetch(url, { ...init, signal });
      if (!response.ok) {
        throw new ApiError(502, failedCode, failedMessage);
      }
      try {
        return await response.json() as Payload;
      } catch {
        throw new ApiError(502, invalidCode, invalidMessage);
      }
    }, timeoutMs);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(502, failedCode, failedMessage);
  }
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

const neteaseOuterAudioUrl = (id: string) => `https://music.163.com/song/media/outer/url?id=${id}.mp3`;

const normalizeNeteaseSong = (value: unknown, fallbackCover = ""): PlaylistItem | null => {
  if (!isRecord(value)) return null;
  const id = String(value.id ?? "").trim();
  if (!/^\d{1,20}$/.test(id)) return null;

  const artistList = Array.isArray(value.ar)
    ? value.ar
    : Array.isArray(value.artists)
      ? value.artists
      : [];
  const artistNames = artistList
    .map((entry) => (isRecord(entry) && typeof entry.name === "string" ? entry.name.trim() : ""))
    .filter(Boolean);
  const album = isRecord(value.al) ? value.al : isRecord(value.album) ? value.album : null;
  const cover = neteaseImageUrl(album?.picUrl) || fallbackCover;

  return {
    id,
    name: text(value.name, "未知歌曲", 200),
    artist: (artistNames.join(" / ") || "未知歌手").slice(0, 300),
    url: neteaseOuterAudioUrl(id),
    cover,
    lrc: "",
  };
};

const fetchNeteaseSongDetailsByIds = async (ids: string[]): Promise<Map<string, PlaylistItem>> => {
  const result = new Map<string, PlaylistItem>();
  const uniqueIds = [...new Set(ids.filter((id) => /^\d{1,20}$/.test(id)))].slice(0, MAX_PLAYLIST_TRACKS);
  if (!uniqueIds.length) return result;

  const batches: string[][] = [];
  for (let offset = 0; offset < uniqueIds.length; offset += NETEASE_DETAIL_BATCH_SIZE) {
    batches.push(uniqueIds.slice(offset, offset + NETEASE_DETAIL_BATCH_SIZE));
  }

  const responses = await Promise.all(batches.map((batch) => {
    const body = new URLSearchParams({
      c: JSON.stringify(batch.map((id) => ({ id: Number(id) }))),
    });
    return fetchOfficialJson<{ code?: unknown; songs?: unknown }>(
      NETEASE_SONG_DETAIL_ENDPOINT,
      {
        method: "POST",
        headers: {
          ...NETEASE_HEADERS,
          "content-type": "application/x-www-form-urlencoded",
        },
        body: body.toString(),
      },
      9000,
      "MUSIC_UPSTREAM_FAILED",
      "网易云曲目详情暂时无法获取",
      "MUSIC_UPSTREAM_INVALID",
      "网易云曲目详情返回无效数据",
    );
  }));

  for (const payload of responses) {
    if (!Array.isArray(payload.songs)) continue;
    for (const song of payload.songs) {
      const normalized = normalizeNeteaseSong(song);
      if (normalized) result.set(normalized.id, normalized);
    }
  }
  return result;
};

const fetchNeteasePlaylist = async (type: string, rawId: string): Promise<PlaylistItem[]> => {
  const id = rawId.trim();
  if (type === "playlist") {
    if (!/^\d{1,20}$/.test(id)) {
      throw new ApiError(400, "MUSIC_ID_INVALID", "网易云歌单 ID 格式无效");
    }
    const upstream = new URL(NETEASE_PLAYLIST_DETAIL_ENDPOINT);
    upstream.searchParams.set("id", id);
    const payload = await fetchOfficialJson<{ code?: unknown; playlist?: unknown }>(
      upstream,
      { headers: NETEASE_HEADERS },
      9000,
      "MUSIC_UPSTREAM_FAILED",
      "网易云歌单暂时无法获取",
      "MUSIC_UPSTREAM_INVALID",
      "网易云歌单返回无效数据",
    );
    if (!isRecord(payload.playlist)) {
      throw new ApiError(502, "MUSIC_UPSTREAM_INVALID", "网易云歌单返回无效数据");
    }
    const byId = new Map<string, PlaylistItem>();
    if (Array.isArray(payload.playlist.tracks)) {
      for (const song of payload.playlist.tracks) {
        const normalized = normalizeNeteaseSong(song);
        if (normalized) byId.set(normalized.id, normalized);
      }
    }

    const orderedIds = Array.isArray(payload.playlist.trackIds)
      ? payload.playlist.trackIds
        .map((entry) => (isRecord(entry) ? String(entry.id ?? "").trim() : ""))
        .filter((trackId) => /^\d{1,20}$/.test(trackId))
        .slice(0, MAX_PLAYLIST_TRACKS)
      : [...byId.keys()];

    const missingIds = orderedIds.filter((trackId) => !byId.has(trackId));
    if (missingIds.length > 0) {
      const extra = await fetchNeteaseSongDetailsByIds(missingIds);
      extra.forEach((track, trackId) => byId.set(trackId, track));
    }

    return orderedIds
      .map((trackId) => byId.get(trackId))
      .filter((track): track is PlaylistItem => track !== undefined);
  }

  if (type === "song") {
    const ids = id.split(/[,，\s]+/).map((part) => part.trim()).filter((part) => /^\d{1,20}$/.test(part));
    if (!ids.length) {
      throw new ApiError(400, "MUSIC_ID_INVALID", "网易云歌曲 ID 格式无效");
    }
    const map = await fetchNeteaseSongDetailsByIds(ids);
    return ids.map((trackId) => map.get(trackId)).filter((track): track is PlaylistItem => track !== undefined);
  }

  if (type === "album") {
    if (!/^\d{1,20}$/.test(id)) {
      throw new ApiError(400, "MUSIC_ID_INVALID", "网易云专辑 ID 格式无效");
    }
    const payload = await fetchOfficialJson<{ code?: unknown; album?: unknown; songs?: unknown }>(
      `${NETEASE_ALBUM_ENDPOINT}${id}`,
      { headers: NETEASE_HEADERS },
      9000,
      "MUSIC_UPSTREAM_FAILED",
      "网易云专辑暂时无法获取",
      "MUSIC_UPSTREAM_INVALID",
      "网易云专辑返回无效数据",
    );
    const albumCover = isRecord(payload.album) ? neteaseImageUrl(payload.album.picUrl) : "";
    const songs = Array.isArray(payload.songs) ? payload.songs : [];
    return songs
      .slice(0, MAX_PLAYLIST_TRACKS)
      .map((song) => normalizeNeteaseSong(song, albumCover))
      .filter((track): track is PlaylistItem => track !== null);
  }

  if (type === "artist") {
    if (!/^\d{1,20}$/.test(id)) {
      throw new ApiError(400, "MUSIC_ID_INVALID", "网易云歌手 ID 格式无效");
    }
    const payload = await fetchOfficialJson<{ code?: unknown; hotSongs?: unknown }>(
      `${NETEASE_ARTIST_ENDPOINT}${id}`,
      { headers: NETEASE_HEADERS },
      9000,
      "MUSIC_UPSTREAM_FAILED",
      "网易云歌手热门歌曲暂时无法获取",
      "MUSIC_UPSTREAM_INVALID",
      "网易云歌手数据格式无效",
    );
    const songs = Array.isArray(payload.hotSongs) ? payload.hotSongs : [];
    return songs
      .slice(0, MAX_PLAYLIST_TRACKS)
      .map((song) => normalizeNeteaseSong(song))
      .filter((track): track is PlaylistItem => track !== null);
  }

  if (type === "search") {
    const body = new URLSearchParams({
      s: id,
      type: "1",
      limit: "30",
      offset: "0",
    });
    const payload = await fetchOfficialJson<{ code?: unknown; result?: unknown }>(
      NETEASE_SEARCH_ENDPOINT,
      {
        method: "POST",
        headers: {
          ...NETEASE_HEADERS,
          "content-type": "application/x-www-form-urlencoded",
        },
        body: body.toString(),
      },
      9000,
      "MUSIC_UPSTREAM_FAILED",
      "网易云搜索暂时不可用",
      "MUSIC_UPSTREAM_INVALID",
      "网易云搜索返回无效数据",
    );
    const songs = isRecord(payload.result) && Array.isArray(payload.result.songs)
      ? payload.result.songs
      : [];
    return songs
      .map((song) => normalizeNeteaseSong(song))
      .filter((track): track is PlaylistItem => track !== null);
  }

  throw new ApiError(400, "MUSIC_TYPE_UNSUPPORTED", "不支持的网易云音乐类型");
};

const qqCoverUrl = (albumMid: unknown) => {
  if (typeof albumMid !== "string") return "";
  const clean = albumMid.trim();
  if (!/^[A-Za-z0-9]{4,32}$/.test(clean)) return "";
  return `https://y.gtimg.cn/music/photo_new/T002R300x300M000${clean}.jpg`;
};

const qqArtistNames = (singer: unknown) => {
  if (!Array.isArray(singer)) return "未知歌手";
  const names = singer
    .map((entry) => (isRecord(entry) && typeof entry.name === "string" ? entry.name.trim() : ""))
    .filter(Boolean);
  return (names.join(" / ") || "未知歌手").slice(0, 300);
};

const QQ_VKEY_BATCH_SIZE = 100;

const attachQqAudioUrls = async (tracks: PlaylistItem[]): Promise<PlaylistItem[]> => {
  if (!tracks.length) return tracks;
  const batches: string[][] = [];
  for (let offset = 0; offset < tracks.length; offset += QQ_VKEY_BATCH_SIZE) {
    batches.push(tracks.slice(offset, offset + QQ_VKEY_BATCH_SIZE).map((track) => track.id));
  }

  const urlByMid = new Map<string, string>();
  await Promise.all(batches.map(async (mids) => {
    try {
      const payload = await fetchOfficialJson<{ req_0?: unknown }>(
        QQ_MUSICU_ENDPOINT,
        {
          method: "POST",
          headers: {
            ...QQ_HEADERS,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            comm: { uin: "0", format: "json", ct: 24, cv: 0 },
            req_0: {
              module: "vkey.GetVkeyServer",
              method: "CgiGetVkey",
              param: {
                guid: "10000",
                songmid: mids,
                songtype: mids.map(() => 0),
                uin: "0",
                loginflag: 1,
                platform: "20",
              },
            },
          }),
        },
        7000,
        "MUSIC_UPSTREAM_FAILED",
        "QQ 音乐播放链暂时无法获取",
        "MUSIC_UPSTREAM_INVALID",
        "QQ 音乐播放链返回无效数据",
      );
      const data = isRecord(payload.req_0) && isRecord(payload.req_0.data) ? payload.req_0.data : null;
      const infos = Array.isArray(data?.midurlinfo) ? data.midurlinfo : [];
      for (const info of infos) {
        if (!isRecord(info)) continue;
        const mid = typeof info.songmid === "string" ? info.songmid.trim() : "";
        const purl = typeof info.purl === "string" ? info.purl.trim() : "";
        if (mid && purl && !purl.includes("://")) {
          urlByMid.set(mid, `https://isure.stream.qqmusic.qq.com/${purl.replace(/^\/+/, "")}`);
        }
      }
    } catch {
      // 单批获取失败时保留空播放链，避免阻塞整个歌单返回。
    }
  }));

  return tracks.map((track) => ({
    ...track,
    url: urlByMid.get(track.id) || track.url,
  }));
};

const fetchTencentPlaylist = async (type: string, rawId: string): Promise<PlaylistItem[]> => {
  const id = rawId.trim();
  let tracks: PlaylistItem[] = [];

  if (type === "playlist") {
    if (!/^\d{1,20}$/.test(id)) {
      throw new ApiError(400, "MUSIC_ID_INVALID", "QQ 音乐歌单 ID 格式无效");
    }
    const upstream = new URL(QQ_PLAYLIST_ENDPOINT);
    upstream.searchParams.set("type", "1");
    upstream.searchParams.set("json", "1");
    upstream.searchParams.set("utf8", "1");
    upstream.searchParams.set("onlysong", "0");
    upstream.searchParams.set("disstid", id);
    upstream.searchParams.set("format", "json");
    const payload = await fetchOfficialJson<{ cdlist?: unknown }>(
      upstream,
      { headers: QQ_HEADERS },
      9000,
      "MUSIC_UPSTREAM_FAILED",
      "QQ 音乐歌单暂时无法获取",
      "MUSIC_UPSTREAM_INVALID",
      "QQ 音乐歌单返回无效数据",
    );
    const firstList = Array.isArray(payload.cdlist) && isRecord(payload.cdlist[0]) ? payload.cdlist[0] : null;
    const songs = Array.isArray(firstList?.songlist) ? firstList.songlist : [];
    tracks = songs.slice(0, MAX_PLAYLIST_TRACKS).map((song): PlaylistItem | null => {
      if (!isRecord(song)) return null;
      const mid = typeof song.songmid === "string" ? song.songmid.trim() : "";
      if (!/^[A-Za-z0-9]{4,32}$/.test(mid)) return null;
      return {
        id: mid,
        name: text(song.songname, "未知歌曲", 200),
        artist: qqArtistNames(song.singer),
        url: "",
        cover: qqCoverUrl(song.albummid),
        lrc: "",
      };
    }).filter((item): item is PlaylistItem => item !== null);
  } else if (type === "song") {
    if (!/^[A-Za-z0-9]{4,32}$/.test(id)) {
      throw new ApiError(400, "MUSIC_ID_INVALID", "QQ 音乐歌曲 MID 格式无效");
    }
    const payload = await fetchOfficialJson<{ req_0?: unknown }>(
      QQ_MUSICU_ENDPOINT,
      {
        method: "POST",
        headers: { ...QQ_HEADERS, "content-type": "application/json" },
        body: JSON.stringify({
          req_0: {
            module: "music.pf_song_detail_svr",
            method: "get_song_detail_yqq",
            param: { song_mid: id },
          },
        }),
      },
      9000,
      "MUSIC_UPSTREAM_FAILED",
      "QQ 音乐单曲信息暂时无法获取",
      "MUSIC_UPSTREAM_INVALID",
      "QQ 音乐单曲数据无效",
    );
    const trackInfo = isRecord(payload.req_0) && isRecord(payload.req_0.data) && isRecord(payload.req_0.data.track_info)
      ? payload.req_0.data.track_info
      : null;
    if (trackInfo && typeof trackInfo.mid === "string") {
      const album = isRecord(trackInfo.album) ? trackInfo.album : null;
      tracks = [{
        id: trackInfo.mid.trim(),
        name: text(trackInfo.name, "未知歌曲", 200),
        artist: qqArtistNames(trackInfo.singer),
        url: "",
        cover: qqCoverUrl(album?.mid),
        lrc: "",
      }];
    }
  } else if (type === "album") {
    if (!/^[A-Za-z0-9]{4,32}$/.test(id)) {
      throw new ApiError(400, "MUSIC_ID_INVALID", "QQ 音乐专辑 MID 格式无效");
    }
    const upstream = new URL(QQ_ALBUM_ENDPOINT);
    upstream.searchParams.set("albummid", id);
    upstream.searchParams.set("format", "json");
    const payload = await fetchOfficialJson<{ data?: unknown }>(
      upstream,
      { headers: QQ_HEADERS },
      9000,
      "MUSIC_UPSTREAM_FAILED",
      "QQ 音乐专辑暂时无法获取",
      "MUSIC_UPSTREAM_INVALID",
      "QQ 音乐专辑返回无效数据",
    );
    const songs = isRecord(payload.data) && Array.isArray(payload.data.list) ? payload.data.list : [];
    const fallbackCover = qqCoverUrl(id);
    tracks = songs.slice(0, MAX_PLAYLIST_TRACKS).map((song): PlaylistItem | null => {
      if (!isRecord(song)) return null;
      const mid = typeof song.songmid === "string" ? song.songmid.trim() : "";
      if (!/^[A-Za-z0-9]{4,32}$/.test(mid)) return null;
      return {
        id: mid,
        name: text(song.songname, "未知歌曲", 200),
        artist: qqArtistNames(song.singer),
        url: "",
        cover: qqCoverUrl(song.albummid) || fallbackCover,
        lrc: "",
      };
    }).filter((item): item is PlaylistItem => item !== null);
  } else if (type === "artist") {
    if (!/^[A-Za-z0-9]{4,32}$/.test(id)) {
      throw new ApiError(400, "MUSIC_ID_INVALID", "QQ 音乐歌手 MID 格式无效");
    }
    const payload = await fetchOfficialJson<{ req?: unknown }>(
      QQ_MUSICU_ENDPOINT,
      {
        method: "POST",
        headers: { ...QQ_HEADERS, "content-type": "application/json" },
        body: JSON.stringify({
          comm: { ct: "24", cv: "0" },
          req: {
            module: "music.web_singer_info_svr",
            method: "get_singer_detail_info",
            param: { sort: 5, singermid: id, sin: 0, num: 50 },
          },
        }),
      },
      9000,
      "MUSIC_UPSTREAM_FAILED",
      "QQ 音乐歌手歌曲暂时无法获取",
      "MUSIC_UPSTREAM_INVALID",
      "QQ 音乐歌手数据无效",
    );
    const songs = isRecord(payload.req) && isRecord(payload.req.data) && Array.isArray(payload.req.data.songlist)
      ? payload.req.data.songlist
      : [];
    tracks = songs.map((song): PlaylistItem | null => {
      if (!isRecord(song)) return null;
      const mid = typeof song.mid === "string" ? song.mid.trim() : "";
      if (!/^[A-Za-z0-9]{4,32}$/.test(mid)) return null;
      const album = isRecord(song.album) ? song.album : null;
      return {
        id: mid,
        name: text(song.name, "未知歌曲", 200),
        artist: qqArtistNames(song.singer),
        url: "",
        cover: qqCoverUrl(album?.mid),
        lrc: "",
      };
    }).filter((item): item is PlaylistItem => item !== null);
  } else if (type === "search") {
    const payload = await fetchOfficialJson<{ req_0?: unknown }>(
      QQ_MUSICU_ENDPOINT,
      {
        method: "POST",
        headers: { ...QQ_HEADERS, "content-type": "application/json" },
        body: JSON.stringify({
          req_0: {
            module: "music.search.SearchCgiService",
            method: "DoSearchForQQMusicDesktop",
            param: {
              query: id,
              page_num: 1,
              num_per_page: 30,
              search_type: 0,
            },
          },
        }),
      },
      9000,
      "MUSIC_UPSTREAM_FAILED",
      "QQ 音乐搜索暂时不可用",
      "MUSIC_UPSTREAM_INVALID",
      "QQ 音乐搜索返回无效数据",
    );
    const songBlock = isRecord(payload.req_0)
      && isRecord(payload.req_0.data)
      && isRecord(payload.req_0.data.body)
      && isRecord(payload.req_0.data.body.song)
      ? payload.req_0.data.body.song
      : null;
    const list = Array.isArray(songBlock?.list) ? songBlock.list : [];
    tracks = list.map((item): PlaylistItem | null => {
      if (!isRecord(item)) return null;
      const mid = typeof item.mid === "string" ? item.mid.trim() : "";
      if (!/^[A-Za-z0-9]{4,32}$/.test(mid)) return null;
      const album = isRecord(item.album) ? item.album : null;
      return {
        id: mid,
        name: text(item.name, "未知歌曲", 200),
        artist: qqArtistNames(item.singer),
        url: "",
        cover: qqCoverUrl(album?.mid),
        lrc: "",
      };
    }).filter((item): item is PlaylistItem => item !== null);
  } else {
    throw new ApiError(400, "MUSIC_TYPE_UNSUPPORTED", "不支持的 QQ 音乐类型");
  }

  return attachQqAudioUrls(tracks);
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

  const payload = await fetchOfficialJson<NeteaseUserPlaylistPayload>(
    upstream,
    { headers: NETEASE_HEADERS },
    10000,
    "MUSIC_USER_PLAYLISTS_FAILED",
    "用户歌单暂时无法查询",
    "MUSIC_USER_PLAYLISTS_INVALID",
    "用户歌单服务返回无效数据",
  );

  if (!Array.isArray(payload.playlist)) {
    throw new ApiError(502, "MUSIC_USER_PLAYLISTS_INVALID", "用户歌单服务返回无效数据");
  }

  const playlists = payload.playlist.slice(0, 500).map((item): MusicPlaylistSummary | null => {
    if (!isRecord(item)) return null;
    const id = String(item.id ?? "");
    if (!/^\d{1,20}$/.test(id)) return null;
    const trackCount = Number(item.trackCount);
    return {
      id,
      name: text(item.name, "未命名歌单", 200),
      cover: neteaseImageUrl(item.coverImgUrl),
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

  const payload = await fetchOfficialJson<ChkszMusicPayload>(
    upstream,
    { headers: { accept: "application/json" } },
    8000,
    "MUSIC_RESOLVE_FAILED",
    "音乐播放地址暂时无法解析",
    "MUSIC_RESOLVE_INVALID",
    "音乐解析服务返回无效数据",
  );

  if (payload.code !== 200 || !isRecord(payload.data)) {
    throw new ApiError(502, "MUSIC_RESOLVE_FAILED", "音乐播放地址暂时无法解析");
  }

  const data = payload.data;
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

  const payload = await fetchOfficialJson<unknown>(
    upstream,
    { headers: NETEASE_HEADERS },
    8000,
    "MUSIC_LYRIC_FAILED",
    "逐字歌词暂时无法获取",
    "MUSIC_LYRIC_INVALID",
    "歌词服务返回无效数据",
  );

  if (!isRecord(payload)) {
    throw new ApiError(502, "MUSIC_LYRIC_INVALID", "歌词服务返回无效数据");
  }
  if (typeof payload.code === "number" && payload.code !== 200) {
    throw new ApiError(502, "MUSIC_LYRIC_FAILED", "逐字歌词暂时无法获取");
  }

  const lrc = isRecord(payload.lrc) && typeof payload.lrc.lyric === "string" ? payload.lrc.lyric : "";
  const yrc = isRecord(payload.yrc) && typeof payload.yrc.lyric === "string" ? payload.yrc.lyric : "";
  const tlyric = isRecord(payload.tlyric) && typeof payload.tlyric.lyric === "string" ? payload.tlyric.lyric : "";
  if (!lrc && !yrc) {
    throw new ApiError(404, "MUSIC_LYRIC_EMPTY", "这首歌曲暂无歌词");
  }
  return { lrc, yrc, tlyric };
};

const decodeBasicHtmlEntities = (input: string) => input.replace(
  /&(apos|quot|amp|lt|gt|#(\d+)|#x([0-9a-fA-F]+));/g,
  (match, entity: string, dec?: string, hex?: string) => {
    if (entity === "apos") return "'";
    if (entity === "quot") return '"';
    if (entity === "amp") return "&";
    if (entity === "lt") return "<";
    if (entity === "gt") return ">";
    const code = dec ? Number.parseInt(dec, 10) : hex ? Number.parseInt(hex, 16) : NaN;
    return Number.isInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
  },
);

export const resolveTencentLyrics = async (songmid: string) => {
  if (!/^[A-Za-z0-9]{4,32}$/.test(songmid)) {
    throw new ApiError(400, "MUSIC_TRACK_ID_INVALID", "QQ 音乐歌曲 MID 格式无效");
  }
  const upstream = new URL(QQ_LYRIC_ENDPOINT);
  upstream.searchParams.set("songmid", songmid);
  upstream.searchParams.set("format", "json");
  upstream.searchParams.set("nobase64", "1");

  const payload = await fetchOfficialJson<{ code?: unknown; lyric?: unknown; trans?: unknown }>(
    upstream,
    { headers: QQ_HEADERS },
    8000,
    "MUSIC_LYRIC_FAILED",
    "QQ 音乐歌词暂时无法获取",
    "MUSIC_LYRIC_INVALID",
    "歌词服务返回无效数据",
  );

  const lrc = typeof payload.lyric === "string" ? decodeBasicHtmlEntities(payload.lyric) : "";
  const tlyric = typeof payload.trans === "string" ? decodeBasicHtmlEntities(payload.trans) : "";
  if (!lrc) {
    throw new ApiError(404, "MUSIC_LYRIC_EMPTY", "这首歌曲暂无歌词");
  }
  return { lrc, yrc: "", tlyric };
};

export const fetchMusicPlaylist = async ({ server, type, id }: MusicQuery) => {
  if (server === "netease") return fetchNeteasePlaylist(type, id);
  if (server === "tencent") return fetchTencentPlaylist(type, id);
  throw new ApiError(400, "MUSIC_SERVER_UNSUPPORTED", "目前仅支持网易云音乐与 QQ 音乐官方直连接口");
};
