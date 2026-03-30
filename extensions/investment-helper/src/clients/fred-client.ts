import { fetchJson, FRED_API_BASE } from "../config.js";

export type FredObservation = {
  date: string;
  value: number | null;
};

export type FredSeriesResult = {
  seriesId: string;
  title: string;
  units: string;
  frequency: string;
  seasonalAdjustment: string;
  lastUpdated: string;
  observations: FredObservation[];
};

/** Well-known FRED series for quick reference. */
export const FRED_COMMON_SERIES: Record<string, string> = {
  DGS10: "10-Year Treasury Yield",
  DGS2: "2-Year Treasury Yield",
  FEDFUNDS: "Federal Funds Effective Rate",
  CPIAUCSL: "Consumer Price Index (CPI, All Urban Consumers)",
  CPILFESL: "Core CPI (excluding food & energy)",
  GDP: "Gross Domestic Product",
  GDPC1: "Real GDP",
  UNRATE: "Unemployment Rate",
  T10YIE: "10-Year Breakeven Inflation Rate",
  T10Y2Y: "10-Year minus 2-Year Treasury Spread (Yield Curve)",
  DCOILWTICO: "WTI Crude Oil Price",
  SP500: "S&P 500 Index",
  M2SL: "M2 Money Supply",
  MORTGAGE30US: "30-Year Fixed Mortgage Rate",
  BAMLH0A0HYM2: "High Yield OAS Spread",
};

export async function fetchFredSeries(params: {
  apiKey: string;
  seriesId: string;
  limit: number;
  startDate: string;
  endDate: string;
}): Promise<FredSeriesResult> {
  const { apiKey, seriesId, limit, startDate, endDate } = params;

  // Fetch series metadata
  const metaUrl = `${FRED_API_BASE}/series?series_id=${encodeURIComponent(seriesId)}&api_key=${encodeURIComponent(apiKey)}&file_type=json`;
  const metaData = await fetchJson(metaUrl);
  const seriesArr = Array.isArray(metaData?.seriess) ? metaData.seriess : [];
  const meta = (seriesArr[0] as Record<string, unknown>) ?? {};

  // Fetch observations
  const obsParams = new URLSearchParams({
    series_id: seriesId,
    api_key: apiKey,
    file_type: "json",
    limit: String(Math.min(limit, 1000)),
    sort_order: "desc",
  });
  if (startDate) obsParams.set("observation_start", startDate);
  if (endDate) obsParams.set("observation_end", endDate);

  const obsUrl = `${FRED_API_BASE}/series/observations?${obsParams.toString()}`;
  const obsData = await fetchJson(obsUrl);

  const rawObs = Array.isArray(obsData?.observations)
    ? (obsData.observations as Record<string, unknown>[])
    : [];

  const observations: FredObservation[] = rawObs
    .map((o) => ({
      date: typeof o.date === "string" ? o.date : "",
      value: o.value === "." ? null : typeof o.value === "string" ? parseFloat(o.value) : null,
    }))
    .filter((o) => o.date)
    .reverse(); // ascending order

  return {
    seriesId: seriesId.toUpperCase(),
    title:
      typeof meta.title === "string"
        ? meta.title
        : (FRED_COMMON_SERIES[seriesId.toUpperCase()] ?? seriesId),
    units: typeof meta.units === "string" ? meta.units : "",
    frequency: typeof meta.frequency === "string" ? meta.frequency : "",
    seasonalAdjustment:
      typeof meta.seasonal_adjustment === "string" ? meta.seasonal_adjustment : "",
    lastUpdated: typeof meta.last_updated === "string" ? meta.last_updated : "",
    observations,
  };
}
