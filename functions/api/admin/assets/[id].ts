import { apiResponse, ApiError, errorResponse, getRequestId, requireSameOrigin } from "../../../lib/api";
import { requireOwnerSession } from "../../../lib/auth";
import { deleteCachedResponse } from "../../../lib/cache";
import { assetCacheUrl, UUID_PATTERN } from "../../../lib/siteContent";
import type { PagesContext } from "../../../lib/types";

interface AssetRow {
  id: string;
  object_key: string;
  kind: "wallpaper" | "site_icon";
}

const routeId = (context: PagesContext) => {
  const value = context.params?.id;
  return (Array.isArray(value) ? value[0] : value)?.trim() || "";
};

const changes = (result: { meta?: Record<string, unknown> }) => {
  const value = Number(result.meta?.changes || 0);
  return Number.isFinite(value) ? value : 0;
};

export const onRequestDelete = async (context: PagesContext) => {
  const requestId = getRequestId(context.request);
  try {
    requireSameOrigin(context.request);
    const session = await requireOwnerSession(context.request, context.env, context.waitUntil);
    const id = routeId(context);
    if (!UUID_PATTERN.test(id)) throw new ApiError(404, "ASSET_NOT_FOUND", "资源不存在");

    const asset = await context.env.DB.prepare("SELECT id, object_key, kind FROM assets WHERE id = ?").bind(id).first<AssetRow>();
    if (!asset) throw new ApiError(404, "ASSET_NOT_FOUND", "资源不存在");

    const deleteStatement = asset.kind === "wallpaper"
      ? context.env.DB.prepare(`
          DELETE FROM assets
          WHERE id = ?
            AND kind = 'wallpaper'
            AND NOT EXISTS (
              SELECT 1 FROM content_sections
              WHERE section_key = 'wallpaper'
                AND (
                  json_extract(content_json, '$.desktopAssetId') = assets.id
                  OR json_extract(content_json, '$.mobileAssetId') = assets.id
                )
            )
        `).bind(id)
      : context.env.DB.prepare(`
          DELETE FROM assets
          WHERE id = ?
            AND kind = 'site_icon'
            AND NOT EXISTS (
              SELECT 1
              FROM content_sections, json_each(content_sections.content_json) AS item
              WHERE content_sections.section_key IN ('siteLinks', 'privateLinks')
                AND json_extract(item.value, '$.iconMode') = 'asset'
                AND json_extract(item.value, '$.iconValue') = assets.id
            )
        `).bind(id);

    const now = new Date().toISOString();
    const [deleteResult] = await context.env.DB.batch([
      deleteStatement,
      context.env.DB.prepare(`
        INSERT INTO audit_logs (action, target, detail_json, device_id, created_at)
        SELECT 'asset.delete', ?, '{}', ?, ?
        WHERE NOT EXISTS (SELECT 1 FROM assets WHERE id = ?)
      `).bind(id, session.deviceId, now, id),
    ]);

    if (!deleteResult || changes(deleteResult) !== 1) {
      const stillExists = await context.env.DB.prepare("SELECT id FROM assets WHERE id = ?").bind(id).first<{ id: string }>();
      if (stillExists) {
        throw new ApiError(
          409,
          "ASSET_IN_USE",
          asset.kind === "wallpaper" ? "当前壁纸正在使用，不能删除" : "当前网站图标正在使用，不能删除",
        );
      }
      throw new ApiError(404, "ASSET_NOT_FOUND", "资源不存在");
    }

    await context.env.ASSET_BUCKET.delete(asset.object_key).catch((error) => {
      console.error("删除 R2 资源对象失败：", error);
    });
    await Promise.all([
      deleteCachedResponse(assetCacheUrl(context.request, id, asset.kind, false)),
      deleteCachedResponse(assetCacheUrl(context.request, id, asset.kind, true)),
    ]);
    return apiResponse({ deleted: true, id }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
};
