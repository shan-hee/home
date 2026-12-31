import { apiResponse, ApiError, errorResponse, getRequestId } from "../lib/api";
import { cacheCoordinate, cachedResponse } from "../lib/cache";
import { fetchJson } from "../lib/http";

interface CloudflareLocation {
  latitude?: string;
  longitude?: string;
  city?: string;
}

type PagesRequest = Request & { cf?: CloudflareLocation };
type PagesContext = {
  request: PagesRequest;
  env: { QWEATHER_API_KEY?: string };
  waitUntil?: (promise: Promise<unknown>) => void;
};

interface OpenMeteoResponse {
  current?: {
    temperature_2m?: number;
    apparent_temperature?: number;
    relative_humidity_2m?: number;
    weather_code?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
  };
  daily?: {
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
  };
}

interface MetNorwayResponse {
  properties?: {
    timeseries?: Array<{
      data?: {
        instant?: {
          details?: {
            air_temperature?: number;
            relative_humidity?: number;
            wind_speed?: number;
            wind_from_direction?: number;
          };
        };
        next_1_hours?: {
          summary?: {
            symbol_code?: string;
          };
        };
        next_6_hours?: {
          summary?: {
            symbol_code?: string;
          };
        };
      };
    }>;
  };
}

interface WeatherObservation {
  latitude: number;
  longitude: number;
  weather: string;
  temperature: number;
  feelsLike?: number;
  humidity?: number;
  tempMax?: number;
  tempMin?: number;
  winddirection: string;
  windpower: string;
  source: "open-meteo" | "met-norway";
  updatedAt: string;
}

const WEATHER_CACHE_CONTROL = "public, max-age=900, stale-while-revalidate=3600";

const weatherCodeMap: Record<number, string> = {
  0: "晴",
  1: "大部晴朗",
  2: "局部多云",
  3: "阴",
  45: "雾",
  48: "冻雾",
  51: "小毛毛雨",
  53: "毛毛雨",
  55: "大毛毛雨",
  56: "冻雨",
  57: "强冻雨",
  61: "小雨",
  63: "中雨",
  65: "大雨",
  66: "冻雨",
  67: "强冻雨",
  71: "小雪",
  73: "中雪",
  75: "大雪",
  77: "雪粒",
  80: "阵雨",
  81: "中阵雨",
  82: "强阵雨",
  85: "阵雪",
  86: "强阵雪",
  95: "雷雨",
  96: "雷雨伴有冰雹",
  99: "强雷雨伴有冰雹",
};

const metSymbolMap: Record<string, string> = {
  clearsky: "晴",
  fair: "晴间多云",
  partlycloudy: "局部多云",
  cloudy: "阴",
  fog: "雾",
  lightrain: "小雨",
  rain: "中雨",
  heavyrain: "大雨",
  lightsleet: "小雨夹雪",
  sleet: "雨夹雪",
  heavysleet: "大雨夹雪",
  lightsnow: "小雪",
  snow: "中雪",
  heavysnow: "大雪",
  lightrainshowers: "阵雨",
  rainshowers: "中阵雨",
  heavyrainshowers: "强阵雨",
  lightsleetshowers: "阵雨夹雪",
  sleetshowers: "阵雨夹雪",
  heavysleetshowers: "强阵雨夹雪",
  lightsnowshowers: "阵雪",
  snowshowers: "中阵雪",
  heavysnowshowers: "强阵雪",
  lightrainandthunder: "雷阵雨",
  rainandthunder: "雷雨",
  heavyrainandthunder: "强雷雨",
  lightrainshowersandthunder: "雷阵雨",
  rainshowersandthunder: "雷阵雨",
  heavyrainshowersandthunder: "强雷阵雨",
  lightsleetandthunder: "雨夹雪伴雷暴",
  sleetandthunder: "雨夹雪伴雷暴",
  heavysleetandthunder: "强雨夹雪伴雷暴",
  lightsleetshowersandthunder: "阵雨夹雪伴雷暴",
  sleetshowersandthunder: "阵雨夹雪伴雷暴",
  heavysleetshowersandthunder: "强阵雨夹雪伴雷暴",
  lightsnowandthunder: "雷雪",
  snowandthunder: "雷雪",
  heavysnowandthunder: "强雷雪",
  lightsnowshowersandthunder: "阵雪伴雷暴",
  snowshowersandthunder: "阵雪伴雷暴",
  heavysnowshowersandthunder: "强阵雪伴雷暴",
  thundershower: "雷雨",
};

const directionNames = ["北", "东北", "东", "东南", "南", "西南", "西", "西北"];

const toNumber = (value: unknown) => {
  if (value === null || value === undefined || (typeof value === "string" && value.trim() === "")) {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const getWindDirection = (degrees: number) => {
  const normalized = ((degrees % 360) + 360) % 360;
  return directionNames[Math.round(normalized / 45) % directionNames.length]!;
};

const getWindLevel = (speed: number) => {
  const thresholds = [0.3, 1.6, 3.4, 5.5, 8, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7];
  return Math.min(
    thresholds.reduce((level, threshold, index) => (speed >= threshold ? index + 1 : level), 0),
    12,
  ).toString();
};

const resolveLocation = (request: PagesRequest) => {
  const url = new URL(request.url);
  const latitude = toNumber(url.searchParams.get("latitude") || request.cf?.latitude);
  const longitude = toNumber(url.searchParams.get("longitude") || request.cf?.longitude);
  const city = (url.searchParams.get("city") || request.cf?.city || "IP 所在地").trim().slice(0, 80);

  if (latitude === null || longitude === null || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    throw new ApiError(400, "WEATHER_LOCATION_INVALID", "缺少有效的定位信息");
  }

  return { latitude, longitude, city };
};

const loadOpenMeteo = async (location: { latitude: number; longitude: number }): Promise<WeatherObservation> => {
  const params = new URLSearchParams({
    latitude: location.latitude.toFixed(4),
    longitude: location.longitude.toFixed(4),
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m",
    daily: "temperature_2m_max,temperature_2m_min",
    forecast_days: "1",
    wind_speed_unit: "ms",
    timezone: "auto",
  });
  const data = await fetchJson<OpenMeteoResponse>(`https://api.open-meteo.com/v1/forecast?${params}`);
  const current = data.current;
  const temperature = toNumber(current?.temperature_2m);
  const weatherCode = toNumber(current?.weather_code);
  const windSpeed = toNumber(current?.wind_speed_10m);
  const windDirection = toNumber(current?.wind_direction_10m);
  const feelsLike = toNumber(current?.apparent_temperature);
  const humidity = toNumber(current?.relative_humidity_2m);
  const tempMax = toNumber(data.daily?.temperature_2m_max?.[0]);
  const tempMin = toNumber(data.daily?.temperature_2m_min?.[0]);

  if (temperature === null || weatherCode === null || windSpeed === null || windDirection === null) {
    throw new Error("Open-Meteo 响应字段不完整");
  }

  return {
    latitude: location.latitude,
    longitude: location.longitude,
    weather: weatherCodeMap[weatherCode] || "未知天气",
    temperature: Math.round(temperature),
    ...(feelsLike !== null ? { feelsLike: Math.round(feelsLike) } : {}),
    ...(humidity !== null ? { humidity: Math.round(humidity) } : {}),
    ...(tempMax !== null ? { tempMax: Math.round(tempMax) } : {}),
    ...(tempMin !== null ? { tempMin: Math.round(tempMin) } : {}),
    winddirection: getWindDirection(windDirection),
    windpower: getWindLevel(windSpeed),
    source: "open-meteo",
    updatedAt: new Date().toISOString(),
  };
};

const loadMetNorway = async (location: { latitude: number; longitude: number }): Promise<WeatherObservation> => {
  const data = await fetchJson<MetNorwayResponse>(
    `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${location.latitude.toFixed(4)}&lon=${location.longitude.toFixed(4)}`,
    { headers: { "user-agent": "home-pages-functions/1.0 (+https://github.com/shan-hee/home)" } },
  );
  const point = data.properties?.timeseries?.[0];
  const details = point?.data?.instant?.details;
  const temperature = toNumber(details?.air_temperature);
  const humidity = toNumber(details?.relative_humidity);
  const windSpeed = toNumber(details?.wind_speed);
  const windDirection = toNumber(details?.wind_from_direction);
  const symbolCode = point?.data?.next_1_hours?.summary?.symbol_code
    || point?.data?.next_6_hours?.summary?.symbol_code;
  const symbol = symbolCode?.split("_")[0];

  if (temperature === null || windSpeed === null || windDirection === null || !symbol) {
    throw new Error("MET Norway 响应字段不完整");
  }

  return {
    latitude: location.latitude,
    longitude: location.longitude,
    weather: metSymbolMap[symbol] || "未知天气",
    temperature: Math.round(temperature),
    ...(humidity !== null ? { humidity: Math.round(humidity) } : {}),
    winddirection: getWindDirection(windDirection),
    windpower: getWindLevel(windSpeed),
    source: "met-norway",
    updatedAt: new Date().toISOString(),
  };
};

export const onRequestGet = async (context: PagesContext) => {
  const requestId = getRequestId(context.request);
  try {
    const location = resolveLocation(context.request);
    const cacheUrl = new URL(
      `/__edge-cache/weather-v4?latitude=${cacheCoordinate(location.latitude)}&longitude=${cacheCoordinate(location.longitude)}`,
      context.request.url,
    ).toString();
    const cached = await cachedResponse(cacheUrl, 900, context, async () => {
      let weather: WeatherObservation;
      try {
        weather = await loadOpenMeteo(location);
      } catch (error) {
        console.error("Open-Meteo 请求失败，尝试 MET Norway：", error);
        try {
          weather = await loadMetNorway(location);
        } catch (fallbackError) {
          console.error("MET Norway 请求失败：", fallbackError);
          throw new ApiError(503, "WEATHER_UNAVAILABLE", "天气服务暂时不可用");
        }
      }
      return apiResponse(weather, requestId, {}, WEATHER_CACHE_CONTROL);
    });
    const observation = await cached.json() as WeatherObservation;
    return apiResponse({
      ...observation,
      city: location.city,
      alertsConfigured: Boolean(context.env.QWEATHER_API_KEY?.trim()),
    }, requestId, {}, WEATHER_CACHE_CONTROL);
  } catch (error) {
    return errorResponse(error, requestId);
  }
};
