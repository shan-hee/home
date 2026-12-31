import { apiResponse, ApiError, errorResponse, getRequestId } from "../../lib/api";
import { requireOwnerSession } from "../../lib/auth";
import { fetchJson } from "../../lib/http";
import type { PagesContext } from "../../lib/types";

interface OpenMeteoGeocodeItem {
  id?: number;
  name?: string;
  admin1?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
}

interface OpenMeteoGeocodeResponse {
  results?: OpenMeteoGeocodeItem[];
}

export const onRequestGet = async (context: PagesContext) => {
  const requestId = getRequestId(context.request);
  try {
    await requireOwnerSession(context.request, context.env, context.waitUntil);
    const query = (new URL(context.request.url).searchParams.get("q") || "").trim();
    if (!query || query.length > 80) {
      throw new ApiError(400, "GEOCODE_QUERY_INVALID", "请输入要搜索的城市名称");
    }

    const params = new URLSearchParams({
      name: query,
      count: "8",
      language: "zh",
      format: "json",
    });
    const payload = await fetchJson<OpenMeteoGeocodeResponse>(
      `https://geocoding-api.open-meteo.com/v1/search?${params}`,
      {},
      6000,
    ).catch(() => {
      throw new ApiError(502, "GEOCODE_UPSTREAM_FAILED", "城市搜索服务暂时不可用");
    });

    const results = (payload.results || [])
      .filter((item) => (
        typeof item.name === "string"
        && typeof item.latitude === "number" && Number.isFinite(item.latitude)
        && typeof item.longitude === "number" && Number.isFinite(item.longitude)
      ))
      .map((item) => ({
        id: String(item.id ?? `${item.latitude},${item.longitude}`),
        city: item.name!.trim().slice(0, 80),
        region: [item.admin1, item.country].filter((part): part is string => Boolean(part?.trim())).join(" · "),
        latitude: Number(item.latitude!.toFixed(4)),
        longitude: Number(item.longitude!.toFixed(4)),
      }));

    return apiResponse({ results }, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
};
