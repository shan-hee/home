export type LinkIconMode = "text" | "icon" | "asset";
export type SearchEngineId = "google" | "bing" | "baidu" | "duckduckgo" | "github";

export interface SiteProfile {
  siteName: string;
  author: string;
  keywords: string;
  description: string;
  siteUrl: string;
  mainName: string;
  siteLogo: string;
  mainLogo: string;
  appleLogo: string;
  startDate: string;
  icp: string;
  mps: string;
  repositoryUrl: string;
}

export interface SiteLinkConfig {
  name: string;
  link: string;
  iconMode: LinkIconMode;
  iconValue: string;
  iconColor: string;
  category?: string;
}

export interface SocialLinkConfig {
  name: string;
  icon: string;
  url: string;
}

export interface MusicContentConfig {
  server: "netease" | "tencent" | "kugou" | "baidu" | "kuwo";
  type: "search" | "song" | "album" | "artist" | "playlist" | "user";
  id: string;
  playlistIds: string[];
}

export interface WallpaperContentConfig {
  source: "bing" | "wallhaven" | "custom";
  desktopAssetId: string | null;
  mobileAssetId: string | null;
}

export interface SitePreferences {
  siteStartShow: boolean;
  footerBlur: boolean;
  messageNameShow: boolean;
  playerAutoplay: boolean;
  playerKeyboardShortcuts: boolean;
  playerDefaultVolume: number;
  playerDefaultOrder: "list" | "single" | "shuffle";
  wallpaperRotationMinutes: number;
  wallpaperOverlayOpacity?: number;
  wallpaperBlur?: number;
  defaultSearchEngine?: SearchEngineId;
  weatherLocation: {
    city: string;
    latitude: number;
    longitude: number;
  } | null;
}

export interface HitokotoContentConfig {
  mode: "remote" | "fixed";
  categories: string[];
  fixedText: string;
  fixedFrom: string;
  fallbackText: string;
  fallbackFrom: string;
}

export interface CountdownItem {
  id: string;
  title: string;
  targetDate: string;
  note?: string;
}

export interface OwnerTodoItem {
  id: string;
  text: string;
  done: boolean;
}

export interface OwnerNotesConfig {
  text: string;
  todos: OwnerTodoItem[];
}

export interface SiteContentSections {
  profile: SiteProfile;
  siteLinks: SiteLinkConfig[];
  socialLinks: SocialLinkConfig[];
  music: MusicContentConfig;
  wallpaper: WallpaperContentConfig;
  preferences: SitePreferences;
  hitokoto: HitokotoContentConfig;
  countdowns: CountdownItem[];
}

export interface PrivateContentSections {
  privateLinks: SiteLinkConfig[];
  ownerNotes: OwnerNotesConfig;
}

export type AllContentSections = SiteContentSections & PrivateContentSections;

export interface SiteContentSnapshot {
  schemaVersion: 8;
  revision: string;
  generatedAt: string;
  etag: string;
  sectionRevisions: Record<keyof SiteContentSections, number>;
  sections: SiteContentSections;
}

export interface AdminContentSnapshot {
  schemaVersion: 8;
  revision: string;
  generatedAt: string;
  etag: string;
  sectionRevisions: Record<keyof AllContentSections, number>;
  sections: AllContentSections;
}
