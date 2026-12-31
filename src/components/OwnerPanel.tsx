import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  AnimateIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  IdCardIcon,
  ImageIcon,
  InfoIcon,
  LaptopIcon,
  LogOutIcon,
  MusicNoteIcon,
  QuoteIcon,
  RefreshIcon,
  SettingsIcon,
  XIcon,
} from "@/components/icons";
import { POPOVER_TRANSITION, TAB_INDICATOR_TRANSITION } from "@/components/motion/presets";
import { ApiClientError } from "@/services/apiClient";
import { useAuthStore } from "@/stores/auth";
import { getAdminOfflineLabel, useAdminOfflineStore } from "@/stores/adminOffline";
import ContentSettings, { type ContentSettingsView } from "@/components/ContentSettings";
import SecuritySettings from "@/components/SecuritySettings";
import "@/components/OwnerPanel.scss";

type Tab = ContentSettingsView | "security";
const tabs = [
  { key: "general", label: "常规设置", icon: SettingsIcon },
  { key: "wallpaper", label: "壁纸管理", icon: ImageIcon },
  { key: "profile", label: "站点资料", icon: IdCardIcon },
  { key: "music", label: "音乐设置", icon: MusicNoteIcon },
  { key: "hitokoto", label: "一言设置", icon: QuoteIcon },
  { key: "security", label: "设备安全", icon: LaptopIcon },
  { key: "about", label: "关于", icon: InfoIcon },
] as const;

export default function OwnerPanel({ onClose }: { onClose: () => void }) {
  const status = useAuthStore((state) => state.status);
  const device = useAuthStore((state) => state.device);
  const loginAction = useAuthStore((state) => state.login);
  const logoutAction = useAuthStore((state) => state.logout);
  const flushing = useAdminOfflineStore((state) => state.flushing);
  const pendingCount = useAdminOfflineStore((state) => state.pendingCount);
  const conflictCount = useAdminOfflineStore((state) => state.conflictCount);
  const authenticated = status === "authenticated" || status === "offline-owner";
  const offlineOwner = status === "offline-owner";
  const [tab, setTab] = useState<Tab>("general");
  const [contentTab, setContentTab] = useState<ContentSettingsView>("general");
  const [dirtyViews, setDirtyViews] = useState<ContentSettingsView[]>([]);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const focusTimer = useRef<number | null>(null);

  const handleDirtyViewsChange = useCallback((next: ContentSettingsView[]) => {
    setDirtyViews((current) => {
      if (current.length === next.length && current.every((item, index) => item === next[index])) {
        return current;
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!authenticated && status !== "checking") {
      focusTimer.current = window.setTimeout(() => {
        focusTimer.current = null;
        input.current?.focus();
      });
    }
    return () => {
      if (focusTimer.current !== null) {
        window.clearTimeout(focusTimer.current);
        focusTimer.current = null;
      }
    };
  }, [authenticated, status]);

  const login = async (event: FormEvent) => {
    event.preventDefault(); if (!password || submitting) return; setSubmitting(true); setError("");
    try { await loginAction(password); setPassword(""); }
    catch (reason) {
      setPassword("");
      setError(reason instanceof ApiClientError ? reason.message : "登录服务暂时不可用");
      if (focusTimer.current !== null) window.clearTimeout(focusTimer.current);
      focusTimer.current = window.setTimeout(() => {
        focusTimer.current = null;
        input.current?.focus();
      });
    }
    finally { setSubmitting(false); }
  };

  const logout = async () => {
    if (loggingOut) return; setLoggingOut(true);
    try { await logoutAction(); setTab("general"); setContentTab("general"); setDirtyViews([]); }
    catch (reason) { setError(reason instanceof ApiClientError ? reason.message : "退出失败，请稍后再试"); }
    finally { setLoggingOut(false); }
  };

  if (!authenticated) {
    return (
      <motion.section
        className="owner-panel cards is-login"
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={POPOVER_TRANSITION}
      >
        <header className="panel-header">
          <AnimateIcon asChild>
            <button type="button" className="icon-button" aria-label="返回主页内容" onClick={onClose}>
              <ArrowLeftIcon size={19} />
            </button>
          </AnimateIcon>
          <span>管理员登录</span>
          <span className="header-spacer" aria-hidden="true" />
        </header>
        {status === "checking" ? <div className="panel-state" aria-live="polite">正在确认登录状态…</div> : <form className="login-form" onSubmit={(event) => void login(event)}>
          <div className={`password-control${error ? " invalid" : ""}`}>
            <input id="owner-password" ref={input} value={password} type="password" autoComplete="off" placeholder="请输入密码" aria-label="管理员密码" disabled={submitting} aria-invalid={Boolean(error)} aria-describedby={error ? "owner-login-error" : undefined} onChange={(event) => { setPassword(event.target.value); if (event.target.value) setError(""); }} />
            <AnimateIcon asChild>
              <button type="submit" aria-label="登录" disabled={submitting || !password}><ArrowRightIcon size={19} /></button>
            </AnimateIcon>
          </div>
          <p id="owner-login-error" className="login-error" role="alert" aria-live="polite">{error}</p>
        </form>}
      </motion.section>
    );
  }

  const activeTab = tabs.find((item) => item.key === tab)!;
  return (
    <motion.section
      className="owner-panel cards"
      initial={{ opacity: 0, scale: 0.97, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98, y: 6 }}
      transition={POPOVER_TRANSITION}
    >
      <div className="owner-shell">
        <aside className="settings-sidebar">
          <div className="sidebar-heading">
            <strong>设置</strong>
            <div className="session-summary" aria-live="polite">
              <RefreshIcon size={16} spin={flushing} />
              <span><strong>{offlineOwner ? "离线编辑模式" : getAdminOfflineLabel({ flushing, pendingCount, conflictCount })}</strong><small>{device?.name || "当前设备"}</small></span>
            </div>
          </div>
          <nav className="settings-tabs" aria-label="设置分类">
            {tabs.map((item) => {
              const Icon = item.icon;
              const isActive = tab === item.key;
              const hasDraft = item.key !== "security" && dirtyViews.includes(item.key);
              return (
                <AnimateIcon key={item.key} asChild>
                  <button
                    type="button"
                    disabled={offlineOwner && item.key === "security"}
                    className={isActive ? "active" : ""}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => { setTab(item.key); if (item.key !== "security") setContentTab(item.key); }}
                  >
                    {isActive && (
                      <motion.span layoutId="owner-active-tab" className="tab-active-bg" transition={TAB_INDICATOR_TRANSITION} />
                    )}
                    <span className="tab-content">
                      <Icon size={18} />
                      <span>{item.label}</span>
                      {hasDraft && <i className="dirty-dot" title="有未保存草稿" aria-label="有未保存草稿" />}
                    </span>
                  </button>
                </AnimateIcon>
              );
            })}
          </nav>
          <AnimateIcon asChild>
            <button type="button" className="sidebar-logout" aria-label="退出登录" title="退出登录" disabled={loggingOut || offlineOwner} onClick={() => void logout()}>
              <LogOutIcon size={18} />
              <span>{offlineOwner ? "离线状态" : loggingOut ? "退出中…" : "退出登录"}</span>
            </button>
          </AnimateIcon>
        </aside>
        <div className="settings-main">
          <header className="settings-main-header">
            <h2>{activeTab.label}</h2>
            <AnimateIcon asChild>
              <button type="button" className="icon-button" aria-label="关闭设置" title="关闭设置" onClick={onClose}>
                <XIcon size={20} />
              </button>
            </AnimateIcon>
          </header>
          <div className="settings-content">
            <div hidden={tab === "security"}><ContentSettings view={contentTab} onDirtyViewsChange={handleDirtyViewsChange} /></div>
            {tab === "security" && <SecuritySettings onLoggedOut={() => { setTab("general"); setContentTab("general"); setDirtyViews([]); }} />}
          </div>
        </div>
      </div>
    </motion.section>
  );
}
