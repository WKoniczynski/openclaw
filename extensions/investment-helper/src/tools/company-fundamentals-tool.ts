import { Type } from "@sinclair/typebox";
import {
  jsonResult,
  normalizeCacheKey,
  readCache,
  resolveCacheTtlMs,
  writeCache,
  wrapWebContent,
} from "openclaw/plugin-sdk/provider-web-search";
import { fetchCompanyFundamentals } from "../clients/yahoo-finance-client.js";
import { FUNDAMENTALS_CACHE_TTL_MINUTES } from "../config.js";

const FUNDAMENTALS_CACHE = new Map<
  string,
  { value: Record<string, unknown>; expiresAt: number; insertedAt: number }
>();

const FundamentalsSchema = Type.Object(
  {
    symbol: Type.String({
      description: 'Stock ticker symbol (e.g. "AAPL", "MSFT").',
    }),
  },
  { additionalProperties: false },
);

function pct(v: number | undefined): string | undefined {
  if (v == null) return undefined;
  return `${(v * 100).toFixed(2)}%`;
}

export function createCompanyFundamentalsTool() {
  return {
    name: "get_company_fundamentals",
    label: "Get Company Fundamentals",
    description:
      "Fetch key financial metrics for a company: P/E ratio, EV/EBITDA, EV/Revenue, revenue (TTM), margins, growth, ROE, debt/equity, and free cash flow. Useful for valuation and financial health analysis.",
    parameters: FundamentalsSchema,
    execute: async (_toolCallId: string, rawParams: Record<string, unknown>) => {
      const symbol =
        typeof rawParams.symbol === "string" ? rawParams.symbol.trim().toUpperCase() : "";
      if (!symbol) {
        throw new Error("get_company_fundamentals: symbol is required.");
      }

      const cacheKey = normalizeCacheKey(`fundamentals:${symbol}`);
      const cached = readCache(FUNDAMENTALS_CACHE, cacheKey);
      if (cached) return jsonResult({ ...cached.value, cached: true });

      const f = await fetchCompanyFundamentals(symbol);

      const result: Record<string, unknown> = {
        symbol: f.symbol,
        name: f.shortName ? wrapWebContent(f.shortName, "web_fetch") : undefined,
        // Valuation multiples
        valuation: {
          trailingPE: f.trailingPE,
          forwardPE: f.forwardPE,
          priceToBook: f.priceToBook,
          priceToSales: f.priceToSales,
          enterpriseValue: f.enterpriseValue,
          evToRevenue: f.evToRevenue,
          evToEbitda: f.evToEbitda,
          beta: f.beta,
        },
        // Income & growth
        income: {
          revenueTTM: f.reventtm,
          revenueGrowthYoY: pct(f.revenueGrowth),
          grossMargin: pct(f.grossMargin),
          operatingMargin: pct(f.operatingMargin),
          netMargin: pct(f.profitMargin),
        },
        // Returns & efficiency
        returns: {
          returnOnEquity: pct(f.returnOnEquity),
          returnOnAssets: pct(f.returnOnAssets),
          freeCashflow: f.freeCashflow,
        },
        // Balance sheet
        balanceSheet: {
          totalDebt: f.totalDebt,
          debtToEquity: f.debtToEquity,
          currentRatio: f.currentRatio,
        },
        // Dividends
        dividends: {
          dividendYield: pct(f.dividendYield),
          payoutRatio: pct(f.payoutRatio),
        },
        source: "Yahoo Finance",
      };

      writeCache(
        FUNDAMENTALS_CACHE,
        cacheKey,
        result,
        resolveCacheTtlMs(undefined, FUNDAMENTALS_CACHE_TTL_MINUTES),
      );
      return jsonResult(result);
    },
  };
}
