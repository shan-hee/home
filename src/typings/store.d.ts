export type PlayerStatus = "idle" | "loading" | "ready" | "playing" | "paused" | "error";
export type BackgroundEffect = "snow" | "firefly" | "lantern" | "meteor";
export type BackgroundEffectMode = "auto" | "off" | "manual";
export type ThemePreference = "system" | "time" | "light" | "dark";

export interface CommandPaletteTrackItem {
  id: string;
  name: string;
  artist: string;
  index: number;
}

export interface MainState {
  imgLoadStatus: boolean;
  innerWidth: number | null;
  musicBoxOpenState: boolean;
  musicIsOk: boolean;
  musicVolume: number;
  boxOpenState: boolean;
  mobileOpenState: boolean;
  mobileFuncState: boolean;
  playerStatus: PlayerStatus;
  playerFullscreen: boolean;
  playerPlayIntent: boolean;
  playerHasStarted: boolean;
  playerError: string | null;
  playerTitle: string | null;
  playerArtist: string | null;
  playerLyric: string;
  footerPlayerShow: boolean;
  playerOrder: "list" | "single" | "shuffle";
  playerCurrentTime: number;
  playerDuration: number;
  wallpaperSwitchNonce: number;
  commandPaletteOpen: boolean;
  musicCatalogTracks: CommandPaletteTrackItem[];
  musicPlayTrackSignal: { index: number; nonce: number } | null;
  musicControlSignal: { action: "toggle" | "next" | "prev"; nonce: number } | null;
}
