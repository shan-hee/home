import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig } from "motion/react";
import Background from "@/components/Background";
import Footer from "@/components/Footer";
import { AnimateIcon, MenuIcon, XIcon } from "@/components/icons";
import ThemeSwitcher from "@/components/ThemeSwitcher";
import { useTheme } from "@/composables/useTheme";
import { useAuthStore } from "@/stores/auth";
import { useMainStore } from "@/stores/main";
import { useShareTargetStore } from "@/stores/shareTarget";
import { toast } from "@/ui/toast";
import cursorInit from "@/utils/cursor";
import { checkDays, helloInit } from "@/utils/getTime";
import MainLeft from "@/views/Main/Left";
import MainRight from "@/views/Main/Right";
import "@/App.scss";

const OwnerPanel = lazy(() => import("@/components/OwnerPanel"));
const Box = lazy(() => import("@/views/Box"));
const CommandPalette = lazy(() => import("@/components/CommandPalette"));

export default function App() {
  const boxOpen = useMainStore((state) => state.boxOpenState);
  const mobileOpen = useMainStore((state) => state.mobileOpenState);
  const innerWidth = useMainStore((state) => state.innerWidth);
  const commandPaletteOpen = useMainStore((state) => state.commandPaletteOpen);
  const authStatus = useAuthStore((state) => state.status);
  const sharePending = useShareTargetStore((state) => state.pending);
  const patch = useMainStore((state) => state.patch);
  const setInnerWidth = useMainStore((state) => state.setInnerWidth);
  const [ownerPanel, setOwnerPanel] = useState(false);
  const [shareLoginDismissed, setShareLoginDismissed] = useState(false);
  const promptedShareUrlRef = useRef<string | null>(null);
  const helloTimerRef = useRef<number | null>(null);

  const shareRequiresLogin = Boolean(sharePending) && authStatus === "anonymous" && !shareLoginDismissed;
  const effectiveOwnerPanel = ownerPanel || shareRequiresLogin;
  const settingsExpanded = ownerPanel && (authStatus === "authenticated" || authStatus === "offline-owner");

  useTheme();

  const openOwner = useCallback(() => {
    patch({ boxOpenState: false, commandPaletteOpen: false });
    setOwnerPanel(true);
    if ((useMainStore.getState().innerWidth ?? window.innerWidth) < 721) patch({ mobileOpenState: true });
  }, [patch]);

  const closeOwner = useCallback(() => {
    setOwnerPanel(false);
    if (shareRequiresLogin) {
      setShareLoginDismissed(true);
      useShareTargetStore.getState().clear();
    }
    if ((useMainStore.getState().innerWidth ?? window.innerWidth) < 721) patch({ mobileOpenState: false });
  }, [patch, shareRequiresLogin]);

  const loadComplete = useCallback(() => {
    const delay = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 620;
    if (helloTimerRef.current !== null) window.clearTimeout(helloTimerRef.current);
    helloTimerRef.current = window.setTimeout(() => {
      helloTimerRef.current = null;
      helloInit();
      checkDays();
    }, delay);
  }, []);

  useEffect(() => {
    if (!shareRequiresLogin || !sharePending) return;
    if (promptedShareUrlRef.current === sharePending.link) return;
    promptedShareUrlRef.current = sharePending.link;
    toast.info("已收到分享的网址，登录管理员后将自动打开收藏弹窗");
  }, [sharePending, shareRequiresLogin]);

  useEffect(() => {
    const disposeCursor = cursorInit();
    const resize = () => setInnerWidth(window.innerWidth);
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        const nextOpen = !useMainStore.getState().commandPaletteOpen;
        useMainStore.getState().patch({ commandPaletteOpen: nextOpen });
      }
    };
    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      disposeCursor?.();
      if (helloTimerRef.current !== null) window.clearTimeout(helloTimerRef.current);
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [setInnerWidth]);

  useEffect(() => { if (innerWidth !== null && innerWidth < 721) patch({ boxOpenState: false }); }, [innerWidth, patch]);

  return (
    <MotionConfig reducedMotion="user">
      <Background onLoadComplete={loadComplete} />
      <main id="main" className={settingsExpanded ? "settings-open" : undefined}>
        <div className="page-container">
          <section className={`all${settingsExpanded ? " is-settings-hidden" : ""}`} aria-hidden={settingsExpanded || undefined} inert={settingsExpanded}>
            <MainLeft onOpenOwnerPanel={openOwner} />
            <MainRight boxOpen={boxOpen} ownerPanelOpen={effectiveOwnerPanel && !settingsExpanded} onCloseOwnerPanel={closeOwner} />
            <AnimatePresence>
              {boxOpen && <Suspense key="box-drawer" fallback={null}><Box /></Suspense>}
            </AnimatePresence>
          </section>
          <AnimatePresence>
            {settingsExpanded && (
              <section key="owner-settings" className="owner-settings-view">
                <Suspense fallback={null}><OwnerPanel onClose={closeOwner} /></Suspense>
              </section>
            )}
          </AnimatePresence>
        </div>
        <div className="page-chrome" aria-hidden={settingsExpanded || undefined} inert={settingsExpanded}>
          <ThemeSwitcher />
          <AnimateIcon asChild>
            <button type="button" className="menu" aria-label={mobileOpen ? "关闭移动菜单" : "打开移动菜单"} onClick={() => patch({ mobileOpenState: !mobileOpen })}>
              {mobileOpen ? <XIcon size={20} /> : <MenuIcon size={20} />}
            </button>
          </AnimateIcon>
          <Footer className="f-ter" hidden={settingsExpanded} />
        </div>
      </main>
      <AnimatePresence>
        {commandPaletteOpen && (
          <Suspense key="command-palette" fallback={null}>
            <CommandPalette
              onClose={() => patch({ commandPaletteOpen: false })}
              onOpenOwnerPanel={openOwner}
            />
          </Suspense>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
