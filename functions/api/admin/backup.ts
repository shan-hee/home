import {
  apiResponse,
  ApiError,
  errorResponse,
  getRequestId,
  parseJsonBody,
  requireSameOrigin,
} from "../../lib/api";
import { prepareAuditLog, requireOwnerSession } from "../../lib/auth";
import { deleteCachedResponse } from "../../lib/cache";
import {
  CONTENT_SECTION_KEYS,
  isContentSectionKey,
  loadAdminContent,
  normalizeContentSection,
  siteConfigCacheUrl,
  versionCacheUrl,
  type ContentSectionKey,
} from "../../lib/siteContent";
import type { PagesContext } from "../../lib/types";

interface ImportBody {
  sections?: unknown;
  dropMissingAssets?: unknown;
}

interface SiteLinkValue {
  name: string;
  link: string;
  iconMode: "text" | "icon" | "asset";
  iconValue: string;
  iconColor: string;
  category?: string;
}

interface WallpaperValue {
  source: "bing" | "wallhaven" | "custom";
  desktopAssetId: string | null;
  mobileAssetId: string | null;
}

export const onRequestGet = async (context: PagesContext) => {
  const requestId = getRequestId(context.request);
  try {
    await requireOwnerSession(context.request, context.env, context.waitUntil);
    const snapshot = await loadAdminContent(context.env.DB);
    return apiResponse({
      format: "home-backup-v1",
      exportedAt: new Date().toISOString(),
      schemaVersion: snapshot.schemaVersion,
      sections: snapshot.sections,
    }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
};

export const onRequestPost = async (context: PagesContext) => {
  const requestId = getRequestId(context.request);
  try {
    requireSameOrigin(context.request);
    const session = await requireOwnerSession(context.request, context.env, context.waitUntil);
    const body = await parseJsonBody<ImportBody>(context.request, 512 * 1024);
    if (!body || typeof body.sections !== "object" || body.sections === null || Array.isArray(body.sections)) {
      throw new ApiError(400, "INVALID_BACKUP_FORMAT", "备份文件缺少有效的 sections 数据");
    }

    const dropMissingAssets = body.dropMissingAssets !== false;
    const rawSections = body.sections as Record<string, unknown>;
    const normalizedEntries: Array<[ContentSectionKey, unknown]> = [];
    for (const key of Object.keys(rawSections)) {
      if (!isContentSectionKey(key)) continue;
      normalizedEntries.push([key, normalizeContentSection(key, rawSections[key])]);
    }
    if (normalizedEntries.length === 0) {
      throw new ApiError(400, "INVALID_BACKUP_EMPTY", "备份文件中没有可导入的配置分区");
    }

    const normalizedMap = new Map<ContentSectionKey, unknown>(normalizedEntries);
    const warnings: string[] = [];

    // 校验或兼容缺失的 R2 壁纸资源
    if (normalizedMap.has("wallpaper")) {
      const wallpaper = structuredClone(normalizedMap.get("wallpaper") as WallpaperValue);
      for (const variant of ["desktop", "mobile"] as const) {
        const key = variant === "desktop" ? "desktopAssetId" : "mobileAssetId";
        const assetId = wallpaper[key];
        if (!assetId) continue;
        const found = await context.env.DB.prepare(
          "SELECT id FROM assets WHERE id = ? AND kind = 'wallpaper' AND variant = ?",
        ).bind(assetId, variant).first<{ id: string }>();
        if (!found) {
          if (!dropMissingAssets) {
            throw new ApiError(400, "INVALID_WALLPAPER_ASSET", `${variant === "desktop" ? "桌面端" : "移动端"}壁纸资源不存在`);
          }
          wallpaper[key] = null;
          warnings.push(`${variant === "desktop" ? "桌面端" : "移动端"}自定义壁纸在当前环境不存在，已重置为未选择`);
        }
      }
      normalizedMap.set("wallpaper", wallpaper);
    }

    // 校验或降级缺失的 R2 网站图标资源
    const linkSections: Array<"siteLinks" | "privateLinks"> = ["siteLinks", "privateLinks"];
    const referencedIconIds = new Set<string>();
    for (const sectionKey of linkSections) {
      const list = normalizedMap.get(sectionKey) as SiteLinkValue[] | undefined;
      list?.forEach((item) => {
        if (item.iconMode === "asset") referencedIconIds.add(item.iconValue);
      });
    }
    if (referencedIconIds.size > 0) {
      const ids = [...referencedIconIds];
      const placeholders = ids.map(() => "?").join(", ");
      const existingRows = await context.env.DB.prepare(
        `SELECT id FROM assets WHERE kind = 'site_icon' AND id IN (${placeholders})`,
      ).bind(...ids).all<{ id: string }>();
      const existingIds = new Set((existingRows.results || []).map((row) => row.id));

      for (const sectionKey of linkSections) {
        const list = normalizedMap.get(sectionKey) as SiteLinkValue[] | undefined;
        if (!list) continue;
        let downgraded = 0;
        const nextList = list.map((item) => {
          if (item.iconMode !== "asset" || existingIds.has(item.iconValue)) return item;
          if (!dropMissingAssets) {
            throw new ApiError(400, "INVALID_SITE_ICON_ASSET", `网站「${item.name}」引用的 R2 图标不存在`);
          }
          downgraded += 1;
          return { ...item, iconMode: "icon" as const, iconValue: "ri:links-fill" };
        });
        if (downgraded > 0) {
          warnings.push(`${sectionKey === "privateLinks" ? "私密网站" : "公开网站"}中有 ${downgraded} 项缺失的 R2 图标，已回退为默认图标`);
        }
        normalizedMap.set(sectionKey, nextList);
      }
    }

    const now = new Date().toISOString();
    const importedKeys = CONTENT_SECTION_KEYS.filter((key) => normalizedMap.has(key));
    const statements = importedKeys.map((key) => context.env.DB.prepare(`
      INSERT INTO content_sections (
        section_key, content_json, revision, updated_at, updated_by_device
      ) VALUES (?, ?, 1, ?, ?)
      ON CONFLICT(section_key) DO UPDATE SET
        content_json = excluded.content_json,
        revision = content_sections.revision + 1,
        updated_at = excluded.updated_at,
        updated_by_device = excluded.updated_by_device
    `).bind(key, JSON.stringify(normalizedMap.get(key)), now, session.deviceId));

    statements.push(
      prepareAuditLog(context.env, session, "backup.import", "all", {
        sections: importedKeys,
        warningsCount: warnings.length,
      }, now),
    );

    await context.env.DB.batch(statements);
    await Promise.all([
      deleteCachedResponse(siteConfigCacheUrl(context.request)),
      deleteCachedResponse(versionCacheUrl(context.request)),
    ]);

    const snapshot = await loadAdminContent(context.env.DB);
    return apiResponse({
      importedSections: importedKeys,
      warnings,
      snapshot,
    }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
};
