import { FormEvent, useCallback, useEffect, useState } from "react";
import { motion } from "motion/react";
import { AnimateIcon, CheckIcon, PencilIcon, XIcon } from "@/components/icons";
import { TAB_INDICATOR_TRANSITION } from "@/components/motion/presets";
import { ApiClientError, requestJson } from "@/services/apiClient";
import { useAuthStore } from "@/stores/auth";
import "@/components/SecuritySettings.scss";

interface DeviceRecord { id: string; name: string; userAgent: string; createdAt: string; lastSeenAt: string; revokedAt: string | null; activeSessions: number; current: boolean }
interface AuditEntry { id: number; action: string; target: string; details: unknown; deviceId: string | null; createdAt: string }

const formatTime = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(date);
};

const formatBytes = (value: unknown) => {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
};

const actionNames: Record<string, string> = {
  "auth.login": "登录",
  "auth.logout": "退出登录",
  "auth.logout_all": "注销全部设备",
  "device.revoke": "撤销设备",
  "device.rename": "重命名设备",
  "content.update": "更新站点内容",
  "asset.create": "上传壁纸",
  "asset.delete": "删除资源",
  "site-icon.create": "保存网站图标",
  "backup.import": "导入整站备份",
};

const sectionNames: Record<string, string> = {
  profile: "站点资料",
  siteLinks: "公开导航",
  privateLinks: "私密导航",
  socialLinks: "社交链接",
  music: "音乐配置",
  wallpaper: "壁纸配置",
  preferences: "全局偏好",
  hitokoto: "一言配置",
  countdowns: "倒数日",
  ownerNotes: "便签待办",
};

const formatAuditSummary = (entry: AuditEntry): string => {
  const details = entry.details && typeof entry.details === "object" && !Array.isArray(entry.details)
    ? (entry.details as Record<string, unknown>)
    : null;

  if (entry.action === "content.update") {
    const label = sectionNames[entry.target] || entry.target;
    const rev = details && typeof details.revision === "number" ? ` · 版本 v${details.revision}` : "";
    return `${label}${rev}`;
  }
  if (entry.action === "device.rename" && details && typeof details.name === "string") {
    return `改为「${details.name}」`;
  }
  if (entry.action === "device.revoke") {
    return details?.current === true ? "撤销当前设备" : `设备 ${entry.target.slice(0, 8)}`;
  }
  if (entry.action === "asset.create" && details) {
    const variant = details.variant === "mobile" ? "移动端" : "桌面端";
    const size = formatBytes(details.sizeBytes);
    return size ? `${variant} · ${size}` : variant;
  }
  if (entry.action === "asset.delete" && details) {
    return details.kind === "site_icon" ? "网站图标" : "壁纸资源";
  }
  if (entry.action === "site-icon.create" && details) {
    const size = formatBytes(details.sizeBytes);
    return size ? `图标 · ${size}` : "保存图标";
  }
  if (entry.action === "backup.import" && details && Array.isArray(details.sections)) {
    const warningsCount = typeof details.warningsCount === "number" ? details.warningsCount : 0;
    return warningsCount > 0
      ? `导入 ${details.sections.length} 个分区（${warningsCount} 项降级）`
      : `导入 ${details.sections.length} 个分区`;
  }
  if (entry.action === "auth.login" && details && typeof details.deviceName === "string") {
    return details.deviceName;
  }
  return entry.target;
};

export default function SecuritySettings({ onLoggedOut }: { onLoggedOut: () => void }) {
  const expire = useAuthStore((state) => state.expireSession);
  const logoutAll = useAuthStore((state) => state.logoutAll);
  const updateDeviceName = useAuthStore((state) => state.updateDeviceName);
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [deviceTab, setDeviceTab] = useState<"available" | "revoked">("available");
  const [reloadToken, setReloadToken] = useState(0);
  const [loadedToken, setLoadedToken] = useState(-1);
  const [revoking, setRevoking] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [renamingBusy, setRenamingBusy] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");
  const [action, setAction] = useState<{ message: string; error: boolean }>({ message: "", error: false });

  const unauthorized = useCallback((reason: unknown) => {
    if (reason instanceof ApiClientError && reason.status === 401) {
      expire();
      onLoggedOut();
      return true;
    }
    return false;
  }, [expire, onLoggedOut]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      requestJson<{ devices: DeviceRecord[] }>("/api/admin/devices", { signal: controller.signal }),
      requestJson<{ entries: AuditEntry[] }>("/api/admin/audit", { signal: controller.signal }),
    ]).then(([deviceResult, auditResult]) => {
      if (controller.signal.aborted) return;
      setDevices(deviceResult.devices);
      setAudit(auditResult.entries);
      setError("");
      setLoadedToken(reloadToken);
    }).catch((reason) => {
      if (controller.signal.aborted) return;
      if (!unauthorized(reason)) {
        setError(reason instanceof ApiClientError ? reason.message : "设备信息暂时无法读取");
      }
      setLoadedToken(reloadToken);
    });
    return () => controller.abort();
  }, [reloadToken, unauthorized]);

  const loading = loadedToken !== reloadToken;

  const startRename = (device: DeviceRecord) => {
    setRenamingId(device.id);
    setRenameDraft(device.name);
    setAction({ message: "", error: false });
  };

  const submitRename = async (event: FormEvent, device: DeviceRecord) => {
    event.preventDefault();
    if (renamingBusy) return;
    const clean = renameDraft.trim();
    if (!clean) {
      setAction({ message: "设备名称不能为空", error: true });
      return;
    }
    if (clean === device.name) {
      setRenamingId(null);
      return;
    }
    setRenamingBusy(true);
    setAction({ message: "", error: false });
    try {
      const result = await requestJson<{ device: { id: string; name: string } }>(`/api/admin/devices/${encodeURIComponent(device.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ name: clean }),
      });
      setDevices((items) => items.map((item) => (item.id === device.id ? { ...item, name: result.device.name } : item)));
      if (device.current) updateDeviceName(result.device.name);
      setRenamingId(null);
      setAction({ message: "设备名称已更新", error: false });
    } catch (reason) {
      if (!unauthorized(reason)) {
        setAction({ message: reason instanceof ApiClientError ? reason.message : "重命名设备失败", error: true });
      }
    } finally {
      setRenamingBusy(false);
    }
  };

  const revoke = async (device: DeviceRecord) => {
    if (revoking) return;
    setRevoking(device.id);
    setAction({ message: "", error: false });
    try {
      const result = await requestJson<{ currentSessionRevoked: boolean }>(`/api/admin/devices/${encodeURIComponent(device.id)}`, { method: "DELETE" });
      if (result.currentSessionRevoked) {
        expire();
        onLoggedOut();
      } else {
        setDevices((items) => items.map((item) => (item.id === device.id ? { ...item, revokedAt: new Date().toISOString(), activeSessions: 0 } : item)));
        if (renamingId === device.id) setRenamingId(null);
      }
    } catch (reason) {
      if (!unauthorized(reason)) setAction({ message: reason instanceof ApiClientError ? reason.message : "撤销设备失败", error: true });
    } finally {
      setRevoking("");
    }
  };

  const logoutEverywhere = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setAction({ message: "", error: false });
    try {
      await logoutAll();
      onLoggedOut();
    } catch (reason) {
      if (!unauthorized(reason)) setAction({ message: reason instanceof ApiClientError ? reason.message : "注销全部设备失败", error: true });
    } finally {
      setLoggingOut(false);
    }
  };

  const availableDevices = devices.filter((device) => !device.revokedAt);
  const revokedDevices = devices.filter((device) => Boolean(device.revokedAt));
  const visibleDevices = deviceTab === "available" ? availableDevices : revokedDevices;

  return <div className="security-settings">
    <section className="security-section">
      <div className="section-heading"><div><strong>登录设备</strong><small>可为设备设置易辨识的备注名；撤销设备会立即注销该设备上的所有会话</small></div><button type="button" className="text-button" disabled={loading} onClick={() => setReloadToken((value) => value + 1)}>{loading ? "加载中…" : "刷新"}</button></div>
      <div className="device-tabs" role="tablist" aria-label="登录设备状态">
        <button type="button" role="tab" aria-selected={deviceTab === "available"} className={deviceTab === "available" ? "is-active" : ""} onClick={() => setDeviceTab("available")}>
          {deviceTab === "available" && <motion.span layoutId="device-status-tab" className="tab-slide-bg" transition={TAB_INDICATOR_TRANSITION} />}
          <span className="tab-label">可用设备 <em>{availableDevices.length}</em></span>
        </button>
        <button type="button" role="tab" aria-selected={deviceTab === "revoked"} className={deviceTab === "revoked" ? "is-active" : ""} onClick={() => setDeviceTab("revoked")}>
          {deviceTab === "revoked" && <motion.span layoutId="device-status-tab" className="tab-slide-bg" transition={TAB_INDICATOR_TRANSITION} />}
          <span className="tab-label">已撤销 <em>{revokedDevices.length}</em></span>
        </button>
      </div>
      {error
        ? <p className="inline-error">{error}</p>
        : !visibleDevices.length
          ? <div className="empty-state">{loading ? "正在读取设备…" : deviceTab === "available" ? "暂无可用设备" : "暂无已撤销设备"}</div>
          : visibleDevices.map((device) => (
            <article key={device.id} className="device-row">
              <div className="device-info">
                {renamingId === device.id ? (
                  <form className="device-rename-form" onSubmit={(event) => void submitRename(event, device)}>
                    <input
                      type="text"
                      value={renameDraft}
                      maxLength={80}
                      autoFocus
                      disabled={renamingBusy}
                      aria-label="设备备注名"
                      onChange={(event) => setRenameDraft(event.target.value)}
                    />
                    <AnimateIcon asChild><button type="submit" className="icon-btn" aria-label="保存设备名" disabled={renamingBusy}><CheckIcon size={15} /></button></AnimateIcon>
                    <AnimateIcon asChild><button type="button" className="icon-btn" aria-label="取消重命名" disabled={renamingBusy} onClick={() => setRenamingId(null)}><XIcon size={15} /></button></AnimateIcon>
                  </form>
                ) : (
                  <strong>{device.name} {device.current && <span>当前设备</span>}</strong>
                )}
                <small>{device.revokedAt ? `撤销于 ${formatTime(device.revokedAt)} · 最近使用 ${formatTime(device.lastSeenAt)}` : `最近使用 ${formatTime(device.lastSeenAt)} · ${device.activeSessions} 个活动会话`}</small>
              </div>
              {device.revokedAt ? (
                <span className="device-status">已撤销</span>
              ) : (
                <div className="device-actions">
                  {renamingId !== device.id && (
                    <AnimateIcon asChild>
                      <button type="button" className="text-button" title="重命名设备" aria-label={`重命名 ${device.name}`} onClick={() => startRename(device)}>
                        <PencilIcon size={14} />
                      </button>
                    </AnimateIcon>
                  )}
                  <button type="button" className="danger-button" disabled={revoking === device.id} onClick={() => void revoke(device)}>
                    {revoking === device.id ? "撤销中…" : "撤销"}
                  </button>
                </div>
              )}
            </article>
          ))}
    </section>
    <section className="security-section"><div className="section-heading"><div><strong>会话安全</strong><small>所有者密码只存在于 Cloudflare Secret，不会写入 D1</small></div></div><p className="security-note">如需修改密码，请更新部署环境中的 <code>OWNER_PASSWORD</code>，重新加载服务后注销全部设备，使旧会话立即失效。</p><button type="button" className="logout-all" disabled={loggingOut} onClick={() => void logoutEverywhere()}>{loggingOut ? "正在注销…" : "注销全部设备"}</button>{action.message && <p className={action.error ? "inline-error" : "action-message"}>{action.message}</p>}</section>
    <section className="security-section"><div className="section-heading"><div><strong>最近操作</strong><small>最多显示最近 100 条，完整记录保留 180 天</small></div></div>{audit.length ? <ol className="audit-list">{audit.map((entry) => <li key={entry.id}><div><strong>{actionNames[entry.action] || entry.action}</strong><span>{formatAuditSummary(entry)}</span></div><time>{formatTime(entry.createdAt)}</time></li>)}</ol> : <div className="empty-state">暂无审计记录</div>}</section>
  </div>;
}
