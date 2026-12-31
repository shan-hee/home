CREATE INDEX IF NOT EXISTS idx_owner_devices_revoked ON owner_devices(revoked_at);
CREATE INDEX IF NOT EXISTS idx_owner_devices_last_seen ON owner_devices(last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_revoked ON auth_sessions(revoked_at);
CREATE INDEX IF NOT EXISTS idx_auth_rate_limits_updated ON auth_rate_limits(updated_at);
CREATE INDEX IF NOT EXISTS idx_admin_mutations_device ON admin_mutations(device_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_device ON audit_logs(device_id);
CREATE INDEX IF NOT EXISTS idx_assets_created_by_device ON assets(created_by_device);
