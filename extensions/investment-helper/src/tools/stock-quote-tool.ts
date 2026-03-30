import { Type } from "@sinclair/typebox";
import {
  jsonResult,
  normalizeCacheKey,
  readCache,
  resolveCacheTtlMs,
  writeCache,
  wrapWebContent,
} from "openclaw/plugin-sdk/provider-web-search";
import { fetchStockQuote } from "../clients/yahoo-finance-client.js";
import { QUOTE_CACHE_TTL_MINUTES } from "../config.js";

const QUOTE_CACHE = new Map<
  string,
  { value: Record<string, unknown>; expiresAt: number; insertedAt: number }
>();

const StockQuoteSchema = Type.Object(
  {
    symbol: Type.String({
      description: 'Stock ticker symbol (e.g. "AAPL", "MSFT", "BTC-USD" for crypto).',
    }),
  },
  { additionalProperties: false },
);

export function createStockQuoteTool() {
  return {
    name: "get_stock_quote",
    label: "Get Stock Quote",
    description:
      "Fetch the latest price, volume, market cap, and 52-week range for a stock or crypto ticker using Yahoo Finance. Data is delayed ~15 minutes.",
    parameters: StockQuoteSchema,
    execute: async (_toolCallId: string, rawParams: Record<string, unknown>) => {
      const symbol =
        typeof rawParams.symbol === "string" ? rawParams.symbol.trim().toUpperCase() : "";
      if (!symbol) {
        throw new Error("get_stock_quote: symbol is required.");
      }

      const cacheKey = normalizeCacheKey(`quote:${symbol}`);
      const cached = readCache(QUOTE_CACHE, cacheKey);
      if (cached) return jsonResult({ ...cached.value, cached: true });

      const quote = await fetchStockQuote(symbol);

      const result: Record<string, unknown> = {
        symbol: quote.symbol,
        name: wrapWebContent(quote.shortName, "web_fetch"),
        currency: quote.currency,
        exchange: quote.exchange,
        price: quote.price,
        previousClose: quote.previousClose,
        changePercent: quote.changePercent,
        volume: quote.volume,
        marketCap: quote.marketCap,
        fiftyTwoWeekHigh: quote.fiftyTwoWeekHigh,
        fiftyTwoWeekLow: quote.fiftyTwoWeekLow,
        priceVs52wHigh:
          quote.fiftyTwoWeekHigh > 0
            ? Math.round(
                ((quote.price - quote.fiftyTwoWeekHigh) / quote.fiftyTwoWeekHigh) * 10000,
              ) / 100
            : null,
        priceVs52wLow:
          quote.fiftyTwoWeekLow > 0
            ? Math.round(((quote.price - quote.fiftyTwoWeekLow) / quote.fiftyTwoWeekLow) * 10000) /
              100
            : null,
        timestamp: quote.timestamp,
        source: "Yahoo Finance (delayed ~15min)",
      };

      writeCache(
        QUOTE_CACHE,
        cacheKey,
        result,
        resolveCacheTtlMs(undefined, QUOTE_CACHE_TTL_MINUTES),
      );
      return jsonResult(result);
    },
  };
}
