import { useEffect, useMemo, useState } from "react";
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

export default function Weather() {
  const location = useSiteContentStore((state) => state.snapshot.sections.preferences.weatherLocation);
  const locationKey = location ? `${location.city}:${location.latitude}:${location.longitude}` : "auto";
  const [state, setState] = useState<WeatherState>({ key: "", weather: null, alerts: [], error: "" });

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
  const aria = useMemo(
    () => weather ? `${weather.city}，${weather.weather}，${weather.temperature} 摄氏度` : error || "天气数据获取失败",
    [error, weather],
  );

  return <div className="weather weather-widget"><div className="weather-summary" aria-label={aria}>
    {weather ? <><span>{weather.city}&nbsp;</span><span>{weather.weather}&nbsp;</span><span>{weather.temperature}℃</span><span className="sm-hidden">&nbsp;{weather.winddirection.endsWith("风") ? weather.winddirection : `${weather.winddirection}风`} {weather.windpower.endsWith("级") ? weather.windpower : `${weather.windpower}级`}</span>{alerts.length > 0 && <span className="alert-badge">{alerts.length} 条预警</span>}</> : <span>{loading ? "天气加载中…" : error || "天气数据获取失败"}</span>}
  </div></div>;
}
