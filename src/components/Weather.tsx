import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { AnimateIcon, BellIcon, XIcon } from "@/components/icons";
import { POPOVER_TRANSITION } from "@/components/motion/presets";
import { useSiteContentStore } from "@/stores/siteContent";
import type { WeatherAlertsResponse, WeatherAlert, WeatherApiResponse } from "@/typings/weather";
import "@/components/Weather.scss";

const isWeatherApiResponse = (value: unknown): value is WeatherApiResponse => {
  if (!value || typeof value !== "object") return false;
  const weather = value as Record<string, unknown>;
  return typeof weather.city === "string" && typeof weather.latitude === "number" && Number.isFinite(weather.latitude)
    && typeof weather.longitude === "number" && Number.isFinite(weather.longitude) && typeof weather.weather === "string"
    && typeof weather.temperature === "number" && Number.isFinite(weather.temperature) && typeof weather.winddirection === "string"
    && typeof weather.windpower === "string" && (weather.source === "open-meteo" || weather.source === "met-norway")
    && typeof weather.updatedAt === "string" && typeof weather.alertsConfigured === "boolean";
};

interface WeatherState {
  key: string;
  weather: WeatherApiResponse | null;
  alerts: WeatherAlert[];
  error: string;
}

interface PopoverPosition {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
}

const formatAlertTime = (value: string | null) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(date);
};

const alertToneClass = (level: string) => {
  const lower = level.toLowerCase();
  if (lower.includes("red") || lower.includes("红")) return "is-red";
  if (lower.includes("orange") || lower.includes("橙")) return "is-orange";
  if (lower.includes("yellow") || lower.includes("黄")) return "is-yellow";
  return "is-blue";
};

export default function Weather() {
  const location = useSiteContentStore((state) => state.snapshot.sections.preferences.weatherLocation);
  const locationKey = location ? `${location.city}:${location.latitude}:${location.longitude}` : "auto";
  const [state, setState] = useState<WeatherState>({ key: "", weather: null, alerts: [], error: "" });
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<PopoverPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLElement>(null);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const gap = 10;
    const width = Math.min(340, window.innerWidth - 24);
    const left = Math.min(Math.max(12, rect.left + rect.width / 2 - width / 2), window.innerWidth - 12 - width);
    const roomBelow = window.innerHeight - rect.bottom - gap;
    const roomAbove = rect.top - gap;
    if (roomBelow < 240 && roomAbove > roomBelow) {
      setPosition({ left, width, bottom: window.innerHeight - rect.top + gap });
    } else {
      setPosition({ left, width, top: rect.bottom + gap });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (location) {
      params.set("latitude", String(location.latitude));
      params.set("longitude", String(location.longitude));
      params.set("city", location.city);
    }

    const load = async () => {
      try {
        const response = await fetch(`/api/weather${params.size ? `?${params}` : ""}`, {
          headers: { accept: "application/json" },
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const payload: unknown = await response.json();
        if (!isWeatherApiResponse(payload)) throw new Error();
        if (controller.signal.aborted) return;

        setState({ key: locationKey, weather: payload, alerts: [], error: "" });
        if (!payload.alertsConfigured) return;

        const alertParams = new URLSearchParams({
          latitude: String(payload.latitude),
          longitude: String(payload.longitude),
        });
        const alertResponse = await fetch(`/api/alerts?${alertParams}`, {
          headers: { accept: "application/json" },
          signal: controller.signal,
        }).catch(() => null);
        if (!alertResponse?.ok || controller.signal.aborted) return;
        const alertPayload = await alertResponse.json().catch(() => ({})) as WeatherAlertsResponse;
        if (!controller.signal.aborted && Array.isArray(alertPayload.alerts)) {
          setState({ key: locationKey, weather: payload, alerts: alertPayload.alerts, error: "" });
        }
      } catch {
        if (!controller.signal.aborted) {
          setState({ key: locationKey, weather: null, alerts: [], error: "天气数据暂时不可用" });
        }
      }
    };

    void load();
    return () => controller.abort();
  }, [location, locationKey]);

  const loading = state.key !== locationKey;
  const weather = loading ? null : state.weather;
  const alerts = loading ? [] : state.alerts;
  const error = loading ? "" : state.error;
  const isOpen = open && Boolean(weather);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!triggerRef.current?.contains(target) && !popoverRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", updatePosition);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", updatePosition);
    };
  }, [isOpen, updatePosition]);

  const aria = useMemo(
    () => weather ? `${weather.city}，${weather.weather}，${weather.temperature} 摄氏度，点击查看天气详情` : error || "天气数据获取失败",
    [error, weather],
  );

  const togglePopover = () => {
    if (!weather) return;
    if (!open) updatePosition();
    setOpen((value) => !value);
  };

  const windText = weather
    ? `${weather.winddirection.endsWith("风") ? weather.winddirection : `${weather.winddirection}风`} ${weather.windpower.endsWith("级") ? weather.windpower : `${weather.windpower}级`}`
    : "";

  return <div className="weather weather-widget">
    {weather ? (
      <button
        ref={triggerRef}
        type="button"
        className="weather-summary is-interactive"
        aria-expanded={isOpen}
        aria-label={aria}
        title="查看天气与预警详情"
        onClick={togglePopover}
      >
        <span>{weather.city}&nbsp;</span>
        <span>{weather.weather}&nbsp;</span>
        <span>{weather.temperature}℃</span>
        <span className="sm-hidden">&nbsp;{windText}</span>
        {alerts.length > 0 && <span className="alert-badge">{alerts.length} 条预警</span>}
      </button>
    ) : (
      <div className="weather-summary" aria-label={aria}>
        <span>{loading ? "天气加载中…" : error || "天气数据获取失败"}</span>
      </div>
    )}
    {createPortal(
      <AnimatePresence>
        {isOpen && weather && position && (
          <motion.section
            ref={popoverRef}
            key="weather-popover"
            className="weather-popover cards"
            role="dialog"
            aria-label="天气详情"
            style={position}
            initial={{ opacity: 0, scale: 0.96, y: position.bottom !== undefined ? 6 : -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: position.bottom !== undefined ? 4 : -4 }}
            transition={POPOVER_TRANSITION}
          >
            <header className="weather-popover-header">
              <div>
                <strong>{weather.city}</strong>
                <small>{weather.weather} · {weather.temperature}℃</small>
              </div>
              <AnimateIcon asChild>
                <button type="button" aria-label="关闭天气详情" onClick={() => setOpen(false)}>
                  <XIcon size={16} />
                </button>
              </AnimateIcon>
            </header>
            <dl className="weather-metrics">
              {weather.feelsLike !== undefined && <div><dt>体感</dt><dd>{weather.feelsLike}℃</dd></div>}
              {weather.humidity !== undefined && <div><dt>湿度</dt><dd>{weather.humidity}%</dd></div>}
              {weather.tempMin !== undefined && weather.tempMax !== undefined && <div><dt>今日温差</dt><dd>{weather.tempMin}℃ ~ {weather.tempMax}℃</dd></div>}
              <div><dt>风力</dt><dd>{windText}</dd></div>
            </dl>
            {alerts.length > 0 && (
              <div className="weather-alerts-list">
                <h4><BellIcon size={14} animateOnHover /> 天气预警 ({alerts.length})</h4>
                {alerts.map((alert) => (
                  <article key={alert.id} className={`weather-alert-card ${alertToneClass(alert.level)}`}>
                    <header>
                      <strong>{alert.title}</strong>
                      {alert.level && <span className="alert-level">{alert.level}</span>}
                    </header>
                    {(alert.startAt || alert.endAt) && (
                      <small>{formatAlertTime(alert.startAt)}{alert.endAt ? ` 至 ${formatAlertTime(alert.endAt)}` : ""}</small>
                    )}
                    {alert.text && <p>{alert.text}</p>}
                  </article>
                ))}
              </div>
            )}
          </motion.section>
        )}
      </AnimatePresence>,
      document.body,
    )}
  </div>;
}
