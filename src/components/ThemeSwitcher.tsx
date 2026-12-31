import { useEffect, useRef, useState, type ComponentType } from "react";
import {
  AnimateIcon,
  ClockIcon,
  FireflyIcon,
  ImageIcon,
  LanternIcon,
  MeteorIcon,
  MonitorIcon,
  MoonIcon,
  PinIcon,
  SearchIcon,
  SnowflakeIcon,
  SparklesIcon,
  SunIcon,
  type AnimatedIconProps,
} from "@/components/icons";
import { useMainStore } from "@/stores/main";
import { useSiteContentStore } from "@/stores/siteContent";
import { useVisitorAppearanceStore } from "@/stores/visitorAppearance";
import type { BackgroundEffect, ThemePreference } from "@/typings/store";
import "@/components/ThemeSwitcher.scss";

interface ThemeOption { value: ThemePreference; label: string; icon: ComponentType<AnimatedIconProps> }
interface EffectOption { value: BackgroundEffect; label: string; icon: ComponentType<AnimatedIconProps> }

const themeOptions: ThemeOption[] = [
  { value: "system", label: "跟随系统", icon: MonitorIcon },
  { value: "time", label: "跟随时间", icon: ClockIcon },
  { value: "light", label: "浅色模式", icon: SunIcon },
  { value: "dark", label: "深色模式", icon: MoonIcon },
];

const effectOptions: EffectOption[] = [
  { value: "snow", label: "雪花", icon: SnowflakeIcon },
  { value: "firefly", label: "萤火虫", icon: FireflyIcon },
  { value: "lantern", label: "灯笼", icon: LanternIcon },
  { value: "meteor", label: "流星", icon: MeteorIcon },
];

export default function ThemeSwitcher() {
  const theme = useVisitorAppearanceStore((state) => state.theme);
  const effectsMode = useVisitorAppearanceStore((state) => state.effectsMode);
  const selectedEffects = useVisitorAppearanceStore((state) => state.selectedEffects);
  const update = useVisitorAppearanceStore((state) => state.update);
  const wallpaperSource = useSiteContentStore((state) => state.snapshot.sections.wallpaper.source);
  const triggerWallpaperSwitch = useMainStore((state) => state.triggerWallpaperSwitch);
  const patchMain = useMainStore((state) => state.patch);
  const [pinned, setPinned] = useState(false);
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLElement>(null);
  const current = themeOptions.find((option) => option.value === theme) ?? themeOptions[0]!;
  const CurrentIcon = current.icon;

  useEffect(() => {
    if (!open || pinned) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, pinned]);

  const toggleEffect = (effect: BackgroundEffect) => {
    const currentEffects = effectsMode === "manual" ? selectedEffects : [];
    const nextEffects = currentEffects.includes(effect)
      ? currentEffects.filter((item) => item !== effect)
      : [...currentEffects, effect];
    update({ effectsMode: nextEffects.length ? "manual" : "off", selectedEffects: nextEffects });
  };

  return (
    <nav ref={container} className={`theme-switcher${pinned ? " is-pinned" : ""}${open ? " is-open" : ""}`} aria-label="快捷工具、主题与背景特效">
      <div className="theme-row">
        <AnimateIcon asChild>
          <button
            type="button"
            className="theme-trigger"
            aria-expanded={pinned || open}
            aria-label={`展开主题与特效选项，当前主题为${current.label}`}
            title={`当前主题：${current.label}`}
            onClick={() => setOpen((value) => !value)}
          >
            <CurrentIcon size={19} />
          </button>
        </AnimateIcon>
        <div className="theme-options">
          <AnimateIcon asChild>
            <button
              type="button"
              className="switcher-option"
              aria-label="打开快捷命令与搜索面板"
              title="快捷搜索与命令 (Ctrl+K)"
              onClick={() => patchMain({ commandPaletteOpen: true })}
            >
              <SearchIcon size={18} />
            </button>
          </AnimateIcon>
          <AnimateIcon asChild>
            <button
              type="button"
              className={`switcher-option${pinned ? " is-active" : ""}`}
              aria-label={pinned ? "取消固定展开" : "固定展开"}
              title={pinned ? "取消固定展开" : "固定展开"}
              aria-pressed={pinned}
              onClick={(event) => { setPinned(!pinned); setOpen(!pinned); if (pinned) event.currentTarget.blur(); }}
            >
              <PinIcon size={17} pinned={pinned} />
            </button>
          </AnimateIcon>
          {themeOptions.filter(({ value }) => value !== theme).map((option) => {
            const OptionIcon = option.icon;
            return (
              <AnimateIcon key={option.value} asChild>
                <button
                  type="button"
                  className="switcher-option"
                  aria-label={option.label}
                  title={option.label}
                  onClick={() => update({ theme: option.value })}
                >
                  <OptionIcon size={18} />
                </button>
              </AnimateIcon>
            );
          })}
        </div>
      </div>
      <div className="effect-options-shell">
        <div className="effect-options" role="group" aria-label="背景特效与壁纸">
          {wallpaperSource !== "bing" && (
            <AnimateIcon asChild>
              <button
                type="button"
                className="switcher-option"
                aria-label="切换下一张壁纸"
                title="换一张壁纸"
                onClick={triggerWallpaperSwitch}
              >
                <ImageIcon size={18} />
              </button>
            </AnimateIcon>
          )}
          <AnimateIcon asChild>
            <button
              type="button"
              className={`switcher-option${effectsMode === "auto" ? " is-active" : ""}`}
              aria-label={effectsMode === "auto" ? "关闭自动特效" : "启用自动特效"}
              title="自动特效"
              aria-pressed={effectsMode === "auto"}
              onClick={() => update({ effectsMode: effectsMode === "auto" ? "off" : "auto", selectedEffects: [] })}
            >
              <SparklesIcon size={18} />
            </button>
          </AnimateIcon>
          {effectOptions.map((option) => {
            const OptionIcon = option.icon;
            const active = effectsMode === "manual" && selectedEffects.includes(option.value);
            return (
              <AnimateIcon key={option.value} asChild>
                <button
                  type="button"
                  className={`switcher-option${active ? " is-active" : ""}`}
                  aria-label={`${active ? "关闭" : "开启"}${option.label}特效`}
                  title={option.label}
                  aria-pressed={active}
                  onClick={() => toggleEffect(option.value)}
                >
                  <OptionIcon size={18} />
                </button>
              </AnimateIcon>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
