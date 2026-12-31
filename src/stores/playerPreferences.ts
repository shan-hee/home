import { maxLength, maxValue, minValue, number, object, optional, picklist, pipe, safeParse, string } from "valibot";
import type { MainState } from "@/typings/store";

const STORAGE_KEY = "home:player-preferences:v2";
const playerPreferencesSchema = object({
  playerOrder: optional(picklist(["list", "single", "shuffle"])),
  musicVolume: optional(pipe(number(), minValue(0), maxValue(1))),
  activeMusicPlaylistId: optional(pipe(string(), maxLength(20))),
});

export interface PlayerPreferences {
  playerOrder?: MainState["playerOrder"];
  musicVolume?: number;
  activeMusicPlaylistId?: string;
}

export const loadPlayerPreferences = (): PlayerPreferences | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = safeParse(playerPreferencesSchema, JSON.parse(raw) as unknown);
    if (!parsed.success) return null;
    return parsed.output;
  } catch {
    return null;
  }
};

export const savePlayerPreferences = (patch: PlayerPreferences) => {
  try {
    const existing = loadPlayerPreferences() ?? {};
    const next: PlayerPreferences = { ...existing, ...patch };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 当前页面内的播放器设置仍然有效。
  }
};
