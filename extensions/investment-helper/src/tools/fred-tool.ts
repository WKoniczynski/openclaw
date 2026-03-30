import { Type } from "@sinclair/typebox";
import type { OpenClawPluginApi } from "openclaw/plugin-sdk/plugin-runtime";
import {
  jsonResult,
  normalizeCacheKey,
  readCache,
  resolveCacheTtlMs,
  writeCache,
} from "openclaw/plugin-sdk/provider-web-search";
import { fetchFredSeries, FRED_COMMON_SERIES } from "../clients/fred-client.js";
import { FRED_CACHE_TTL_MINUTES, resolveFredApiKey } from "../config.js";

const FRED_CACHE = new Map<
  string,
  { value: Record<string, unknown>; expiresAt: number; insertedAt: number }
>();

const FredSchema = Type.Object(
  {
    seriesId: Type.String({
      description:
        'FRED series ID (e.g. "DGS10" for 10-yr Treasury yield, "FEDFUNDS" for fed funds rate, "CPIAUCSL" for CPI, "GDP" for GDP, "UNRATE" for unemployment). See commonSeries in the response for a reference list.',
    }),
    limit: Type.Optional(
      Type.Number({
        description: "Number of most-recent observations to return (1-200). Default: 24.",
        minimum: 1,
        maximum: 200,
      }),
    ),
    startDate: Type.Optional(
      Type.String({
        description: "Start date in YYYY-MM-DD format.",
      }),
    ),
    endDate: Type.Optional(
      Type.String({
        description: "End date in YYYY-MM-DD format.",
      }),
    ),
  },
  { additionalProperties: false },
);

export function createFredTool(api: OpenClawPluginApi) {
  return {
    name: "get_economic_indicators",
    label: "Get Economic Indicators",
    description:
      "Fetch economic data from the Federal Reserve Bank of St. Louis (FRED): interest rates, inflation (CPI), GDP, unemployment, yield curve, and more. Requires a free FRED API key configured as FRED_API_KEY.",
    parameters: FredSchema,
    execute: async (_toolCallId: string, rawParams: Record<string, unknown>) => {
      const apiKey = resolveFredApiKey(api.config);
      if (!apiKey) {
        throw new Error(
          "get_economic_indicators requires a FRED API key. Get a free key at https://fred.stlouisfed.org/docs/api/api_key.html and set FRED_API_KEY in the gateway environment or configure plugins.entries.investment-helper.config.fredApiKey.",
        );
      }

      const seriesId =
        typeof rawParams.seriesId === "string" ? rawParams.seriesId.trim().toUpperCase() : "";
      if (!seriesId) {
        throw new Error("get_economic_indicators: seriesId is required.");
      }
      const rawLimit = typeof rawParams.limit === "number" ? rawParams.limit : 24;
      const limit = Math.max(1, Math.min(200, Math.floor(rawLimit)));
      const startDate = typeof rawParams.startDate === "string" ? rawParams.startDate.trim() : "";
      const endDate = typeof rawParams.endDate === "string" ? rawParams.endDate.trim() : "";

      const cacheKey = normalizeCacheKey(`fred:${seriesId}:${limit}:${startDate}:${endDate}`);
      const cached = readCache(FRED_CACHE, cacheKey);
      if (cached) return jsonResult({ ...cached.value, cached: true });

      const series = await fetchFredSeries({ apiKey, seriesId, limit, startDate, endDate });

      const latestObs = series.observations.filter((o) => o.value !== null).slice(-1)[0];

      const result: Record<string, unknown> = {
        seriesId: series.seriesId,
        title: series.title,
        units: series.units,
        frequency: series.frequency,
        seasonalAdjustment: series.seasonalAdjustment,
        lastUpdated: series.lastUpdated,
        latestValue: latestObs?.value,
        latestDate: latestObs?.date,
        observationCount: series.observations.length,
        observations: series.observations,
        commonSeries: FRED_COMMON_SERIES,
        source: "Federal Reserve Bank of St. Louis (FRED)",
      };

      writeCache(
        FRED_CACHE,
        cacheKey,
        result,
        resolveCacheTtlMs(undefined, FRED_CACHE_TTL_MINUTES),
      );
      return jsonResult(result);
    },
  };
}
