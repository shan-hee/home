import { apiResponse, ApiError, errorResponse, getRequestId } from "../lib/api";
import { getOwnerSession } from "../lib/auth";
import { cachedResponse } from "../lib/cache";
import { loadContentSection, UUID_PATTERN } from "../lib/siteContent";
import { fetchRemoteWallpaper } from "../lib/wallpaper";
import type { RemoteWallpaperSource, WallpaperVariant } from "../lib/wallpaper";
import type { PagesContext } from "../lib/types";

interface AssetRow {
  id: string;
}

const secondsUntilUtcMidnight = (nowMs: number) => {
  const now = new Date(nowMs);
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(60, Math.floor((next - nowMs) / 1000));
};

export const onRequestGet = async (context: PagesContext) => {
  const requestId = getRequestId(context.request);
  try {
    const params = new URL(context.request.url).searchParams;
    const source = params.get("source");
    const variant = params.get("variant");
    if (source !== "bing" && source !== "wallhaven" && source !== "custom") {
      throw new ApiError(400, "WALLPAPER_SOURCE_INVALID", "壁纸来源无效");
    }
    if (variant !== "desktop" && variant !== "mobile") {
      throw new ApiError(400, "WALLPAPER_VARIANT_INVALID", "壁纸尺寸类型无效");
    }

    if (source === "custom") {
      const current = params.get("current") || "";
      const cursor = Number(params.get("cursor"));
      if (!UUID_PATTERN.test(current) || !Number.isInteger(cursor) || cursor < 1 || cursor > 1000000) {
        throw new ApiError(400, "WALLPAPER_ROTATION_INVALID", "自定义壁纸轮换参数无效");
      }
      const [{ content: wallpaper }, { content: preferences }] = await Promise.all([
        loadContentSection(context.env.DB, "wallpaper"),
        loadContentSection(context.env.DB, "preferences"),
      ]);
      if (wallpaper.source !== "custom" || preferences.wallpaperRotationMinutes <= 0) {
        const session = await getOwnerSession(context.request, context.env, false);
        if (!session) {
          throw new ApiError(403, "WALLPAPER_ROTATION_DISABLED", "未启用自定义壁纸轮换");
        }
      }
      const result = await context.env.DB.prepare(`
        SELECT id
        FROM assets
        WHERE kind = 'wallpaper' AND variant = ?
        ORDER BY created_at DESC, id
      `).bind(variant).all<AssetRow>();
      const assets = result.results || [];
      const candidates = assets.filter((asset) => asset.id !== current);
      const asset = candidates[(cursor - 1) % candidates.length] || assets.find((item) => item.id === current);
      if (!asset) throw new ApiError(404, "WALLPAPER_NOT_FOUND", "没有可轮换的自定义壁纸");
      const imageUrl = `/api/assets/${encodeURIComponent(asset.id)}`;
      return apiResponse({
        source: "custom",
        variant,
        title: variant === "desktop" ? "自定义桌面壁纸" : "自定义移动壁纸",
        description: variant === "desktop" ? "自定义桌面壁纸" : "自定义移动壁纸",
        imageUrl,
        pageUrl: imageUrl,
      }, requestId, {}, "public, max-age=60");
    }

    const wantsRefresh = params.get("refresh") === "1";
    const ownerBypass = wantsRefresh && Boolean(await getOwnerSession(context.request, context.env, false));
    if (ownerBypass) {
      const wallpaper = await fetchRemoteWallpaper(
        source as RemoteWallpaperSource,
        variant as WallpaperVariant,
        context.env,
      );
      return apiResponse(wallpaper, requestId, {}, "no-store");
    }

    const nowMs = Date.now();
    let slot: string;
    let remainingSeconds: number;
    if (source === "bing") {
      slot = new Date(nowMs).toISOString().slice(0, 10);
      remainingSeconds = secondsUntilUtcMidnight(nowMs);
    } else {
      const { content: preferences } = await loadContentSection(context.env.DB, "preferences");
      const rotationMinutes = preferences.wallpaperRotationMinutes >= 1
        ? preferences.wallpaperRotationMinutes
        : 1440;
      const slotMs = rotationMinutes * 60 * 1000;
      const slotNumber = Math.floor(nowMs / slotMs);
      slot = `${rotationMinutes}-${slotNumber}`;
      remainingSeconds = Math.max(60, Math.ceil(((slotNumber + 1) * slotMs - nowMs) / 1000));
    }

    const cacheUrl = new URL(
      `/__edge-cache/wallpaper-v2/${source}/${variant}/${slot}`,
      context.request.url,
    ).toString();
    return await cachedResponse(cacheUrl, remainingSeconds, context, async () => {
      const wallpaper = await fetchRemoteWallpaper(
        source as RemoteWallpaperSource,
        variant as WallpaperVariant,
        context.env,
      );
      return apiResponse(wallpaper, requestId, {}, `public, max-age=${remainingSeconds}`);
    });
  } catch (error) {
    return errorResponse(error, requestId);
  }
};
