import { createPortal } from "react-dom";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, ReactNode, RefObject } from "react";
import { AnimatePresence, motion } from "motion/react";
import { getMusicCatalog, resolveMusicLyrics, resolveNeteasePlaybackUrl } from "@/api";
import type { MusicPlaylistSummary, PlaylistItem } from "@/api";
import {
  AnimateIcon,
  AudioLinesIcon,
  LocateIcon,
  LyricsIcon,
  MaximizeIcon,
  MinimizeIcon,
  MusicNoteIcon,
  PauseIcon,
  PlayIcon,
  RepeatIcon,
  SearchIcon,
  ShuffleIcon,
  SkipBackIcon,
  SkipForwardIcon,
  VolumeIcon,
  XIcon,
} from "@/components/icons";
import { OVERLAY_TRANSITION, SPRING_SMOOTH } from "@/components/motion/presets";
import PlayerSeekBar from "@/components/PlayerSeekBar";
import ThemedSelect from "@/components/ThemedSelect";
import VolumeSlider from "@/components/VolumeSlider";
import { ApiClientError } from "@/services/apiClient";
import { useMainStore } from "@/stores/main";
import { loadPlayerPreferences, savePlayerPreferences } from "@/stores/playerPreferences";
import { useSiteContentStore } from "@/stores/siteContent";
import type { MainState } from "@/typings/store";
import type { MusicContentConfig } from "@/typings/siteContent";
import { toast } from "@/ui/toast";
import "@/components/Music.scss";

interface LyricWord {
  startTime: number;
  duration: number;
  text: string;
}

interface LyricLine {
  startTime: number;
  duration: number;
  text: string;
  translation?: string;
  words: LyricWord[];
}
type PlaybackSource = { url: string; source: "chksz" | "original" };

const EMPTY_PLAYLIST: PlaylistItem[] = [];
const EMPTY_LYRICS: LyricLine[] = [];
const MAX_AUTO_SKIP_FAILURES = 3;

const modes: Array<{ value: MainState["playerOrder"]; label: string }> = [
  { value: "list", label: "列表循环" },
  { value: "single", label: "单曲循环" },
  { value: "shuffle", label: "随机播放" },
];
const musicServerLabels = {
  netease: "网易云音乐",
  tencent: "QQ 音乐",
  kugou: "酷狗音乐",
  baidu: "百度音乐",
  kuwo: "酷我音乐",
} satisfies Record<MusicContentConfig["server"], string>;

function PlaybackToggleIcon({ playing, size }: { playing: boolean; size: number }) {
  return playing ? <PauseIcon size={size} /> : <PlayIcon size={size} />;
}

function QueueTrackCover({ track, playing = false }: { track: PlaylistItem; playing?: boolean }) {
  return <span className="queue-track-cover" aria-hidden="true">{track.cover ? <img src={track.cover} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : <span className="queue-cover-placeholder"><MusicNoteIcon size={20} /></span>}<span className="queue-track-action"><PlaybackToggleIcon playing={playing} size={18} /></span></span>;
}

function ConnectedPlayerSeekBar({ className, showTime = false, onSeek }: { className?: string; showTime?: boolean; onSeek: (value: number) => void }) {
  const currentTime = useMainStore((state) => state.playerCurrentTime);
  const duration = useMainStore((state) => state.playerDuration);
  return <PlayerSeekBar className={className} currentTime={currentTime} duration={duration} showTime={showTime} onSeek={onSeek} />;
}

const usableLyric = (value: string | undefined) => Boolean(value?.trim()) && !["loading", "not available", "歌词加载中..."].includes(value!.trim().toLowerCase());

function FooterLyricSync({ lyrics, trackName, trackArtist }: { lyrics: LyricLine[]; trackName?: string; trackArtist?: string }) {
  const currentTime = useMainStore((state) => state.playerCurrentTime);
  const patch = useMainStore((state) => state.patch);

  useEffect(() => {
    let active = -1;
    for (let lineIndex = 0; lineIndex < lyrics.length; lineIndex += 1) {
      if (lyrics[lineIndex]!.startTime <= currentTime) active = lineIndex;
      else break;
    }
    const line = active >= 0 ? lyrics[active]?.text : undefined;
    const fallback = `${trackName || "未知歌曲"} · ${trackArtist || "未知歌手"}`;
    const nextLyric = usableLyric(line) ? line!.replace(/&nbsp;/g, " ") : fallback;
    if (useMainStore.getState().playerLyric !== nextLyric) {
      patch({ playerLyric: nextLyric });
    }
  }, [currentTime, lyrics, patch, trackArtist, trackName]);

  return null;
}

interface CompactPlayerSurfaceProps {
  onOpen: () => void;
  onToggle: () => void;
  onChange: (direction: -1 | 1) => void;
  onSeek: (value: number) => void;
  onToggleMute: () => void;
  onPreviewVolume: (value: number) => void;
  onSaveVolume: (value: number) => void;
  displayName: string;
  artist?: string;
  volume: number;
  effectiveVolume: number;
  volumeIcon: ReactNode;
  playing: boolean;
  ready: boolean;
  hideProgress: boolean;
}

function CompactPlayerSurface({ onOpen, onToggle, onChange, onSeek, onToggleMute, onPreviewVolume, onSaveVolume, displayName, artist, volume, effectiveVolume, volumeIcon, playing, ready, hideProgress }: CompactPlayerSurfaceProps) {
  return <div className="compact-player">
    <div className="compact-controls">
      <AnimateIcon asChild><button type="button" aria-label="打开播放列表" onClick={onOpen}><AudioLinesIcon size={18} /></button></AnimateIcon>
      <AnimateIcon asChild><button type="button" aria-label="上一首" disabled={!ready} onClick={() => onChange(-1)}><SkipBackIcon size={19} /></button></AnimateIcon>
      <AnimateIcon asChild><button type="button" className="compact-play" aria-label={playing ? "暂停" : "播放"} disabled={!ready} onClick={onToggle}><PlaybackToggleIcon playing={playing} size={23} /></button></AnimateIcon>
      <AnimateIcon asChild><button type="button" aria-label="下一首" disabled={!ready} onClick={() => onChange(1)}><SkipForwardIcon size={19} /></button></AnimateIcon>
      <div className="volume-control compact-volume"><AnimateIcon asChild><button type="button" aria-label={effectiveVolume === 0 ? "恢复音量" : "静音"} onClick={onToggleMute}>{volumeIcon}</button></AnimateIcon><div className="volume-popover"><VolumeSlider value={volume} onPreview={onPreviewVolume} onCommit={onSaveVolume} /></div></div>
    </div>
    <div className="compact-meta"><span className="track-name">{displayName}</span>{artist && <span className="track-artist">{artist}</span>}</div>
    <div className={`compact-seek-shell${hideProgress ? " is-hidden" : ""}`}><ConnectedPlayerSeekBar className="compact-seek" onSeek={onSeek} /></div>
  </div>;
}

const parseLrc = (source: string): LyricLine[] => {
  const result: LyricLine[] = [];
  for (const line of source.split(/\r?\n/)) {
    const text = line.replace(/\[(\d{1,3}):([\d.]+)\]/g, "").trim();
    for (const match of line.matchAll(/\[(\d{1,3}):([\d.]+)\]/g)) {
      result.push({
        startTime: Number(match[1]) * 60 + Number(match[2]),
        duration: 0,
        text,
        words: [],
      });
    }
  }
  result.sort((a, b) => a.startTime - b.startTime);
  for (let index = 0; index < result.length - 1; index += 1) {
    result[index]!.duration = Math.max(0, result[index + 1]!.startTime - result[index]!.startTime);
  }
  return result;
};

const parseYrc = (source: string): LyricLine[] => {
  const result: LyricLine[] = [];
  for (const sourceLine of source.split(/\r?\n/)) {
    const lineMatch = sourceLine.match(/^\[(\d+),(\d+)\](.*)$/);
    if (!lineMatch) continue;
    const words: LyricWord[] = [];
    const wordSource = lineMatch[3] || "";
    for (const match of wordSource.matchAll(/\((\d+),(\d+),\d+\)(.*?)(?=\(\d+,\d+,\d+\)|$)/g)) {
      const text = match[3] || "";
      if (!text) continue;
      words.push({
        startTime: Number(match[1]) / 1000,
        duration: Number(match[2]) / 1000,
        text,
      });
    }
    const text = words.map((word) => word.text).join("").trim();
    if (!text) continue;
    result.push({
      startTime: Number(lineMatch[1]) / 1000,
      duration: Number(lineMatch[2]) / 1000,
      text,
      words,
    });
  }
  return result.sort((a, b) => a.startTime - b.startTime);
};

const mergeTranslationLyrics = (lines: LyricLine[], tlyricSource: string): LyricLine[] => {
  if (!lines.length || !tlyricSource.trim()) return lines;
  const translations = parseLrc(tlyricSource).filter((item) => Boolean(item.text));
  if (!translations.length) return lines;
  return lines.map((line) => {
    let best: LyricLine | null = null;
    let bestDiff = 0.65;
    for (const candidate of translations) {
      const diff = Math.abs(candidate.startTime - line.startTime);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = candidate;
      }
    }
    if (!best || best.text === line.text) return line;
    return { ...line, translation: best.text };
  });
};

const progressBetween = (current: number, start: number, duration: number) => {
  if (duration <= 0) return current >= start ? 1 : 0;
  return Math.min(1, Math.max(0, (current - start) / duration));
};

function KaraokeLyricLine({ line, active, lineIndex, onSeek }: { line: LyricLine; active: boolean; lineIndex: number; onSeek: (time: number) => void }) {
  const wordSynced = line.words.some((word) => word.duration > 0);
  const className = `lyric-line${active ? " is-active" : ""}${wordSynced ? " is-word-synced" : ""}`;
  const handleKeyDown = (event: ReactKeyboardEvent<HTMLParagraphElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSeek(line.startTime);
    }
  };

  return (
    <p
      className={className}
      data-line-index={lineIndex}
      role="button"
      tabIndex={0}
      title="点击跳转到此处"
      onClick={() => onSeek(line.startTime)}
      onKeyDown={handleKeyDown}
    >
      <span className="lyric-main-text">
        {wordSynced ? line.words.map((word, wordIndex) => (
          <span key={`${word.startTime}-${wordIndex}`} className="lyric-word">
            <span className="lyric-word-base">{word.text}</span>
            <span className="lyric-word-highlight" aria-hidden="true">{word.text}</span>
          </span>
        )) : line.text}
      </span>
      {line.translation && <span className="lyric-translation">{line.translation}</span>}
    </p>
  );
}

const timedIndexAt = <T extends { startTime: number }>(items: T[], time: number) => {
  let low = 0;
  let high = items.length - 1;
  let result = -1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    if (items[middle]!.startTime <= time) {
      result = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return result;
};

const KaraokeLyrics = memo(function KaraokeLyrics({ lyrics, audio, artist, onSeek }: { lyrics: LyricLine[]; audio: RefObject<HTMLAudioElement | null>; artist?: string; onSeek: (time: number) => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const activeLineRef = useRef(-1);
  const activeWordRef = useRef(-1);
  const activeWordElements = useRef<HTMLElement[]>([]);
  const lastTime = useRef(Number.NaN);
  const [activeLine, setActiveLine] = useState(-1);

  useEffect(() => {
    const media = audio.current;
    const container = panel.current;
    if (!media || !container) return;
    let frame: number | null = null;

    const stop = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
    };
    const setWordProgress = (element: HTMLElement | undefined, progress: number) => {
      if (!element) return;
      const remaining = 100 - Math.min(1, Math.max(0, progress)) * 100;
      element.style.setProperty("--word-remaining", `${remaining.toFixed(3)}%`);
    };
    const sync = (force = false) => {
      const time = Number.isFinite(media.currentTime) ? media.currentTime : 0;
      const nextLine = timedIndexAt(lyrics, time);
      const lineChanged = nextLine !== activeLineRef.current;
      if (lineChanged) {
        activeLineRef.current = nextLine;
        activeWordRef.current = -1;
        activeWordElements.current = nextLine >= 0
          ? Array.from(container.querySelectorAll<HTMLElement>(`[data-line-index="${nextLine}"] .lyric-word-highlight`))
          : [];
        setActiveLine(nextLine);
      }

      const line = nextLine >= 0 ? lyrics[nextLine] : undefined;
      if (!line?.words.length) {
        lastTime.current = time;
        return;
      }
      const nextWord = timedIndexAt(line.words, time);
      const jumped = !Number.isFinite(lastTime.current) || Math.abs(time - lastTime.current) > 0.25;
      if (force || lineChanged || jumped || nextWord !== activeWordRef.current) {
        line.words.forEach((word, wordIndex) => {
          setWordProgress(activeWordElements.current[wordIndex], progressBetween(time, word.startTime, word.duration));
        });
      } else if (nextWord >= 0) {
        const word = line.words[nextWord]!;
        setWordProgress(activeWordElements.current[nextWord], progressBetween(time, word.startTime, word.duration));
      }
      activeWordRef.current = nextWord;
      lastTime.current = time;
    };
    const loop = () => {
      sync();
      frame = requestAnimationFrame(loop);
    };
    const start = () => {
      stop();
      sync(true);
      if (!document.hidden && !media.paused && !media.ended) frame = requestAnimationFrame(loop);
    };
    const stopAndSync = () => {
      stop();
      sync(true);
    };
    const syncNow = () => sync(true);
    const handleVisibility = () => {
      if (document.hidden) stop();
      else if (!media.paused && !media.ended) start();
      else sync(true);
    };

    activeLineRef.current = -1;
    activeWordRef.current = -1;
    activeWordElements.current = [];
    lastTime.current = Number.NaN;
    sync(true);
    if (!media.paused && !media.ended) start();
    media.addEventListener("playing", start);
    media.addEventListener("pause", stopAndSync);
    media.addEventListener("waiting", stopAndSync);
    media.addEventListener("seeking", stopAndSync);
    media.addEventListener("seeked", start);
    media.addEventListener("ended", stopAndSync);
    media.addEventListener("timeupdate", syncNow);
    media.addEventListener("ratechange", syncNow);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      stop();
      media.removeEventListener("playing", start);
      media.removeEventListener("pause", stopAndSync);
      media.removeEventListener("waiting", stopAndSync);
      media.removeEventListener("seeking", stopAndSync);
      media.removeEventListener("seeked", start);
      media.removeEventListener("ended", stopAndSync);
      media.removeEventListener("timeupdate", syncNow);
      media.removeEventListener("ratechange", syncNow);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [audio, lyrics]);

  useEffect(() => {
    const container = panel.current;
    const active = activeLine >= 0 ? container?.querySelector<HTMLElement>(`[data-line-index="${activeLine}"]`) : null;
    if (!container || !active) return;
    const panelRect = container.getBoundingClientRect();
    const lineRect = active.getBoundingClientRect();
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    container.scrollTo({
      top: Math.max(0, container.scrollTop + lineRect.top - panelRect.top - (container.clientHeight - lineRect.height) / 2),
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [activeLine]);

  return <div ref={panel} className="lyrics-panel" aria-label="歌词">{lyrics.length ? lyrics.map((line, lineIndex) => <KaraokeLyricLine key={`${line.startTime}-${lineIndex}`} line={line} lineIndex={lineIndex} active={activeLine === lineIndex} onSeek={onSeek} />) : <div className="lyrics-placeholder"><strong>{artist || "未知歌手"}</strong><span>歌词数据将在播放后显示</span></div>}</div>;
});

const mediaUsesSource = (media: HTMLMediaElement, source: string | undefined) => {
  if (!source || !media.currentSrc) return false;
  try {
    return new URL(media.currentSrc, document.baseURI).href === new URL(source, document.baseURI).href;
  } catch {
    return media.currentSrc === source;
  }
};

function Music() {
  const audio = useRef<HTMLAudioElement>(null);
  const sourceGeneration = useRef(0);
  const sourceRequests = useRef(new Map<string, AbortController>());
  const playlistRequest = useRef(0);
  const lyricsTrackId = useRef<string | null>(null);
  const playAttempt = useRef(0);
  const failedSources = useRef(new Set<string>());
  const consecutiveFailures = useRef(0);
  const previousVolume = useRef(useMainStore.getState().musicVolume || 0.3);
  const volumeFrame = useRef<number | null>(null);
  const pendingVolume = useRef(useMainStore.getState().musicVolume || 0.3);
  const queuePlaylistPicker = useRef<HTMLDivElement>(null);
  const queueTracksRef = useRef<HTMLDivElement>(null);
  const lastControlNonce = useRef(0);
  const lastPlayTrackNonce = useRef(0);
  const [storedPlayerPreferences] = useState(loadPlayerPreferences);
  const [localVolume, setLocalVolume] = useState<number | null>(() => storedPlayerPreferences?.musicVolume ?? null);
  const hasLocalOrder = useRef(storedPlayerPreferences?.playerOrder !== undefined);
  const preferredPlaylistId = useRef(storedPlayerPreferences?.activeMusicPlaylistId || "");

  const [playlists, setPlaylists] = useState<MusicPlaylistSummary[]>([]);
  const [playlistCache, setPlaylistCache] = useState<Record<string, PlaylistItem[]>>({});
  const [playbackPlaylistId, setPlaybackPlaylistId] = useState("");
  const [visiblePlaylistId, setVisiblePlaylistId] = useState("");
  const [loadingPlaylistId, setLoadingPlaylistId] = useState("");
  const [playlistError, setPlaylistError] = useState("");
  const [queueFilter, setQueueFilter] = useState("");
  const [sources, setSources] = useState<Record<string, PlaybackSource>>({});
  const [index, setIndex] = useState(0);
  const [lyricState, setLyricState] = useState<{ trackId: string; lines: LyricLine[] }>({ trackId: "", lines: EMPTY_LYRICS });
  const [muted, setMuted] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const musicConfig = useSiteContentStore((state) => state.snapshot.sections.music);
  const musicRevision = useSiteContentStore((state) => state.snapshot.sectionRevisions.music);
  const preferences = useSiteContentStore((state) => state.snapshot.sections.preferences);
  const status = useMainStore((state) => state.playerStatus);
  const playIntent = useMainStore((state) => state.playerPlayIntent);
  const ready = useMainStore((state) => state.musicIsOk);
  const error = useMainStore((state) => state.playerError);
  const footerShow = useMainStore((state) => state.footerPlayerShow);
  const queueOpen = useMainStore((state) => state.musicBoxOpenState);
  const fullscreen = useMainStore((state) => state.playerFullscreen);
  const order = useMainStore((state) => state.playerOrder);
  const shortcuts = preferences.playerKeyboardShortcuts;
  const autoplay = preferences.playerAutoplay;
  const patch = useMainStore((state) => state.patch);
  const setStatus = useMainStore((state) => state.setPlayerStatus);

  const playlist = playlistCache[playbackPlaylistId] ?? EMPTY_PLAYLIST;
  const visiblePlaylist = playlistCache[visiblePlaylistId] ?? EMPTY_PLAYLIST;
  const visiblePlaylistSummary = playlists.find((item) => item.id === visiblePlaylistId);
  const current = playlist[index] ?? null;
  const currentCover = current?.cover || "";
  const currentSource = current ? sources[current.id] : undefined;
  const playbackUrl = currentSource?.url;
  const actuallyPlaying = status === "playing";
  const playing = playIntent;
  const displayName = current?.name || useMainStore.getState().playerTitle || error || "播放器准备中";
  const currentMode = modes.find((mode) => mode.value === order) ?? modes[0]!;
  const footerActive = footerShow && ready;
  const lyrics = current && lyricState.trackId === current.id ? lyricState.lines : EMPTY_LYRICS;
  const backgroundStyle = useMemo<CSSProperties>(
    () => (currentCover ? { backgroundImage: `url(${JSON.stringify(currentCover)})` } : {}),
    [currentCover],
  );

  const normalizedQueueFilter = queueFilter.trim().toLocaleLowerCase();
  const filteredVisibleTracks = useMemo(() => {
    const indexed = visiblePlaylist.map((track, trackIndex) => ({ track, trackIndex }));
    if (!normalizedQueueFilter) return indexed;
    return indexed.filter(({ track }) => (
      track.name.toLocaleLowerCase().includes(normalizedQueueFilter)
      || track.artist.toLocaleLowerCase().includes(normalizedQueueFilter)
    ));
  }, [normalizedQueueFilter, visiblePlaylist]);

  const persistPlayerPreferences = useCallback((next: Partial<Pick<MainState, "musicVolume" | "playerOrder">> & { activeMusicPlaylistId?: string }) => {
    if (next.activeMusicPlaylistId !== undefined) preferredPlaylistId.current = next.activeMusicPlaylistId;
    if (next.playerOrder !== undefined) hasLocalOrder.current = true;
    savePlayerPreferences(next);
  }, []);

  useEffect(() => {
    patch({
      musicCatalogTracks: playlist.map((track, trackIndex) => ({
        id: track.id,
        name: track.name,
        artist: track.artist,
        index: trackIndex,
      })),
    });
  }, [patch, playlist]);

  useEffect(() => {
    const patchValues: Partial<MainState> = {};
    if (localVolume === null) {
      patchValues.musicVolume = preferences.playerDefaultVolume;
      pendingVolume.current = preferences.playerDefaultVolume;
      if (audio.current) audio.current.volume = preferences.playerDefaultVolume;
    }
    if (!hasLocalOrder.current) {
      patchValues.playerOrder = preferences.playerDefaultOrder;
    }
    if (Object.keys(patchValues).length > 0) patch(patchValues);
  }, [localVolume, patch, preferences.playerDefaultOrder, preferences.playerDefaultVolume]);

  const effectiveDisplayVolume = localVolume ?? preferences.playerDefaultVolume;
  const resolvedEffectiveVolume = muted ? 0 : effectiveDisplayVolume;

  useEffect(() => {
    const reloadOnRecover = () => {
      if (!useMainStore.getState().musicIsOk) {
        setReloadToken((value) => value + 1);
      }
    };
    window.addEventListener("online", reloadOnRecover);
    return () => window.removeEventListener("online", reloadOnRecover);
  }, []);

  useEffect(() => {
    let alive = true;
    let retryTimer: number | null = null;
    const activeRequests = sourceRequests.current;
    playlistRequest.current += 1;
    sourceGeneration.current += 1;
    activeRequests.forEach((controller) => controller.abort());
    activeRequests.clear();
    playAttempt.current += 1;
    failedSources.current.clear();
    consecutiveFailures.current = 0;
    lyricsTrackId.current = null;
    patch({ playerStatus: "loading", playerPlayIntent: false, musicIsOk: false, playerError: null, playerCurrentTime: 0, playerDuration: 0 });
    void getMusicCatalog(musicRevision, preferredPlaylistId.current).then((catalog) => {
      if (!catalog.playlists.length || !catalog.playlistId || !catalog.tracks.length) throw new Error("播放列表为空");
      if (!alive) return;
      persistPlayerPreferences({ activeMusicPlaylistId: catalog.playlistId });
      setIndex(0);
      setSources({});
      setLoadingPlaylistId("");
      setPlaylistError("");
      setQueueFilter("");
      setPlaylists(catalog.playlists);
      setPlaylistCache({ [catalog.playlistId]: catalog.tracks });
      setPlaybackPlaylistId(catalog.playlistId);
      setVisiblePlaylistId(catalog.playlistId);
      setLyricState({ trackId: "", lines: EMPTY_LYRICS });
      patch({ musicIsOk: true, playerStatus: autoplay ? "loading" : "ready", playerPlayIntent: autoplay });
    }).catch((reason: unknown) => {
      if (!alive) return;
      setPlaylists([]);
      setPlaylistCache({});
      setPlaybackPlaylistId("");
      setVisiblePlaylistId("");
      patch({ playerError: reason instanceof Error ? reason.message : "播放器加载失败", playerStatus: "error", playerPlayIntent: false, musicIsOk: false });
      const retryable = !(reason instanceof ApiClientError) || reason.status >= 500;
      if (retryable && navigator.onLine) retryTimer = window.setTimeout(() => setReloadToken((value) => value + 1), 30000);
    });
    return () => {
      alive = false;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      activeRequests.forEach((controller) => controller.abort());
      activeRequests.clear();
    };
  }, [autoplay, musicConfig.id, musicConfig.server, musicConfig.type, musicRevision, patch, persistPlayerPreferences, reloadToken]);

  useEffect(() => {
    if (!current) return;
    patch({
      playerTitle: current.name,
      playerArtist: current.artist,
      playerLyric: `${current.name} · ${current.artist || "未知歌手"}`,
    });
    if (!("mediaSession" in navigator) || !("MediaMetadata" in window)) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: current.name, artist: current.artist, artwork: current.cover ? [{ src: current.cover }] : [] });
  }, [current, patch]);

  const prepareTrackSource = useCallback(async (track: PlaylistItem) => {
    if (sourceRequests.current.has(track.id)) return;
    const generation = sourceGeneration.current;
    const controller = new AbortController();
    sourceRequests.current.set(track.id, controller);
    try {
      let source: PlaybackSource = { url: track.url, source: "original" };
      if (musicConfig.server === "netease" && /^\d{1,20}$/.test(track.id) && track.resolveToken) {
        try {
          source = {
            url: await resolveNeteasePlaybackUrl(track.id, track.resolveToken, controller.signal),
            source: "chksz",
          };
        } catch {
          // 解析服务不可用时使用歌单原始地址。
        }
      }
      if (sourceGeneration.current !== generation || controller.signal.aborted) return;
      setSources((currentSources) => ({ ...currentSources, [track.id]: source }));
    } finally {
      if (sourceRequests.current.get(track.id) === controller) sourceRequests.current.delete(track.id);
    }
  }, [musicConfig.server]);

  useEffect(() => {
    if (!current || currentSource || !playIntent) return;
    setStatus("loading");
    void prepareTrackSource(current);
  }, [current, currentSource, playIntent, prepareTrackSource, setStatus]);

  useEffect(() => {
    playAttempt.current += 1;
    patch({ playerCurrentTime: 0, playerDuration: 0 });
  }, [patch, playbackUrl]);

  useEffect(() => {
    const controller = new AbortController();
    if (!current) {
      lyricsTrackId.current = null;
      return () => controller.abort();
    }
    if (lyricsTrackId.current !== current.id) {
      lyricsTrackId.current = null;
    }
    if ((!actuallyPlaying && !fullscreen) || lyricsTrackId.current === current.id) return () => controller.abort();
    const trackId = current.id;
    const source = current.lrc.trim();
    const resolve = async () => {
      if (
        (musicConfig.server === "netease" && /^\d{1,20}$/.test(trackId))
        || (musicConfig.server === "tencent" && /^[A-Za-z0-9]{4,32}$/.test(trackId))
      ) {
        try {
          const timedLyrics = await resolveMusicLyrics(musicConfig.server, trackId, controller.signal);
          const wordSynced = parseYrc(timedLyrics.yrc);
          if (wordSynced.length) return mergeTranslationLyrics(wordSynced, timedLyrics.tlyric);
          const standard = parseLrc(timedLyrics.lrc);
          if (standard.length) return mergeTranslationLyrics(standard, timedLyrics.tlyric);
        } catch {
          if (controller.signal.aborted) return EMPTY_LYRICS;
        }
      }
      if (!source) return EMPTY_LYRICS;
      const text = source.includes("[") ? source : await fetch(source, { signal: controller.signal }).then((response) => response.ok ? response.text() : "");
      return parseLrc(text);
    };
    void resolve().then((nextLyrics) => {
      if (!controller.signal.aborted) {
        lyricsTrackId.current = trackId;
        setLyricState({ trackId, lines: nextLyrics });
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        lyricsTrackId.current = trackId;
        setLyricState({ trackId, lines: EMPTY_LYRICS });
      }
    });
    return () => controller.abort();
  }, [actuallyPlaying, current, fullscreen, musicConfig.server]);

  const play = useCallback(async () => {
    const media = audio.current;
    if (!media || !ready || !current) return;
    patch({ playerPlayIntent: true });
    if (!currentSource) {
      setStatus("loading");
      void prepareTrackSource(current);
      return;
    }
    if (!playbackUrl) {
      playAttempt.current += 1;
      patch({ playerError: "该歌曲暂无可用播放链", playerStatus: "error", playerPlayIntent: false });
      return;
    }
    if (!mediaUsesSource(media, playbackUrl)) {
      setStatus("loading");
      return;
    }
    const attempt = ++playAttempt.current;
    setStatus("loading");
    try {
      await media.play();
    } catch {
      if (playAttempt.current !== attempt || !mediaUsesSource(media, playbackUrl)) return;
      const state = useMainStore.getState();
      setStatus(state.playerHasStarted ? "paused" : "ready");
    }
  }, [current, currentSource, patch, playbackUrl, prepareTrackSource, ready, setStatus]);

  const pause = useCallback(() => {
    playAttempt.current += 1;
    audio.current?.pause();
    const state = useMainStore.getState();
    setStatus(state.playerHasStarted ? "paused" : "ready");
  }, [setStatus]);

  const toggle = useCallback(() => {
    if (useMainStore.getState().playerPlayIntent) pause();
    else void play();
  }, [pause, play]);

  const showPlaylist = useCallback((playlistId: string) => {
    if (!playlists.some((item) => item.id === playlistId)) return;
    const request = ++playlistRequest.current;
    setVisiblePlaylistId(playlistId);
    setPlaylistError("");
    setQueueFilter("");
    persistPlayerPreferences({ activeMusicPlaylistId: playlistId });
    if (playlistCache[playlistId]) {
      setLoadingPlaylistId("");
      return;
    }
    setLoadingPlaylistId(playlistId);
    void getMusicCatalog(musicRevision, playlistId).then((catalog) => {
      if (playlistRequest.current !== request) return;
      if (catalog.playlistId !== playlistId || !catalog.tracks.length) throw new Error("该歌单没有可播放内容");
      setPlaylists(catalog.playlists);
      setPlaylistCache((currentCache) => ({ ...currentCache, [playlistId]: catalog.tracks }));
      setLoadingPlaylistId("");
    }).catch((reason: unknown) => {
      if (playlistRequest.current !== request) return;
      setLoadingPlaylistId("");
      setPlaylistError(reason instanceof Error ? reason.message : "歌单加载失败");
    });
  }, [musicRevision, persistPlayerPreferences, playlistCache, playlists]);

  const pickNext = useCallback((direction: -1 | 1) => {
    if (!playlist.length) return 0;
    if (order === "shuffle" && playlist.length > 1) {
      let next = index;
      while (next === index) next = Math.floor(Math.random() * playlist.length);
      return next;
    }
    return (index + direction + playlist.length) % playlist.length;
  }, [index, order, playlist.length]);

  const select = useCallback((nextIndex: number, start = true, resetFailures = true) => {
    const nextTrack = playlist[nextIndex];
    if (!nextTrack) return;
    if (resetFailures) consecutiveFailures.current = 0;
    if (nextIndex === index) {
      if (audio.current) audio.current.currentTime = 0;
      patch({ playerCurrentTime: 0 });
      if (start) void play();
      return;
    }
    playAttempt.current += 1;
    patch({ playerCurrentTime: 0, playerDuration: 0, playerStatus: "loading", playerPlayIntent: start, playerError: null });
    setIndex(nextIndex);
  }, [index, patch, play, playlist]);

  const change = useCallback((direction: -1 | 1) => select(pickNext(direction)), [pickNext, select]);

  const seek = useCallback((time: number) => {
    if (!audio.current || !Number.isFinite(time)) return;
    audio.current.currentTime = time;
    patch({ playerCurrentTime: time });
  }, [patch]);

  // 响应命令面板的控制指令（通过外部 store 订阅回调执行）
  useEffect(() => {
    const unsubControl = useMainStore.subscribe(
      (state) => state.musicControlSignal,
      (signal) => {
        if (!signal || signal.nonce === lastControlNonce.current) return;
        lastControlNonce.current = signal.nonce;
        if (signal.action === "toggle") toggle();
        else if (signal.action === "next") change(1);
        else if (signal.action === "prev") change(-1);
      },
    );
    const unsubPlayTrack = useMainStore.subscribe(
      (state) => state.musicPlayTrackSignal,
      (signal) => {
        if (!signal || signal.nonce === lastPlayTrackNonce.current) return;
        lastPlayTrackNonce.current = signal.nonce;
        select(signal.index, true);
      },
    );
    return () => {
      unsubControl();
      unsubPlayTrack();
    };
  }, [change, select, toggle]);

  const previewVolume = useCallback((value: number) => {
    const next = Math.min(1, Math.max(0, value));
    pendingVolume.current = next;
    if (muted) setMuted(false);
    if (volumeFrame.current !== null) return;
    volumeFrame.current = requestAnimationFrame(() => {
      if (audio.current) {
        audio.current.muted = false;
        audio.current.volume = pendingVolume.current;
      }
      volumeFrame.current = null;
    });
  }, [muted]);

  const saveVolume = useCallback((value: number) => {
    const next = Math.min(1, Math.max(0, value));
    if (next > 0) previousVolume.current = next;
    setMuted(false);
    setLocalVolume(next);
    if (audio.current) {
      audio.current.muted = false;
      audio.current.volume = next;
    }
    patch({ musicVolume: next });
    persistPlayerPreferences({ musicVolume: next });
  }, [patch, persistPlayerPreferences]);

  const toggleMute = useCallback(() => {
    if (muted || effectiveDisplayVolume === 0) {
      const restoredVolume = effectiveDisplayVolume > 0 ? effectiveDisplayVolume : previousVolume.current || 0.3;
      setMuted(false);
      if (effectiveDisplayVolume === 0) {
        setLocalVolume(restoredVolume);
        patch({ musicVolume: restoredVolume });
        persistPlayerPreferences({ musicVolume: restoredVolume });
      }
      if (audio.current) {
        audio.current.muted = false;
        audio.current.volume = restoredVolume;
      }
      return;
    }
    setMuted(true);
    if (audio.current) audio.current.muted = true;
  }, [effectiveDisplayVolume, muted, patch, persistPlayerPreferences]);

  const selectFromQueue = useCallback((nextIndex: number) => {
    const nextTrack = visiblePlaylist[nextIndex];
    if (!nextTrack) return;
    consecutiveFailures.current = 0;
    if (visiblePlaylistId === playbackPlaylistId) {
      if (nextIndex !== index) select(nextIndex, true);
      return;
    }
    playAttempt.current += 1;
    patch({ playerCurrentTime: 0, playerDuration: 0, playerStatus: "loading", playerPlayIntent: true, playerError: null });
    setPlaybackPlaylistId(visiblePlaylistId);
    setIndex(nextIndex);
  }, [index, patch, playbackPlaylistId, select, visiblePlaylist, visiblePlaylistId]);

  const locateCurrentTrack = useCallback(() => {
    if (visiblePlaylistId !== playbackPlaylistId && playbackPlaylistId) {
      setVisiblePlaylistId(playbackPlaylistId);
    }
    if (queueFilter) setQueueFilter("");
    requestAnimationFrame(() => {
      const active = queueTracksRef.current?.querySelector<HTMLElement>(".queue-track.is-current");
      active?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    });
  }, [playbackPlaylistId, queueFilter, visiblePlaylistId]);

  const openPlaylist = useCallback(() => patch({ musicBoxOpenState: true }), [patch]);

  const handleLoadStart = useCallback(() => {
    const media = audio.current;
    if (!media || !mediaUsesSource(media, playbackUrl) || !useMainStore.getState().playerPlayIntent) return;
    setStatus("loading");
  }, [playbackUrl, setStatus]);

  const handleCanPlay = useCallback(() => {
    const media = audio.current;
    if (!media || !mediaUsesSource(media, playbackUrl)) return;
    failedSources.current.delete(current ? `${current.id}:${currentSource?.source || "original"}` : "");
    if (useMainStore.getState().playerPlayIntent) {
      if (media.paused) void play();
    } else {
      const state = useMainStore.getState();
      setStatus(state.playerHasStarted ? "paused" : "ready");
    }
  }, [current, currentSource?.source, play, playbackUrl, setStatus]);

  const handlePlay = useCallback(() => {
    const media = audio.current;
    if (!media || !mediaUsesSource(media, playbackUrl)) return;
    patch({ playerPlayIntent: true });
  }, [patch, playbackUrl]);

  const handlePlaying = useCallback(() => {
    const media = audio.current;
    if (!media || !mediaUsesSource(media, playbackUrl)) return;
    consecutiveFailures.current = 0;
    setStatus("playing");
  }, [playbackUrl, setStatus]);

  const handlePause = useCallback(() => {
    const media = audio.current;
    if (media?.currentSrc && playbackUrl && !mediaUsesSource(media, playbackUrl)) return;
    const state = useMainStore.getState();
    if (state.playerStatus === "error" || (state.playerPlayIntent && (state.playerStatus === "loading" || Boolean(media?.error)))) return;
    playAttempt.current += 1;
    setStatus(state.playerHasStarted ? "paused" : "ready");
  }, [playbackUrl, setStatus]);

  const handleWaiting = useCallback(() => {
    const media = audio.current;
    if (!media || !mediaUsesSource(media, playbackUrl) || !useMainStore.getState().playerPlayIntent) return;
    setStatus("loading");
  }, [playbackUrl, setStatus]);

  useEffect(() => {
    if (!current || !currentSource || currentSource.url || !playIntent) return;
    if (playlist.length > 1 && consecutiveFailures.current < MAX_AUTO_SKIP_FAILURES) {
      consecutiveFailures.current += 1;
      toast.info(`「${current.name}」暂无可用播放链，已自动切换下一首`);
      select(pickNext(1), true, false);
      return;
    }
    playAttempt.current += 1;
    patch({ playerError: "该歌曲暂无可用播放链", playerStatus: "error", playerPlayIntent: false });
  }, [current, currentSource, patch, pickNext, playIntent, playlist.length, select]);

  const handlePlaybackError = useCallback(() => {
    const media = audio.current;
    if (!media || !mediaUsesSource(media, playbackUrl)) return;
    const track = playlist[index];
    if (!track || !currentSource || sourceRequests.current.has(track.id)) return;
    const fail = () => {
      if (playlist.length > 1 && consecutiveFailures.current < MAX_AUTO_SKIP_FAILURES) {
        consecutiveFailures.current += 1;
        toast.info(`「${track.name}」暂时无法播放，已自动切换下一首`);
        select(pickNext(1), true, false);
        return;
      }
      playAttempt.current += 1;
      patch({ playerError: "当前歌曲加载失败", playerStatus: "error", playerPlayIntent: false });
    };
    failedSources.current.add(`${track.id}:${currentSource.source}`);
    const selectedSource = sources[track.id];
    const resumeWith = (url: string, source: PlaybackSource["source"]) => {
      const shouldResume = useMainStore.getState().playerPlayIntent || Boolean(audio.current && !audio.current.paused && !audio.current.ended);
      playAttempt.current += 1;
      patch({ playerError: null, playerStatus: "loading", playerPlayIntent: shouldResume });
      setSources((currentSources) => ({ ...currentSources, [track.id]: { url, source } }));
    };
    if (selectedSource?.source === "chksz" && track.url && !failedSources.current.has(`${track.id}:original`)) {
      resumeWith(track.url, "original");
      return;
    }
    if (selectedSource?.source === "original" && musicConfig.server === "netease" && /^\d{1,20}$/.test(track.id) && track.resolveToken && !failedSources.current.has(`${track.id}:chksz`)) {
      const controller = new AbortController();
      sourceRequests.current.set(track.id, controller);
      const recoveryAttempt = ++playAttempt.current;
      patch({ playerError: null, playerStatus: "loading" });
      void resolveNeteasePlaybackUrl(track.id, track.resolveToken, controller.signal).then((url) => {
        if (playAttempt.current === recoveryAttempt && !controller.signal.aborted) resumeWith(url, "chksz");
      }).catch(() => {
        if (playAttempt.current !== recoveryAttempt || controller.signal.aborted) return;
        failedSources.current.add(`${track.id}:chksz`);
        fail();
      }).finally(() => {
        if (sourceRequests.current.get(track.id) === controller) sourceRequests.current.delete(track.id);
      });
      return;
    }
    fail();
  }, [currentSource, index, musicConfig.server, patch, pickNext, playbackUrl, playlist, select, sources]);

  const handleEnded = useCallback(() => {
    const media = audio.current;
    if (!media || !mediaUsesSource(media, playbackUrl)) return;
    if (order === "single") {
      seek(0);
      void play();
      return;
    }
    select(pickNext(1), true);
  }, [order, pickNext, play, playbackUrl, seek, select]);

  useEffect(() => {
    if (!audio.current) return;
    pendingVolume.current = effectiveDisplayVolume;
    if (effectiveDisplayVolume > 0) previousVolume.current = effectiveDisplayVolume;
    audio.current.volume = effectiveDisplayVolume;
    audio.current.muted = muted;
  }, [effectiveDisplayVolume, muted]);

  useEffect(() => () => {
    if (volumeFrame.current !== null) cancelAnimationFrame(volumeFrame.current);
  }, []);

  useEffect(() => {
    const media = navigator.mediaSession;
    if (!media) return;
    const handlers: Partial<Record<MediaSessionAction, MediaSessionActionHandler>> = {
      play,
      pause,
      nexttrack: () => change(1),
      previoustrack: () => change(-1),
      seekbackward: (details) => {
        const currentTime = audio.current?.currentTime ?? useMainStore.getState().playerCurrentTime;
        seek(Math.max(0, currentTime - (details.seekOffset || 5)));
      },
      seekforward: (details) => {
        const currentTime = audio.current?.currentTime ?? useMainStore.getState().playerCurrentTime;
        const duration = (audio.current && Number.isFinite(audio.current.duration) && audio.current.duration > 0)
          ? audio.current.duration
          : useMainStore.getState().playerDuration || Infinity;
        seek(Math.min(duration, currentTime + (details.seekOffset || 5)));
      },
    };
    for (const [action, handler] of Object.entries(handlers)) { try { media.setActionHandler(action as MediaSessionAction, handler || null); } catch { /* 浏览器不支持该动作。 */ } }
    return () => { for (const action of Object.keys(handlers)) { try { media.setActionHandler(action as MediaSessionAction, null); } catch { /* 无需处理。 */ } } };
  }, [change, pause, play, seek]);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (queueOpen) patch({ musicBoxOpenState: false });
        else if (fullscreen) patch({ playerFullscreen: false });
        return;
      }
      if (useMainStore.getState().commandPaletteOpen) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (!ready || !shortcuts || target?.closest("input, textarea, select, button, a, [contenteditable='true'], [role='textbox'], [role='slider']")) return;
      if (event.code === "Space" && !event.ctrlKey && !event.metaKey && !event.altKey) { event.preventDefault(); toggle(); return; }
      if (!event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code === "ArrowUp") { event.preventDefault(); saveVolume(Number(Math.min(1, effectiveDisplayVolume + 0.05).toFixed(2))); }
      else if (event.code === "ArrowDown") { event.preventDefault(); saveVolume(Number(Math.max(0, effectiveDisplayVolume - 0.05).toFixed(2))); }
      else if (event.code === "ArrowLeft" && !event.repeat) { event.preventDefault(); change(-1); }
      else if (event.code === "ArrowRight" && !event.repeat) { event.preventDefault(); change(1); }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [change, effectiveDisplayVolume, fullscreen, patch, queueOpen, ready, saveVolume, shortcuts, toggle]);

  const handleTimeUpdate = useCallback(() => {
    const media = audio.current;
    if (!media || !mediaUsesSource(media, playbackUrl)) return;
    const nextTime = Number.isFinite(media.currentTime) ? media.currentTime : 0;
    patch({ playerCurrentTime: nextTime });
  }, [patch, playbackUrl]);

  const handleDurationChange = useCallback(() => {
    const media = audio.current;
    if (!media || !mediaUsesSource(media, playbackUrl) || !Number.isFinite(media.duration) || media.duration <= 0) return;

    const nextDuration = Math.round(media.duration);
    if (useMainStore.getState().playerDuration !== nextDuration) {
      patch({ playerDuration: nextDuration });
    }
  }, [patch, playbackUrl]);

  const volumeLevel = resolvedEffectiveVolume === 0 ? "mute" : resolvedEffectiveVolume < 0.7 ? "low" : "high";
  const volumeIcon = <VolumeIcon size={18} level={volumeLevel} />;
  const cycleMode = () => {
    const next = modes[(modes.findIndex((mode) => mode.value === order) + 1) % modes.length]!.value;
    patch({ playerOrder: next });
    persistPlayerPreferences({ playerOrder: next });
  };
  const modeIcon = order === "shuffle"
    ? <ShuffleIcon size={20} />
    : <RepeatIcon size={20} single={order === "single"} />;

  const queue = (
    <AnimatePresence>
      {queueOpen && (
        <motion.div
          key="music-queue"
          className={`queue-layer${fullscreen ? " is-fullscreen" : ""}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={OVERLAY_TRANSITION}
          onClick={() => patch({ musicBoxOpenState: false })}
        >
          <motion.aside
            className="queue-panel"
            role="dialog"
            aria-modal="true"
            aria-label="播放列表"
            initial={{ x: 42, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 32, opacity: 0 }}
            transition={SPRING_SMOOTH}
            onClick={(event) => event.stopPropagation()}
          >
            <header>
              <h2>播放列表</h2>
              <AnimateIcon asChild>
                <button type="button" aria-label="关闭播放列表" onClick={() => patch({ musicBoxOpenState: false })}>
                  <XIcon size={20} />
                </button>
              </AnimateIcon>
            </header>
            <div className="queue-content"><section className="queue-section">
              <div ref={queuePlaylistPicker} className="queue-playlist-picker">{visiblePlaylistSummary?.cover ? <img src={visiblePlaylistSummary.cover} referrerPolicy="no-referrer" loading="lazy" decoding="async" alt="" /> : <span className="queue-playlist-cover"><MusicNoteIcon size={18} /></span>}<div className="queue-playlist-field"><span>当前歌单</span><ThemedSelect className="queue-playlist-select" value={visiblePlaylistId} ariaLabel="切换歌单" searchable searchPlaceholder="搜索歌单名称或 ID" menuAnchorRef={queuePlaylistPicker} options={playlists.map((item) => ({ value: item.id, label: item.name, imageUrl: item.cover, description: `${item.trackCount} 首 · ID ${item.id}` }))} onChange={showPlaylist} /></div><span className="queue-count">{visiblePlaylist.length || visiblePlaylistSummary?.trackCount || 0} 首</span></div>
              {visiblePlaylist.length > 0 && (
                <div className="queue-toolbar">
                  <label className="queue-search">
                    <SearchIcon size={15} />
                    <input value={queueFilter} placeholder="搜索歌名或歌手" aria-label="搜索当前歌单歌曲" onChange={(event) => setQueueFilter(event.target.value)} />
                  </label>
                  <AnimateIcon asChild>
                    <button type="button" className="queue-locate-button" title="定位到当前播放歌曲" aria-label="定位到当前播放歌曲" disabled={!current} onClick={locateCurrentTrack}>
                      <LocateIcon size={16} />
                    </button>
                  </AnimateIcon>
                </div>
              )}
              {loadingPlaylistId === visiblePlaylistId ? <p className="empty-queue">正在加载“{visiblePlaylistSummary?.name || "歌单"}”…</p> : playlistError ? <p className="empty-queue is-error">{playlistError}</p> : filteredVisibleTracks.length ? <div ref={queueTracksRef} className="queue-tracks">{filteredVisibleTracks.map(({ track, trackIndex }) => {
                const isCurrent = visiblePlaylistId === playbackPlaylistId && trackIndex === index;
                return <button key={`${trackIndex}-${track.id}`} type="button" className={`queue-track${isCurrent ? " is-current" : ""}`} aria-current={isCurrent ? "true" : undefined} aria-label={isCurrent ? playing ? `暂停 ${track.name}` : `播放 ${track.name}` : `播放 ${track.name}`} onClick={isCurrent ? toggle : () => selectFromQueue(trackIndex)}><QueueTrackCover track={track} playing={isCurrent && playing} /><span className="queue-track-info"><strong>{track.name}</strong><small>{track.artist || "未知歌手"}</small></span>{isCurrent && playing && <span className="playing-bars" aria-label="正在播放"><i /><i /><i /></span>}</button>;
              })}</div> : <p className="empty-queue">{normalizedQueueFilter ? "没有匹配的歌曲" : "播放列表为空"}</p>}
            </section></div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );

  const full = (
    <AnimatePresence>
      {fullscreen && (
        <motion.section
          key="music-fullscreen"
          className="fullscreen-player"
          role="dialog"
          aria-modal="true"
          aria-label="全屏音乐播放器"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={OVERLAY_TRANSITION}
        >
          <div className="fullscreen-background" style={backgroundStyle} aria-hidden="true" />
          <AnimateIcon asChild>
            <button type="button" className="exit-fullscreen" aria-label="退出全屏播放器" onClick={() => patch({ playerFullscreen: false })}>
              <MinimizeIcon size={22} />
            </button>
          </AnimateIcon>
          <div className="fullscreen-content"><header className="fullscreen-header"><h1>{displayName}</h1><p><span>歌手：{current?.artist || "未知歌手"}</span><span>来源：{musicServerLabels[musicConfig.server]}</span></p></header><div className="fullscreen-main"><div className="cover-area">{current?.cover ? <img src={current.cover} alt={`${displayName}封面`} loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : <div className="cover-placeholder"><MusicNoteIcon size={64} /></div>}</div><KaraokeLyrics lyrics={lyrics} audio={audio} artist={current?.artist} onSeek={seek} /></div></div>
          <footer className="fullscreen-controls">
            <AnimateIcon asChild><button type="button" aria-label="上一首" disabled={!ready} onClick={() => change(-1)}><SkipBackIcon size={22} /></button></AnimateIcon>
            <AnimateIcon asChild><button type="button" className="fullscreen-play" aria-label={playing ? "暂停" : "播放"} disabled={!ready} onClick={toggle}><PlaybackToggleIcon playing={playing} size={24} /></button></AnimateIcon>
            <AnimateIcon asChild><button type="button" aria-label="下一首" disabled={!ready} onClick={() => change(1)}><SkipForwardIcon size={22} /></button></AnimateIcon>
            <ConnectedPlayerSeekBar className="fullscreen-seek" showTime onSeek={seek} />
            <div className="volume-control fullscreen-volume"><AnimateIcon asChild><button type="button" aria-label={resolvedEffectiveVolume === 0 ? "恢复音量" : "静音"} onClick={toggleMute}>{volumeIcon}</button></AnimateIcon><div className="volume-popover"><VolumeSlider value={effectiveDisplayVolume} onPreview={previewVolume} onCommit={saveVolume} /></div></div>
            <AnimateIcon asChild><button type="button" aria-label={`播放模式：${currentMode.label}`} title={`播放模式：${currentMode.label}`} onClick={cycleMode}>{modeIcon}</button></AnimateIcon>
            <AnimateIcon asChild><button type="button" aria-label="打开播放列表" onClick={openPlaylist}><AudioLinesIcon size={21} /></button></AnimateIcon>
          </footer>
        </motion.section>
      )}
    </AnimatePresence>
  );

  return <>
    <FooterLyricSync lyrics={lyrics} trackName={current?.name} trackArtist={current?.artist} />
    <section className="music" aria-label="音乐播放器">
      <audio ref={audio} data-music-engine src={playbackUrl || undefined} preload="metadata" onLoadStart={handleLoadStart} onLoadedMetadata={handleDurationChange} onCanPlay={handleCanPlay} onTimeUpdate={handleTimeUpdate} onDurationChange={handleDurationChange} onPlay={handlePlay} onPlaying={handlePlaying} onPause={handlePause} onWaiting={handleWaiting} onEnded={handleEnded} onError={handlePlaybackError} />
      <AnimateIcon asChild><button type="button" className={`footer-player-button${footerShow ? " is-active" : ""}`} aria-pressed={footerShow} aria-label={footerShow ? "隐藏底栏歌词和进度" : "显示底栏歌词和进度"} onClick={() => patch({ footerPlayerShow: !footerShow })}><LyricsIcon size={16} /></button></AnimateIcon>
      <AnimateIcon asChild><button type="button" className="fullscreen-button" aria-label="打开全屏播放器" onClick={() => patch({ playerFullscreen: true })}><MaximizeIcon size={16} /></button></AnimateIcon>
      {current ? <CompactPlayerSurface onOpen={openPlaylist} onToggle={toggle} onChange={change} onSeek={seek} onToggleMute={toggleMute} onPreviewVolume={previewVolume} onSaveVolume={saveVolume} displayName={displayName} artist={current.artist} volume={effectiveDisplayVolume} effectiveVolume={resolvedEffectiveVolume} volumeIcon={volumeIcon} playing={playing} ready={ready} hideProgress={footerActive} /> : <div className="player-loading" aria-live="polite">{error || "播放器加载中…"}</div>}
    </section>
    {typeof document !== "undefined" && createPortal(<>{full}{queue}</>, document.body)}
  </>;
}

export default memo(Music);
