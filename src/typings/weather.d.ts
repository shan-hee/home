export interface WeatherApiResponse {
  city: string;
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
  alertsConfigured: boolean;
}

export interface WeatherAlert {
  id: string;
  title: string;
  type: string;
  level: string;
  text: string;
  startAt: string | null;
  endAt: string | null;
}

export interface WeatherAlertsResponse {
  alerts: WeatherAlert[];
  configured: boolean;
}
