import { ApiError } from "./api";
import type { D1Database } from "./types";

export const PUBLIC_SECTION_KEYS = [
  "profile",
  "siteLinks",
  "socialLinks",
  "music",
  "wallpaper",
  "preferences",
  "hitokoto",
  "countdowns",
] as const;

export const PRIVATE_SECTION_KEYS = [
  "privateLinks",
  "ownerNotes",
] as const;

export const CONTENT_SECTION_KEYS = [
  ...PUBLIC_SECTION_KEYS,
  ...PRIVATE_SECTION_KEYS,
] as const;

export type PublicSectionKey = typeof PUBLIC_SECTION_KEYS[number];
export type PrivateSectionKey = typeof PRIVATE_SECTION_KEYS[number];
export type ContentSectionKey = typeof CONTENT_SECTION_KEYS[number];

const OPTIONAL_SECTION_DEFAULTS: Partial<Record<ContentSectionKey, unknown>> = {
  countdowns: [],
  privateLinks: [],
  ownerNotes: { text: "", todos: [] },
};

interface ContentRow {
  section_key: ContentSectionKey;
  content_json: string;
  revision: number;
  updated_at: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null && !Array.isArray(value);
};

const knownKeys = (value: Record<string, unknown>, keys: readonly string[]) => {
  const allowed = new Set(keys);
  if (Object.keys(value).some((key) => !allowed.has(key))) {
    throw new ApiError(400, "UNKNOWN_CONTENT_FIELD", "配置包含不支持的字段");
  }
};

const text = (value: unknown, name: string, maxLength: number, allowEmpty = true) => {
  if (typeof value !== "string") throw new ApiError(400, "INVALID_CONTENT", `${name}格式无效`);
  const normalized = value.trim();
  if ((!allowEmpty && !normalized) || normalized.length > maxLength) {
    throw new ApiError(400, "INVALID_CONTENT", `${name}长度无效`);
  }
  return normalized;
};

const rawMultilineText = (value: unknown, name: string, maxLength: number) => {
  if (typeof value !== "string") throw new ApiError(400, "INVALID_CONTENT", `${name}格式无效`);
  if (value.length > maxLength) {
    throw new ApiError(400, "INVALID_CONTENT", `${name}长度无效`);
  }
  return value;
};

const url = (value: unknown, name: string, protocols = ["https:"]) => {
  const normalized = text(value, name, 500, false);
  try {
    const parsed = new URL(normalized);
    if (!protocols.includes(parsed.protocol)) throw new Error("protocol");
    return parsed.toString();
  } catch {
    throw new ApiError(400, "INVALID_CONTENT_URL", `${name}不是安全地址`);
  }
};

const assetUrl = (value: unknown, name: string) => {
  const normalized = text(value, name, 500, false);
  if (normalized.startsWith("/") && !normalized.startsWith("//")) return normalized;
  return url(normalized, name);
};

const githubRepositoryUrl = (value: unknown) => {
  const normalized = url(value, "代码仓库");
  const parsed = new URL(normalized);
  const segments = parsed.pathname.split("/").filter(Boolean);
  const repositoryName = segments[1]?.replace(/\.git$/i, "") || "";
  if (
    parsed.hostname.toLowerCase() !== "github.com"
    || parsed.search
    || parsed.hash
    || segments.length !== 2
    || !segments.every((segment) => /^[\w.-]+$/.test(segment))
    || !repositoryName
  ) {
    throw new ApiError(400, "INVALID_CONTENT_URL", "代码仓库必须是 GitHub 仓库地址");
  }
  return `https://github.com/${segments[0]}/${repositoryName}`;
};

const isoDate = (value: unknown, name: string, allowEmpty = true) => {
  const normalized = text(value, name, 10, allowEmpty);
  if (!normalized) return "";
  const match = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) throw new ApiError(400, "INVALID_CONTENT", `${name}格式应为 YYYY-MM-DD`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year
    || parsed.getUTCMonth() !== month - 1
    || parsed.getUTCDate() !== day
  ) {
    throw new ApiError(400, "INVALID_CONTENT", `${name}不是有效日期`);
  }
  return normalized;
};

const iconCode = (value: unknown, name = "图标代码") => {
  const normalized = text(value, name, 80, false).toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*:[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalized)) {
    throw new ApiError(400, "INVALID_CONTENT", `${name}格式无效`);
  }
  return normalized;
};

const color = (value: unknown, name: string) => {
  const normalized = text(value, name, 7, false).toUpperCase();
  if (!/^#[0-9A-F]{6}$/.test(normalized)) {
    throw new ApiError(400, "INVALID_CONTENT", `${name}格式无效`);
  }
  return normalized;
};

const iconText = (value: unknown) => {
  const normalized = text(value, "网站图标文字", 16, false);
  if ([...normalized].length > 4) {
    throw new ApiError(400, "INVALID_CONTENT", "网站图标文字长度无效");
  }
  return normalized;
};

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const assetId = (value: unknown, name: string) => {
  const normalized = text(value, name, 36, false);
  if (!UUID_PATTERN.test(normalized)) {
    throw new ApiError(400, "INVALID_CONTENT", `${name}格式无效`);
  }
  return normalized;
};

const profile = (value: unknown) => {
  if (!isRecord(value)) throw new ApiError(400, "INVALID_CONTENT", "站点资料格式无效");
  knownKeys(value, [
    "siteName", "author", "keywords", "description", "siteUrl", "mainName",
    "siteLogo", "mainLogo", "appleLogo", "startDate", "icp", "mps", "repositoryUrl",
  ]);
  return {
    siteName: text(value.siteName, "站点名称", 80, false),
    author: text(value.author, "作者", 80, false),
    keywords: text(value.keywords, "关键词", 300),
    description: text(value.description, "站点描述", 300),
    siteUrl: url(value.siteUrl, "站点地址", ["http:", "https:"]),
    mainName: text(value.mainName, "主页名称", 80, false),
    siteLogo: assetUrl(value.siteLogo, "站点图标"),
    mainLogo: assetUrl(value.mainLogo, "主页图标"),
    appleLogo: assetUrl(value.appleLogo, "Apple 图标"),
    startDate: isoDate(value.startDate, "建站日期", true),
    icp: text(value.icp, "ICP 备案号", 80),
    mps: text(value.mps, "公安备案号", 80),
    repositoryUrl: githubRepositoryUrl(value.repositoryUrl),
  };
};

const normalizeSiteLinksList = (value: unknown, label: string) => {
  if (!Array.isArray(value) || value.length > 60) {
    throw new ApiError(400, "INVALID_CONTENT", `${label}格式无效`);
  }
  return value.map((item, index) => {
    if (!isRecord(item)) throw new ApiError(400, "INVALID_CONTENT", `${label}第 ${index + 1} 项格式无效`);
    knownKeys(item, ["name", "link", "iconMode", "iconValue", "iconColor", "category"]);
    const iconMode = text(item.iconMode, "网站图标类型", 10, false);
    if (iconMode !== "text" && iconMode !== "icon" && iconMode !== "asset") {
      throw new ApiError(400, "INVALID_CONTENT", "网站图标类型无效");
    }
    const link = url(item.link, "网站地址", ["http:", "https:"]);
    const category = item.category === undefined ? "" : text(item.category, "网站分类", 20, true);
    const normalized: {
      name: string;
      link: string;
      iconMode: "text" | "icon" | "asset";
      iconValue: string;
      iconColor: string;
      category?: string;
    } = {
      name: text(item.name, "网站名称", 80, false),
      link,
      iconMode,
      iconValue: iconMode === "icon"
        ? iconCode(item.iconValue, "网站图标代码")
        : iconMode === "asset"
          ? assetId(item.iconValue, "网站图标资源")
          : iconText(item.iconValue),
      iconColor: color(item.iconColor, "网站图标颜色"),
    };
    if (category) normalized.category = category;
    return normalized;
  });
};

const siteLinks = (value: unknown) => normalizeSiteLinksList(value, "网站列表");
const privateLinks = (value: unknown) => normalizeSiteLinksList(value, "私密网站列表");

const socialLinks = (value: unknown) => {
  if (!Array.isArray(value) || value.length > 30) {
    throw new ApiError(400, "INVALID_CONTENT", "社交链接格式无效");
  }
  return value.map((item, index) => {
    if (!isRecord(item)) throw new ApiError(400, "INVALID_CONTENT", `社交链接 ${index + 1} 格式无效`);
    knownKeys(item, ["name", "icon", "url"]);
    return {
      name: text(item.name, "社交名称", 80, false),
      icon: iconCode(item.icon, "社交图标代码"),
      url: url(item.url, "社交地址", ["https:", "mailto:"]),
    };
  });
};

const music = (value: unknown) => {
  if (!isRecord(value)) throw new ApiError(400, "INVALID_CONTENT", "音乐配置格式无效");
  knownKeys(value, ["server", "type", "id", "playlistIds"]);
  const server = text(value.server, "音乐平台", 20, false);
  const type = text(value.type, "音乐类型", 20, false);
  if (!(["netease", "tencent", "kugou", "baidu", "kuwo"] as string[]).includes(server)) {
    throw new ApiError(400, "INVALID_CONTENT", "不支持的音乐平台");
  }
  if (!(["search", "song", "album", "artist", "playlist", "user"] as string[]).includes(type)) {
    throw new ApiError(400, "INVALID_CONTENT", "不支持的音乐类型");
  }
  if (type === "user" && server !== "netease") {
    throw new ApiError(400, "INVALID_CONTENT", "用户歌单目前只支持网易云音乐");
  }
  const id = text(value.id, type === "user" ? "网易云用户 ID" : "音乐 ID", 120);
  if (type === "user" && !/^\d{1,20}$/.test(id)) {
    throw new ApiError(400, "INVALID_CONTENT", "网易云用户 ID 格式无效");
  }
  if (!Array.isArray(value.playlistIds) || value.playlistIds.length > 50) {
    throw new ApiError(400, "INVALID_CONTENT", "音乐歌单选择格式无效");
  }
  const playlistIds = value.playlistIds.map((playlistId, index) => {
    if (typeof playlistId !== "string" || !/^\d{1,20}$/.test(playlistId)) {
      throw new ApiError(400, "INVALID_CONTENT", `第 ${index + 1} 个歌单 ID 格式无效`);
    }
    return playlistId;
  });
  if (new Set(playlistIds).size !== playlistIds.length) {
    throw new ApiError(400, "INVALID_CONTENT", "音乐歌单选择存在重复项");
  }
  if (type === "user" && playlistIds.length === 0) {
    throw new ApiError(400, "INVALID_CONTENT", "请至少选择一个用户歌单");
  }
  if (type !== "user" && playlistIds.length > 0) {
    throw new ApiError(400, "INVALID_CONTENT", "当前音乐类型不能保存用户歌单");
  }
  return {
    server,
    type,
    id,
    playlistIds,
  };
};

const nullableAssetId = (value: unknown, name: string) => {
  if (value === null) return null;
  const normalized = text(value, name, 36, false);
  if (!UUID_PATTERN.test(normalized)) throw new ApiError(400, "INVALID_CONTENT", `${name}格式无效`);
  return normalized;
};

const wallpaper = (value: unknown) => {
  if (!isRecord(value)) throw new ApiError(400, "INVALID_CONTENT", "壁纸配置格式无效");
  knownKeys(value, ["source", "desktopAssetId", "mobileAssetId"]);
  const source = text(value.source, "壁纸来源", 20, false);
  if (!(["bing", "wallhaven", "custom"] as string[]).includes(source)) {
    throw new ApiError(400, "INVALID_CONTENT", "壁纸来源无效");
  }
  return {
    source,
    desktopAssetId: nullableAssetId(value.desktopAssetId, "桌面端壁纸"),
    mobileAssetId: nullableAssetId(value.mobileAssetId, "移动端壁纸"),
  };
};

const boolean = (value: unknown, name: string) => {
  if (typeof value !== "boolean") throw new ApiError(400, "INVALID_CONTENT", `${name}格式无效`);
  return value;
};

const SEARCH_ENGINES = ["google", "bing", "baidu", "duckduckgo", "github"] as const;

const preferences = (value: unknown) => {
  if (!isRecord(value)) throw new ApiError(400, "INVALID_CONTENT", "全局偏好格式无效");
  knownKeys(value, [
    "siteStartShow", "footerBlur", "messageNameShow", "playerAutoplay",
    "playerKeyboardShortcuts", "playerDefaultVolume", "playerDefaultOrder",
    "wallpaperRotationMinutes", "weatherLocation",
    "wallpaperOverlayOpacity", "wallpaperBlur", "defaultSearchEngine",
  ]);
  const playerDefaultOrder = text(value.playerDefaultOrder, "默认播放顺序", 10, false);
  if (!(["list", "single", "shuffle"] as string[]).includes(playerDefaultOrder)) {
    throw new ApiError(400, "INVALID_CONTENT", "默认播放顺序无效");
  }
  const playerDefaultVolume = Number(value.playerDefaultVolume);
  if (!Number.isFinite(playerDefaultVolume) || playerDefaultVolume < 0 || playerDefaultVolume > 1) {
    throw new ApiError(400, "INVALID_CONTENT", "默认音量范围无效");
  }
  const wallpaperRotationMinutes = Number(value.wallpaperRotationMinutes);
  if (!Number.isInteger(wallpaperRotationMinutes) || wallpaperRotationMinutes < 0 || wallpaperRotationMinutes > 10080) {
    throw new ApiError(400, "INVALID_CONTENT", "壁纸切换时间应为 0 到 10080 分钟");
  }
  const wallpaperOverlayOpacity = value.wallpaperOverlayOpacity === undefined
    ? 0.18
    : Number(value.wallpaperOverlayOpacity);
  if (!Number.isFinite(wallpaperOverlayOpacity) || wallpaperOverlayOpacity < 0 || wallpaperOverlayOpacity > 0.85) {
    throw new ApiError(400, "INVALID_CONTENT", "背景遮罩浓度范围无效");
  }
  const wallpaperBlur = value.wallpaperBlur === undefined
    ? 0
    : Number(value.wallpaperBlur);
  if (!Number.isInteger(wallpaperBlur) || wallpaperBlur < 0 || wallpaperBlur > 24) {
    throw new ApiError(400, "INVALID_CONTENT", "背景模糊度应为 0 到 24 像素");
  }
  const defaultSearchEngine = value.defaultSearchEngine === undefined
    ? "google"
    : text(value.defaultSearchEngine, "默认搜索引擎", 20, false);
  if (!(SEARCH_ENGINES as readonly string[]).includes(defaultSearchEngine)) {
    throw new ApiError(400, "INVALID_CONTENT", "不支持的默认搜索引擎");
  }

  let weatherLocation = null;
  if (value.weatherLocation !== null) {
    if (!isRecord(value.weatherLocation)) throw new ApiError(400, "INVALID_CONTENT", "默认天气城市格式无效");
    knownKeys(value.weatherLocation, ["city", "latitude", "longitude"]);
    const latitude = Number(value.weatherLocation.latitude);
    const longitude = Number(value.weatherLocation.longitude);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      throw new ApiError(400, "INVALID_CONTENT", "默认天气坐标无效");
    }
    weatherLocation = {
      city: text(value.weatherLocation.city, "默认天气城市", 80, false),
      latitude,
      longitude,
    };
  }
  return {
    siteStartShow: boolean(value.siteStartShow, "建站日期显示"),
    footerBlur: boolean(value.footerBlur, "底栏背景模糊"),
    messageNameShow: boolean(value.messageNameShow, "主页名称显示"),
    playerAutoplay: boolean(value.playerAutoplay, "自动播放"),
    playerKeyboardShortcuts: boolean(value.playerKeyboardShortcuts, "播放器快捷键"),
    playerDefaultVolume: Math.round(playerDefaultVolume * 100) / 100,
    playerDefaultOrder,
    wallpaperRotationMinutes,
    wallpaperOverlayOpacity: Math.round(wallpaperOverlayOpacity * 100) / 100,
    wallpaperBlur,
    defaultSearchEngine: defaultSearchEngine as typeof SEARCH_ENGINES[number],
    weatherLocation,
  };
};

const hitokoto = (value: unknown) => {
  if (!isRecord(value)) throw new ApiError(400, "INVALID_CONTENT", "一言配置格式无效");
  knownKeys(value, ["mode", "categories", "fixedText", "fixedFrom", "fallbackText", "fallbackFrom"]);
  const mode = text(value.mode, "一言模式", 20, false);
  if (!(["remote", "fixed"] as string[]).includes(mode)) {
    throw new ApiError(400, "INVALID_CONTENT", "不支持的一言模式");
  }
  if (!Array.isArray(value.categories) || value.categories.length > 12) {
    throw new ApiError(400, "INVALID_CONTENT", "一言分类格式无效");
  }
  return {
    mode,
    categories: value.categories.map((category) => text(category, "一言分类", 20, false)),
    fixedText: text(value.fixedText, "固定一言", 300),
    fixedFrom: text(value.fixedFrom, "固定一言来源", 80),
    fallbackText: text(value.fallbackText, "一言回退文本", 300, false),
    fallbackFrom: text(value.fallbackFrom, "一言回退来源", 80, false),
  };
};

const countdowns = (value: unknown) => {
  if (!Array.isArray(value) || value.length > 30) {
    throw new ApiError(400, "INVALID_CONTENT", "倒数日列表格式无效");
  }
  const seenIds = new Set<string>();
  return value.map((item, index) => {
    if (!isRecord(item)) throw new ApiError(400, "INVALID_CONTENT", `倒数日 ${index + 1} 格式无效`);
    knownKeys(item, ["id", "title", "targetDate", "note"]);
    const id = text(item.id, "倒数日标识", 40, false);
    if (seenIds.has(id)) throw new ApiError(400, "INVALID_CONTENT", "倒数日标识重复");
    seenIds.add(id);
    const note = item.note === undefined ? "" : text(item.note, "倒数日备注", 120, true);
    const normalized: { id: string; title: string; targetDate: string; note?: string } = {
      id,
      title: text(item.title, "倒数日标题", 60, false),
      targetDate: isoDate(item.targetDate, "目标日期", false),
    };
    if (note) normalized.note = note;
    return normalized;
  });
};

const ownerNotes = (value: unknown) => {
  if (!isRecord(value)) throw new ApiError(400, "INVALID_CONTENT", "便签与待办格式无效");
  knownKeys(value, ["text", "todos"]);
  if (!Array.isArray(value.todos) || value.todos.length > 100) {
    throw new ApiError(400, "INVALID_CONTENT", "待办列表格式无效");
  }
  const seenIds = new Set<string>();
  const todos = value.todos.map((item, index) => {
    if (!isRecord(item)) throw new ApiError(400, "INVALID_CONTENT", `待办 ${index + 1} 格式无效`);
    knownKeys(item, ["id", "text", "done"]);
    const id = text(item.id, "待办标识", 40, false);
    if (seenIds.has(id)) throw new ApiError(400, "INVALID_CONTENT", "待办标识重复");
    seenIds.add(id);
    return {
      id,
      text: text(item.text, "待办内容", 200, false),
      done: boolean(item.done, "待办完成状态"),
    };
  });
  return {
    text: rawMultilineText(value.text, "便签内容", 8000),
    todos,
  };
};

const validators = {
  profile,
  siteLinks,
  socialLinks,
  music,
  wallpaper,
  preferences,
  hitokoto,
  countdowns,
  privateLinks,
  ownerNotes,
} as const;

type ValidatedSectionMap = {
  [Key in ContentSectionKey]: ReturnType<(typeof validators)[Key]>;
};

export const isContentSectionKey = (value: string): value is ContentSectionKey => {
  return (CONTENT_SECTION_KEYS as readonly string[]).includes(value);
};

export const isPrivateSectionKey = (value: ContentSectionKey): value is PrivateSectionKey => {
  return (PRIVATE_SECTION_KEYS as readonly string[]).includes(value);
};

export const normalizeContentSection = <Key extends ContentSectionKey>(
  section: Key,
  value: unknown,
): ValidatedSectionMap[Key] => {
  return validators[section](value) as ValidatedSectionMap[Key];
};

const parseStoredSection = <Key extends ContentSectionKey>(key: Key, contentJson: string) => {
  try {
    const parsed = JSON.parse(contentJson) as unknown;
    return normalizeContentSection(key, parsed);
  } catch (error) {
    if (error instanceof ApiError) {
      throw new ApiError(500, "INVALID_STORED_CONTENT", "站点配置暂时不可用");
    }
    throw error;
  }
};

export const loadContentSection = async <Key extends ContentSectionKey>(
  db: D1Database,
  key: Key,
) => {
  const row = await db.prepare(`
    SELECT section_key, content_json, revision, updated_at
    FROM content_sections
    WHERE section_key = ?
  `).bind(key).first<ContentRow>();
  if (!row) {
    if (key in OPTIONAL_SECTION_DEFAULTS) {
      return {
        content: normalizeContentSection(key, structuredClone(OPTIONAL_SECTION_DEFAULTS[key])),
        revision: 0,
        updatedAt: "",
      };
    }
    throw new ApiError(503, "SITE_CONFIG_NOT_INITIALIZED", "站点配置尚未初始化");
  }
  return {
    content: parseStoredSection(key, row.content_json),
    revision: Number(row.revision),
    updatedAt: row.updated_at,
  };
};

const loadSectionsByKeys = async <Keys extends readonly ContentSectionKey[]>(
  db: D1Database,
  sectionKeys: Keys,
) => {
  const result = await db.prepare(`
    SELECT section_key, content_json, revision, updated_at
    FROM content_sections
    ORDER BY section_key
  `).all<ContentRow>();
  const rows = result.results || [];
  const rowMap = new Map(rows.map((row) => [row.section_key, row]));
  const sections: Record<string, unknown> = {};
  const sectionRevisions: Record<string, number> = {};
  let generatedAt = "";

  for (const key of sectionKeys) {
    const row = rowMap.get(key);
    if (!row) {
      if (key in OPTIONAL_SECTION_DEFAULTS) {
        sections[key] = normalizeContentSection(key, structuredClone(OPTIONAL_SECTION_DEFAULTS[key]));
        sectionRevisions[key] = 0;
        continue;
      }
      throw new ApiError(503, "SITE_CONFIG_NOT_INITIALIZED", "站点配置尚未初始化");
    }
    sections[key] = parseStoredSection(key, row.content_json);
    sectionRevisions[key] = Number(row.revision);
    if (row.updated_at > generatedAt) generatedAt = row.updated_at;
  }

  const revision = sectionKeys.map((key) => `${key}:${sectionRevisions[key]}`).join("|");
  return {
    schemaVersion: 8,
    revision,
    generatedAt,
    etag: `W/"site-config-${revision}"`,
    sectionRevisions,
    sections,
  };
};

export const loadSiteContent = (db: D1Database) => loadSectionsByKeys(db, PUBLIC_SECTION_KEYS);
export const loadAdminContent = (db: D1Database) => loadSectionsByKeys(db, CONTENT_SECTION_KEYS);

export const siteConfigCacheUrl = (request: Request) => {
  return new URL("/__edge-cache/site-config-v9", request.url).toString();
};

export const musicCacheUrl = (request: Request, revision: number, playlistId = "") => {
  const cache = new URL("/__edge-cache/music-v8", request.url);
  cache.searchParams.set("revision", String(revision));
  if (playlistId) cache.searchParams.set("playlistId", playlistId);
  return cache.toString();
};

export const userPlaylistsCacheUrl = (request: Request, userId: string) => {
  const cache = new URL("/__edge-cache/music-user-playlists-v1", request.url);
  cache.searchParams.set("uid", userId);
  return cache.toString();
};

export const hitokotoCacheUrl = (request: Request, revision: number) => {
  const cache = new URL("/__edge-cache/hitokoto-v2", request.url);
  cache.searchParams.set("revision", String(revision));
  return cache.toString();
};

export const versionCacheUrl = (request: Request) => {
  return new URL("/__edge-cache/version-v2", request.url).toString();
};

export const assetCacheUrl = (
  request: Request,
  id: string,
  kind: "wallpaper" | "site_icon",
  download: boolean,
) => {
  const cache = new URL(`/__edge-cache/assets-v1/${encodeURIComponent(id)}`, request.url);
  cache.searchParams.set("kind", kind);
  cache.searchParams.set("download", download ? "1" : "0");
  return cache.toString();
};
