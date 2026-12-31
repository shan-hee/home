import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { requestJson } from "@/services/apiClient";
import { useMainStore } from "@/stores/main";
import { useSiteContentStore } from "@/stores/siteContent";
import { useVisitorAppearanceStore } from "@/stores/visitorAppearance";
import type { BackgroundEffect } from "@/typings/store";
import { toast } from "@/ui/toast";
import "@/components/Background.scss";

interface Props {
  onLoadComplete: () => void;
}

interface EffectController {
  init: () => void;
  close: () => void;
}

const effectLoaders: Record<BackgroundEffect, () => Promise<EffectController>> = {
  meteor: () => import("@/utils/season/meteor").then((mod) => ({ init: mod.initMeteor, close: mod.closeMeteor })),
  snow: () => import("@/utils/season/snow").then((mod) => ({ init: mod.initSnowfall, close: mod.closeSnowfall })),
  firefly: () => import("@/utils/season/firefly").then((mod) => ({ init: mod.initFirefly, close: mod.closeFirefly })),
  lantern: () => import("@/utils/season/lantern").then((mod) => ({ init: mod.initLantern, close: mod.closeLantern })),
};

const loadedEffects = new Map<BackgroundEffect, EffectController>();

const loadEffect = async (effect: BackgroundEffect) => {
  const existing = loadedEffects.get(effect);
  if (existing) return existing;
  const controller = await effectLoaders[effect]();
  loadedEffects.set(effect, controller);
  return controller;
};

const closeLoadedEffects = () => {
  loadedEffects.forEach((controller) => controller.close());
};

const preloadImage = (url: string, timeout = 12000) => new Promise<HTMLImageElement | null>((resolve) => {
  const image = new Image();
  image.decoding = "async";
  image.referrerPolicy = "no-referrer";
  let settled = false;
  const finish = (result: HTMLImageElement | null) => {
    if (settled) return;
    settled = true;
    window.clearTimeout(timeoutId);
    image.onload = null;
    image.onerror = null;
    resolve(result);
  };
  const timeoutId = window.setTimeout(() => finish(null), timeout);
  image.onload = async () => {
    try { await image.decode(); } catch { /* 图像本身仍可用。 */ }
    finish(image);
  };
  image.onerror = () => finish(null);
  image.src = url;
});

const lunarNewYearRanges: Record<number, [string, string]> = {
  2026: ["2026-02-10", "2026-03-03"], 2027: ["2027-01-30", "2027-02-20"],
  2028: ["2028-01-19", "2028-02-10"], 2029: ["2029-02-06", "2029-02-27"],
  2030: ["2030-01-27", "2030-02-17"],
};

const localIsoDate = (date: Date) => (
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
);

const automaticEffects = (date = new Date()): BackgroundEffect[] => {
  const result: BackgroundEffect[] = [];
  const month = date.getMonth() + 1;
  const hour = date.getHours();
  if (hour >= 19 || hour < 6) result.push("meteor");
  if ([12, 1, 2].includes(month)) result.push("snow");
  if ([6, 7, 8].includes(month) && (hour >= 19 || hour < 6)) result.push("firefly");
  const range = lunarNewYearRanges[date.getFullYear()];
  const today = localIsoDate(date);
  if (range && today >= range[0] && today <= range[1]) result.push("lantern");
  return result;
};

const assetUrl = (assetId: string) => `/api/assets/${encodeURIComponent(assetId)}`;

interface RemoteWallpaper {
  imageUrl: string;
}

export default function Background({ onLoadComplete }: Props) {
  const wallpaper = useSiteContentStore((state) => state.snapshot.sections.wallpaper);
  const wallpaperRevision = useSiteContentStore((state) => state.snapshot.sectionRevisions.wallpaper);
  const preferences = useSiteContentStore((state) => state.snapshot.sections.preferences);
  const rotationMinutes = preferences.wallpaperRotationMinutes;
  const overlayOpacity = preferences.wallpaperOverlayOpacity ?? 0.35;
  const wallpaperBlur = preferences.wallpaperBlur ?? 0;
  const switchNonce = useMainStore((state) => state.wallpaperSwitchNonce);
  const effectsMode = useVisitorAppearanceStore((state) => state.effectsMode);
  const selectedEffects = useVisitorAppearanceStore((state) => state.selectedEffects);
  const [mobile, setMobile] = useState(() => window.matchMedia("(max-width: 720px)").matches);
  const variant = mobile ? "mobile" : "desktop";
  const assetId = mobile ? wallpaper.mobileAssetId : wallpaper.desktopAssetId;
  const rotationKey = `${wallpaper.source}:${variant}:${assetId || "none"}:${rotationMinutes}`;
  const [rotation, setRotation] = useState({ key: "", tick: 0 });
  const rotationTick = (rotation.key === rotationKey ? rotation.tick : 0) + switchNonce;
  const [currentUrl, setCurrentUrl] = useState<string | null>(null);
  const [nextUrl, setNextUrl] = useState<string | null>(null);
  const [transitioning, setTransitioning] = useState(false);
  const [blurringIn, setBlurringIn] = useState(false);
  const [skipTransition, setSkipTransition] = useState(false);
  const [solidFallback, setSolidFallback] = useState(false);
  const currentRef = useRef<string | null>(null);
  const sequence = useRef(0);
  const initialComplete = useRef(false);
  const lastSwitchNonce = useRef(switchNonce);
  const timers = useRef<number[]>([]);
  const frames = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
    frames.current.forEach((frame) => cancelAnimationFrame(frame));
    frames.current = [];
  }, []);

  const finishInitial = useCallback(() => {
    useMainStore.getState().patch({ imgLoadStatus: true });
    if (initialComplete.current) return;
    initialComplete.current = true;
    onLoadComplete();
  }, [onLoadComplete]);

  const activateSolidFallback = useCallback((requestId: number) => {
    if (requestId !== sequence.current) return;
    clearTimers();
    currentRef.current = null;
    setCurrentUrl(null); setNextUrl(null); setTransitioning(false); setBlurringIn(false);
    setSolidFallback(true);
    finishInitial();
  }, [clearTimers, finishInitial]);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 720px)");
    const change = () => setMobile(query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);

  useEffect(() => {
    const manualSwitch = switchNonce !== lastSwitchNonce.current;
    lastSwitchNonce.current = switchNonce;
    if (manualSwitch && wallpaper.source === "bing") {
      toast.info("Bing 每日壁纸按天自动更新");
      return;
    }
    if (manualSwitch && wallpaper.source === "custom" && !assetId) {
      toast.info("当前未配置自定义壁纸");
      return;
    }

    const requestId = ++sequence.current;
    clearTimers();
    const fail = () => {
      if (manualSwitch) toast.error("壁纸切换失败，请稍后再试");
      if (currentRef.current && (wallpaper.source !== "custom" || rotationTick > 0)) {
        finishInitial();
        return;
      }
      activateSolidFallback(requestId);
    };
    const resolveUrl = async () => {
      if (wallpaper.source === "custom" && (!assetId || rotationTick === 0)) {
        return assetId ? assetUrl(assetId) : null;
      }
      const params = new URLSearchParams({ source: wallpaper.source, variant });
      if (wallpaper.source === "custom") {
        params.set("current", assetId!);
        params.set("cursor", String(rotationTick));
      } else if (wallpaper.source === "wallhaven" && rotationTick > 0) {
        params.set("step", String(rotationTick % 20));
      }
      const result = await requestJson<RemoteWallpaper>(`/api/wallpaper?${params}`);
      return result.imageUrl;
    };
    void resolveUrl().then(async (candidate) => {
      if (requestId !== sequence.current) return;
      if (!candidate) return fail();
      if (manualSwitch && candidate === currentRef.current) {
        toast.info("当前没有更多可切换的壁纸");
        return;
      }
      const image = await preloadImage(candidate);
      if (requestId !== sequence.current) return;
      if (!image) return fail();
      setSolidFallback(false);
      if (currentRef.current === candidate) {
        setCurrentUrl(candidate); setNextUrl(null); setTransitioning(false); setBlurringIn(false); finishInitial();
        return;
      }
      if (!currentRef.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        currentRef.current = candidate; setCurrentUrl(candidate); setNextUrl(null);
        setTransitioning(false); setBlurringIn(false); finishInitial();
        return;
      }
      setNextUrl(candidate); setTransitioning(true); setBlurringIn(false);
      timers.current.push(window.setTimeout(() => {
        if (requestId === sequence.current) setBlurringIn(true);
      }, 30));
      timers.current.push(window.setTimeout(() => {
        if (requestId !== sequence.current) return;
        setSkipTransition(true);
        currentRef.current = candidate; setCurrentUrl(candidate); setNextUrl(null);
        setTransitioning(false); setBlurringIn(false);
        const frame1 = requestAnimationFrame(() => {
          const frame2 = requestAnimationFrame(() => {
            if (requestId === sequence.current) setSkipTransition(false);
          });
          frames.current.push(frame2);
        });
        frames.current.push(frame1);
      }, 850));
    }).catch(fail);
  }, [activateSolidFallback, assetId, clearTimers, finishInitial, rotationMinutes, rotationTick, switchNonce, variant, wallpaper.source, wallpaperRevision]);

  useEffect(() => {
    if (rotationMinutes <= 0 || (wallpaper.source === "custom" && !assetId)) return;
    const duration = rotationMinutes * 60 * 1000;
    let lastRotationAt = Date.now();
    const rotate = () => {
      if (document.hidden) return;
      lastRotationAt = Date.now();
      setRotation((current) => ({
        key: rotationKey,
        tick: current.key === rotationKey ? current.tick + 1 : 1,
      }));
    };
    const rotateIfDue = () => {
      if (!document.hidden && Date.now() - lastRotationAt >= duration) rotate();
    };
    const interval = window.setInterval(rotate, duration);
    window.addEventListener("online", rotateIfDue);
    document.addEventListener("visibilitychange", rotateIfDue);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("online", rotateIfDue);
      document.removeEventListener("visibilitychange", rotateIfDue);
    };
  }, [assetId, rotationKey, rotationMinutes, wallpaper.source]);

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let effectGeneration = 0;

    const apply = () => {
      const generation = ++effectGeneration;
      if (document.hidden || reducedMotion.matches || effectsMode === "off") {
        closeLoadedEffects();
        return;
      }
      const desired = new Set<BackgroundEffect>(effectsMode === "manual" ? selectedEffects : automaticEffects());
      (["meteor", "snow", "firefly", "lantern"] as const).forEach((effect) => {
        if (!desired.has(effect)) {
          loadedEffects.get(effect)?.close();
        }
      });
      desired.forEach((effect) => {
        void loadEffect(effect).then((controller) => {
          if (generation !== effectGeneration || document.hidden || reducedMotion.matches) return;
          controller.init();
        });
      });
    };

    apply();
    const refresh = window.setInterval(apply, 30 * 60 * 1000);
    document.addEventListener("visibilitychange", apply);
    reducedMotion.addEventListener("change", apply);
    return () => {
      effectGeneration += 1;
      window.clearInterval(refresh);
      document.removeEventListener("visibilitychange", apply);
      reducedMotion.removeEventListener("change", apply);
      closeLoadedEffects();
    };
  }, [effectsMode, selectedEffects]);

  useEffect(() => () => { sequence.current += 1; clearTimers(); closeLoadedEffects(); }, [clearTimers]);

  const coverStyle = {
    "--wallpaper-overlay-opacity": String(overlayOpacity),
    "--wallpaper-blur": `${wallpaperBlur}px`,
    "--wallpaper-scale": wallpaperBlur > 0 ? "1.03" : "1",
  } as CSSProperties;

  return <div className={`cover${solidFallback ? " solid-fallback" : ""}`} style={coverStyle}>
    {currentUrl && !solidFallback && <img src={currentUrl} referrerPolicy="no-referrer" className={`bg current${transitioning ? " blur-out" : ""}${skipTransition ? " no-transition" : ""}`} alt="" aria-hidden="true" onError={() => activateSolidFallback(++sequence.current)} />}
    {nextUrl && transitioning && <img src={nextUrl} referrerPolicy="no-referrer" className={`bg next${blurringIn ? " blur-in" : ""}`} alt="" aria-hidden="true" />}
    <div className="gray" />
  </div>;
}
