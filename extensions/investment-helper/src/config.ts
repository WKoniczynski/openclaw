import type { OpenClawConfig } from "openclaw/plugin-sdk/config-runtime";

export const DEFAULT_TIMEOUT_MS = 10_000;
export const QUOTE_CACHE_TTL_MINUTES = 5;
export const FUNDAMENTALS_CACHE_TTL_MINUTES = 60;
export const HISTORICAL_CACHE_TTL_MINUTES = 30;
export const FRED_CACHE_TTL_MINUTES = 60;
export const SEC_FILING_CACHE_TTL_MINUTES = 1440; // 24 hours
export const SEC_SEARCH_CACHE_TTL_MINUTES = 60;

// Yahoo Finance public endpoints — no API key required
export const YAHOO_CHART_BASE = "https://query1.finance.yahoo.com/v8/finance/chart";
export const YAHOO_QUOTE_SUMMARY_BASE = "https://query1.finance.yahoo.com/v10/finance/quoteSummary";

// SEC EDGAR public endpoints — no API key required
export const SEC_EFTS_SEARCH_BASE = "https://efts.sec.gov/LATEST/search-index";
export const SEC_EDGAR_BASE = "https://www.sec.gov";
export const SEC_DATA_BASE = "https://data.sec.gov";

// FRED API endpoint — FRED_API_KEY required
export const FRED_API_BASE = "https://api.stlouisfed.org/fred";

export function resolveFredApiKey(cfg: OpenClawConfig | undefined): string | undefined {
  const fromConfig = (cfg as Record<string, unknown> | undefined)?.fredApiKey;
  if (typeof fromConfig === "string" && fromConfig.trim()) {
    return fromConfig.trim();
  }
  const fromEnv = process.env["FRED_API_KEY"];
  if (typeof fromEnv === "string" && fromEnv.trim()) {
    return fromEnv.trim();
  }
  return undefined;
}

/** Perform a GET request to a public financial data API with timeout. */
export async function fetchJson(
  url: string,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; OpenClaw-InvestmentHelper/1.0; +https://openclaw.ai)",
        Accept: "application/json",
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${url}`);
    }
    return (await res.json()) as Record<string, unknown>;
  } finally {
    clearTimeout(timer);
  }
}

/** Fetch plain text content (for SEC filing documents). */
export async function fetchText(url: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; OpenClaw-InvestmentHelper/1.0; +https://openclaw.ai)",
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${url}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}
