import { Type } from "@sinclair/typebox";
import {
  jsonResult,
  normalizeCacheKey,
  readCache,
  resolveCacheTtlMs,
  writeCache,
} from "openclaw/plugin-sdk/provider-web-search";
import { fetchHistoricalPrices } from "../clients/yahoo-finance-client.js";
import { HISTORICAL_CACHE_TTL_MINUTES } from "../config.js";

const HISTORICAL_CACHE = new Map<
  string,
  { value: Record<string, unknown>; expiresAt: number; insertedAt: number }
>();

const VALID_PERIODS = ["1mo", "3mo", "6mo", "1y", "2y", "5y", "10y"] as const;
const VALID_INTERVALS = ["1d", "1wk", "1mo"] as const;

const HistoricalPricesSchema = Type.Object(
  {
    symbol: Type.String({
      description: 'Stock ticker symbol (e.g. "AAPL", "SPY").',
    }),
    period: Type.Optional(
      Type.Unsafe<(typeof VALID_PERIODS)[number]>({
        type: "string",
        enum: [...VALID_PERIODS],
        description:
          'Historical period to fetch. Options: "1mo", "3mo", "6mo", "1y", "2y", "5y", "10y". Default: "2y".',
      }),
    ),
    interval: Type.Optional(
      Type.Unsafe<(typeof VALID_INTERVALS)[number]>({
        type: "string",
        enum: [...VALID_INTERVALS],
        description:
          'Bar interval. Options: "1d" (daily), "1wk" (weekly), "1mo" (monthly). Default: "1d".',
      }),
    ),
  },
  { additionalProperties: false },
);

export function createHistoricalPricesTool() {
  return {
    name: "get_historical_prices",
    label: "Get Historical Prices",
    description:
      "Fetch historical OHLCV (open, high, low, close, volume) price bars for a stock. Use this to analyze price history, compute returns, or feed into backtest_strategy.",
    parameters: HistoricalPricesSchema,
    execute: async (_toolCallId: string, rawParams: Record<string, unknown>) => {
      const symbol =
        typeof rawParams.symbol === "string" ? rawParams.symbol.trim().toUpperCase() : "";
      if (!symbol) {
        throw new Error("get_historical_prices: symbol is required.");
      }
      const period =
        typeof rawParams.period === "string" &&
        (VALID_PERIODS as readonly string[]).includes(rawParams.period)
          ? rawParams.period
          : "2y";
      const interval =
        typeof rawParams.interval === "string" &&
        (VALID_INTERVALS as readonly string[]).includes(rawParams.interval)
          ? rawParams.interval
          : "1d";

      const cacheKey = normalizeCacheKey(`historical:${symbol}:${period}:${interval}`);
      const cached = readCache(HISTORICAL_CACHE, cacheKey);
      if (cached) return jsonResult({ ...cached.value, cached: true });

      const bars = await fetchHistoricalPrices(symbol, period, interval);

      if (bars.length === 0) {
        throw new Error(`get_historical_prices: no data returned for ${symbol}.`);
      }

      const closes = bars.map((b) => b.close);
      const firstClose = closes[0];
      const lastClose = closes[closes.length - 1];
      const totalReturn = firstClose > 0 ? ((lastClose - firstClose) / firstClose) * 100 : 0;
      const peak = Math.max(...closes);
      const trough = Math.min(...closes);

      const result: Record<string, unknown> = {
        symbol,
        period,
        interval,
        barCount: bars.length,
        firstDate: bars[0].date,
        lastDate: bars[bars.length - 1].date,
        firstClose,
        lastClose,
        totalReturnPct: Math.round(totalReturn * 100) / 100,
        periodHigh: peak,
        periodLow: trough,
        bars,
        source: "Yahoo Finance",
      };

      writeCache(
        HISTORICAL_CACHE,
        cacheKey,
        result,
        resolveCacheTtlMs(undefined, HISTORICAL_CACHE_TTL_MINUTES),
      );
      return jsonResult(result);
    },
  };
}
