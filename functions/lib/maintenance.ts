import type { AppEnvironment } from "./types";

interface OrphanIconRow {
  id: string;
  object_key: string;
}

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

const changes = (result: { meta?: Record<string, unknown> }) => {
  const value = Number(result.meta?.changes || 0);
  return Number.isFinite(value) ? value : 0;
};

export const cleanupExpiredData = async (env: AppEnvironment) => {
  const now = new Date().toISOString();
  const oneDayAgo = daysAgo(1);
  const thirtyDaysAgo = daysAgo(30);
  await env.DB.batch([
    env.DB.prepare(`
      DELETE FROM auth_sessions
      WHERE (revoked_at IS NOT NULL AND revoked_at < ?)
         OR (revoked_at IS NULL AND expires_at < ?)
    `).bind(thirtyDaysAgo, thirtyDaysAgo),
    env.DB.prepare(`
      DELETE FROM admin_mutations
      WHERE created_at < ?
    `).bind(thirtyDaysAgo),
    env.DB.prepare(`
      DELETE FROM audit_logs
      WHERE created_at < ?
    `).bind(daysAgo(180)),
    env.DB.prepare(`
      DELETE FROM owner_devices
      WHERE ((revoked_at IS NOT NULL AND revoked_at < ?)
         OR (revoked_at IS NULL AND last_seen_at < ?))
        AND NOT EXISTS (
          SELECT 1 FROM auth_sessions
          WHERE auth_sessions.device_id = owner_devices.id
        )
        AND NOT EXISTS (
          SELECT 1 FROM admin_mutations
          WHERE admin_mutations.device_id = owner_devices.id
        )
        AND NOT EXISTS (
          SELECT 1 FROM audit_logs
          WHERE audit_logs.device_id = owner_devices.id
        )
        AND NOT EXISTS (
          SELECT 1 FROM content_sections
          WHERE content_sections.updated_by_device = owner_devices.id
        )
        AND NOT EXISTS (
          SELECT 1 FROM assets
          WHERE assets.created_by_device = owner_devices.id
        )
    `).bind(thirtyDaysAgo, thirtyDaysAgo),
    env.DB.prepare(`
      DELETE FROM auth_rate_limits
      WHERE updated_at < ?
        AND (blocked_until IS NULL OR blocked_until < ?)
    `).bind(oneDayAgo, now),
  ]);

  const orphanIcons = await env.DB.prepare(`
    SELECT id, object_key
    FROM assets
    WHERE kind = 'site_icon'
      AND created_at < ?
      AND NOT EXISTS (
        SELECT 1
        FROM content_sections, json_each(content_sections.content_json) AS item
        WHERE content_sections.section_key IN ('siteLinks', 'privateLinks')
          AND json_extract(item.value, '$.iconMode') = 'asset'
          AND json_extract(item.value, '$.iconValue') = assets.id
      )
    LIMIT 50
  `).bind(oneDayAgo).all<OrphanIconRow>();

  for (const icon of orphanIcons.results || []) {
    const deleted = await env.DB.prepare(`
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
    `).bind(icon.id).run();
    if (changes(deleted) === 1) {
      await env.ASSET_BUCKET.delete(icon.object_key).catch((error) => {
        console.error("清理孤儿网站图标对象失败：", error);
      });
    }
  }
};
