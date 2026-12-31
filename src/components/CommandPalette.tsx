import {
  Effects,
  GoEnd,
  GoStart,
  HourglassFull,
  Link,
  Lock,
  Moon,
  Music,
  Pause,
  Picture,
  PlayOne,
  Search,
  SettingTwo,
  Sun,
  System,
  Time,
} from "@icon-park/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import SiteLinkIcon from "@/components/SiteLinkIcon";
import { useAuthStore } from "@/stores/auth";
import { useMainStore } from "@/stores/main";
import { usePrivateContentStore } from "@/stores/privateContent";
import { useSiteContentStore } from "@/stores/siteContent";
import { useVisitorAppearanceStore } from "@/stores/visitorAppearance";
import type { SearchEngineId } from "@/typings/siteContent";
import "@/components/CommandPalette.scss";

interface SearchEngineDef {
  id: SearchEngineId | "bilibili";
  prefix: string;
  label: string;
  buildUrl: (query: string) => string;
}

const SEARCH_ENGINES: SearchEngineDef[] = [
  { id: "google", prefix: "g", label: "Google", buildUrl: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}` },
  { id: "github", prefix: "gh", label: "GitHub", buildUrl: (q) => `https://github.com/search?q=${encodeURIComponent(q)}` },
  { id: "bilibili", prefix: "b", label: "Bilibili", buildUrl: (q) => `https://search.bilibili.com/all?keyword=${encodeURIComponent(q)}` },
  { id: "baidu", prefix: "bd", label: "百度", buildUrl: (q) => `https://www.baidu.com/s?wd=${encodeURIComponent(q)}` },
  { id: "duckduckgo", prefix: "ddg", label: "DuckDuckGo", buildUrl: (q) => `https://duckduckgo.com/?q=${encodeURIComponent(q)}` },
  { id: "bing", prefix: "bi", label: "Bing", buildUrl: (q) => `https://www.bing.com/search?q=${encodeURIComponent(q)}` },
];

interface PaletteItem {
  id: string;
  group: string;
  title: string;
  subtitle?: string;
  badge?: string;
  isPrivate?: boolean;
  icon: ReactNode;
  score: number;
  run: () => void;
}

const matchQuery = (rawQuery: string, fields: Array<string | undefined>): number => {
  const query = rawQuery.trim().toLocaleLowerCase();
  if (!query) return 1;
  const tokens = query.split(/\s+/).filter(Boolean);
  const haystacks = fields.filter((value): value is string => Boolean(value)).map((value) => value.toLocaleLowerCase());
  if (haystacks.length === 0) return 0;

  let totalScore = 0;
  for (const token of tokens) {
    let bestTokenScore = 0;
    for (let i = 0; i < haystacks.length; i += 1) {
      const text = haystacks[i];
      const idx = text.indexOf(token);
      if (idx === -1) continue;
      const weight = i === 0 ? 4 : 2;
      const posBonus = idx === 0 ? 3 : 1;
      bestTokenScore = Math.max(bestTokenScore, weight * posBonus);
    }
    if (bestTokenScore === 0) return 0;
    totalScore += bestTokenScore;
  }
  return totalScore;
};

const openExternalUrl = (url: string) => {
  window.open(url, "_blank", "noopener,noreferrer");
};

interface CommandPaletteProps {
  onClose: () => void;
  onOpenOwnerPanel: () => void;
}

export default function CommandPalette({ onClose, onOpenOwnerPanel }: CommandPaletteProps) {
  const publicLinks = useSiteContentStore((state) => state.snapshot.sections.siteLinks);
  const wallpaperSource = useSiteContentStore((state) => state.snapshot.sections.wallpaper.source);
  const defaultSearchEngine = useSiteContentStore((state) => state.snapshot.sections.preferences.defaultSearchEngine ?? "google");
  const authenticated = useAuthStore((state) => state.status === "authenticated" || state.status === "offline-owner");
  const privateLinks = usePrivateContentStore((state) => state.sections.privateLinks);
  const musicTracks = useMainStore((state) => state.musicCatalogTracks);
  const playerStatus = useMainStore((state) => state.playerStatus);
  const boxOpen = useMainStore((state) => state.boxOpenState);
  const patchMain = useMainStore((state) => state.patch);
  const triggerWallpaperSwitch = useMainStore((state) => state.triggerWallpaperSwitch);
  const triggerMusicControl = useMainStore((state) => state.triggerMusicControl);
  const triggerMusicPlayTrack = useMainStore((state) => state.triggerMusicPlayTrack);
  const theme = useVisitorAppearanceStore((state) => state.theme);
  const effectsMode = useVisitorAppearanceStore((state) => state.effectsMode);
  const updateAppearance = useVisitorAppearanceStore((state) => state.update);

  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState({ query: "", index: 0 });
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const parsedSearch = useMemo(() => {
    const trimmed = query.trim();
    const prefixMatch = trimmed.match(/^(gh|ddg|bd|bi|g|b)\s+(.+)$/i);
    if (prefixMatch) {
      const prefix = prefixMatch[1].toLowerCase();
      const term = prefixMatch[2].trim();
      const engine = SEARCH_ENGINES.find((item) => item.prefix === prefix) ?? SEARCH_ENGINES[0];
      return { explicit: true, engine, term };
    }
    const fallbackEngine = SEARCH_ENGINES.find((item) => item.id === defaultSearchEngine) ?? SEARCH_ENGINES[0];
    return { explicit: false, engine: fallbackEngine, term: trimmed };
  }, [defaultSearchEngine, query]);

  const items = useMemo<PaletteItem[]>(() => {
    const trimmed = query.trim();
    const list: PaletteItem[] = [];

    if (parsedSearch.explicit && parsedSearch.term) {
      list.push({
        id: `web-search-explicit`,
        group: "外站搜索",
        title: `用 ${parsedSearch.engine.label} 搜索「${parsedSearch.term}」`,
        subtitle: parsedSearch.engine.buildUrl(parsedSearch.term),
        badge: `${parsedSearch.engine.prefix}`,
        icon: <Search theme="outline" size={18} />,
        score: 1000,
        run: () => {
          openExternalUrl(parsedSearch.engine.buildUrl(parsedSearch.term));
          onClose();
        },
      });
    }

    if (!parsedSearch.explicit) {
      const siteMatches: PaletteItem[] = [];
      publicLinks.forEach((item, index) => {
        const score = matchQuery(trimmed, [item.name, item.category, item.link]);
        if (score <= 0) return;
        siteMatches.push({
          id: `site-public-${index}-${item.link}`,
          group: "公开导航",
          title: item.name,
          subtitle: item.link.replace(/^https?:\/\//i, ""),
          badge: item.category,
          icon: <span className="palette-site-icon" style={{ color: item.iconColor }}><SiteLinkIcon link={item} /></span>,
          score: score + 20,
          run: () => {
            openExternalUrl(item.link);
            onClose();
          },
        });
      });

      if (authenticated) {
        privateLinks.forEach((item, index) => {
          const score = matchQuery(trimmed, [item.name, item.category, item.link, "私密 private"]);
          if (score <= 0) return;
          siteMatches.push({
            id: `site-private-${index}-${item.link}`,
            group: "私密导航",
            title: item.name,
            subtitle: item.link.replace(/^https?:\/\//i, ""),
            badge: item.category || "私密",
            isPrivate: true,
            icon: <span className="palette-site-icon" style={{ color: item.iconColor }}><SiteLinkIcon link={item} /></span>,
            score: score + 22,
            run: () => {
              openExternalUrl(item.link);
              onClose();
            },
          });
        });
      }
      siteMatches.sort((a, b) => b.score - a.score);
      list.push(...siteMatches.slice(0, trimmed ? 12 : 8));

      if (musicTracks.length > 0) {
        const trackMatches: PaletteItem[] = [];
        for (const track of musicTracks) {
          const score = matchQuery(trimmed, [track.name, track.artist, "音乐 歌曲 music"]);
          if (score <= 0) continue;
          trackMatches.push({
            id: `music-track-${track.index}-${track.name}`,
            group: "歌单曲目",
            title: track.name,
            subtitle: track.artist,
            icon: <Music theme="outline" size={17} />,
            score: score + 10,
            run: () => {
              triggerMusicPlayTrack(track.index);
              onClose();
            },
          });
        }
        trackMatches.sort((a, b) => b.score - a.score);
        list.push(...trackMatches.slice(0, trimmed ? 8 : 3));
      }

      const actions: Array<Omit<PaletteItem, "score"> & { keywords: string }> = [
        {
          id: "act-box",
          group: "快捷操作",
          title: boxOpen ? "关闭拓展盒子" : "打开拓展盒子（时光胶囊 / 倒数日 / 便签）",
          keywords: "盒子 box 时光胶囊 倒数日 便签 待办 todo countdown",
          icon: <HourglassFull theme="outline" size={17} />,
          run: () => {
            patchMain({ boxOpenState: !boxOpen });
            onClose();
          },
        },
        ...(wallpaperSource !== "bing" ? [{
          id: "act-wallpaper",
          group: "快捷操作",
          title: "换一张背景壁纸",
          keywords: "壁纸 换壁纸 wallpaper background switch",
          icon: <Picture theme="outline" size={17} />,
          run: () => {
            triggerWallpaperSwitch();
            onClose();
          },
        }] : []),
        ...(musicTracks.length > 0 ? [
          {
            id: "act-music-toggle",
            group: "快捷操作",
            title: playerStatus === "playing" ? "暂停音乐播放" : "播放音乐",
            keywords: "音乐 播放 暂停 music play pause",
            icon: playerStatus === "playing" ? <Pause theme="outline" size={17} /> : <PlayOne theme="outline" size={17} />,
            run: () => {
              triggerMusicControl("toggle");
              onClose();
            },
          },
          {
            id: "act-music-next",
            group: "快捷操作",
            title: "下一首歌曲",
            keywords: "下一首 切歌 next track music",
            icon: <GoEnd theme="outline" size={17} />,
            run: () => {
              triggerMusicControl("next");
              onClose();
            },
          },
          {
            id: "act-music-prev",
            group: "快捷操作",
            title: "上一首歌曲",
            keywords: "上一首 prev track music",
            icon: <GoStart theme="outline" size={17} />,
            run: () => {
              triggerMusicControl("prev");
              onClose();
            },
          },
        ] : []),
        {
          id: "act-theme-dark",
          group: "快捷操作",
          title: "切换深色主题",
          badge: theme === "dark" ? "当前" : undefined,
          keywords: "主题 深色 夜间 dark theme",
          icon: <Moon theme="outline" size={17} />,
          run: () => {
            updateAppearance({ theme: "dark" });
            onClose();
          },
        },
        {
          id: "act-theme-light",
          group: "快捷操作",
          title: "切换浅色主题",
          badge: theme === "light" ? "当前" : undefined,
          keywords: "主题 浅色 日间 light theme",
          icon: <Sun theme="outline" size={17} />,
          run: () => {
            updateAppearance({ theme: "light" });
            onClose();
          },
        },
        {
          id: "act-theme-system",
          group: "快捷操作",
          title: "主题跟随系统",
          badge: theme === "system" ? "当前" : undefined,
          keywords: "主题 系统 system theme",
          icon: <System theme="outline" size={17} />,
          run: () => {
            updateAppearance({ theme: "system" });
            onClose();
          },
        },
        {
          id: "act-theme-time",
          group: "快捷操作",
          title: "主题跟随时间",
          badge: theme === "time" ? "当前" : undefined,
          keywords: "主题 时间 time theme",
          icon: <Time theme="outline" size={17} />,
          run: () => {
            updateAppearance({ theme: "time" });
            onClose();
          },
        },
        {
          id: "act-effects",
          group: "快捷操作",
          title: effectsMode === "auto" ? "关闭自动背景特效" : "开启自动季节特效",
          keywords: "特效 雪花 萤火虫 灯笼 流星 effects",
          icon: <Effects theme="outline" size={17} />,
          run: () => {
            updateAppearance({ effectsMode: effectsMode === "auto" ? "off" : "auto", selectedEffects: [] });
            onClose();
          },
        },
        {
          id: "act-owner",
          group: "快捷操作",
          title: authenticated ? "打开管理员设置" : "管理员登录",
          keywords: "设置 后台 管理员 登录 admin settings owner",
          icon: <SettingTwo theme="outline" size={17} />,
          run: () => {
            onClose();
            onOpenOwnerPanel();
          },
        },
      ];

      actions.forEach((action) => {
        const score = matchQuery(trimmed, [action.title, action.keywords]);
        if (score <= 0) return;
        list.push({
          id: action.id,
          group: action.group,
          title: action.title,
          badge: action.badge,
          icon: action.icon,
          score,
          run: action.run,
        });
      });

      if (trimmed) {
        const webSearchItem: PaletteItem = {
          id: "web-search-default",
          group: "外站搜索",
          title: `使用 ${parsedSearch.engine.label} 搜索「${trimmed}」`,
          subtitle: "支持前缀：g Google · gh GitHub · b Bilibili · bd 百度 · ddg DuckDuckGo",
          badge: parsedSearch.engine.label,
          icon: <Search theme="outline" size={18} />,
          score: list.length === 0 ? 100 : 1,
          run: () => {
            openExternalUrl(parsedSearch.engine.buildUrl(trimmed));
            onClose();
          },
        };
        if (list.length === 0) list.unshift(webSearchItem);
        else list.push(webSearchItem);
      }
    }

    return list;
  }, [
    authenticated,
    boxOpen,
    effectsMode,
    musicTracks,
    onClose,
    onOpenOwnerPanel,
    parsedSearch,
    patchMain,
    playerStatus,
    privateLinks,
    publicLinks,
    query,
    theme,
    triggerMusicControl,
    triggerMusicPlayTrack,
    triggerWallpaperSwitch,
    updateAppearance,
    wallpaperSource,
  ]);

  const activeIndex = selection.query === query
    ? Math.min(selection.index, Math.max(0, items.length - 1))
    : 0;

  useEffect(() => {
    const activeEl = listRef.current?.querySelector<HTMLElement>(".palette-item.is-selected");
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, query]);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (items.length === 0) return;
      setSelection({ query, index: (activeIndex + 1) % items.length });
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (items.length === 0) return;
      setSelection({ query, index: (activeIndex - 1 + items.length) % items.length });
      return;
    }
    if (event.key === "Enter") {
      const target = items[activeIndex];
      if (!target) return;
      event.preventDefault();
      target.run();
    }
  };

  return createPortal(
    <div
      className="command-palette-layer"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="command-palette cards"
        role="dialog"
        aria-modal="true"
        aria-label="快捷搜索与命令面板"
        onKeyDown={handleKeyDown}
      >
        <div className="palette-search">
          <Search theme="outline" size={20} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            placeholder="搜索导航、歌单曲目、快捷命令，或输入 g / gh / b / bd 搜索全网…"
            aria-label="快捷搜索输入框"
            onChange={(event) => {
              setQuery(event.target.value);
              setSelection({ query: event.target.value, index: 0 });
            }}
          />
          <kbd>ESC</kbd>
        </div>
        <div ref={listRef} className="palette-list" role="listbox" aria-label="匹配结果">
          {items.length === 0 ? (
            <div className="palette-empty">
              <Link theme="outline" size={22} />
              <span>输入关键词开始搜索</span>
            </div>
          ) : (
            items.map((item, index) => {
              const showGroupHeader = index === 0 || items[index - 1].group !== item.group;
              return (
                <div key={item.id}>
                  {showGroupHeader && <div className="palette-group">{item.group}</div>}
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === activeIndex}
                    className={`palette-item${index === activeIndex ? " is-selected" : ""}`}
                    onMouseEnter={() => setSelection({ query, index })}
                    onClick={() => item.run()}
                  >
                    <span className="palette-item-icon">{item.icon}</span>
                    <span className="palette-item-text">
                      <span className="palette-item-title">
                        {item.isPrivate && <Lock theme="outline" size={13} />}
                        <strong>{item.title}</strong>
                      </span>
                      {item.subtitle && <small>{item.subtitle}</small>}
                    </span>
                    {item.badge && <span className="palette-item-badge">{item.badge}</span>}
                  </button>
                </div>
              );
            })
          )}
        </div>
        <footer className="palette-footer">
          <span>↑↓ 选择 · Enter 打开</span>
          <span>前缀：<code>g</code> Google · <code>gh</code> GitHub · <code>b</code> B站 · <code>bd</code> 百度</span>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
