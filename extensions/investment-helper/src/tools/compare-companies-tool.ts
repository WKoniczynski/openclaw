import { Type } from "@sinclair/typebox";
import { jsonResult, wrapWebContent } from "openclaw/plugin-sdk/provider-web-search";
import { fetchCompanyFundamentals, fetchStockQuote } from "../clients/yahoo-finance-client.js";

const CompareSchema = Type.Object(
  {
    symbols: Type.Array(Type.String(), {
      description:
        'Array of stock ticker symbols to compare (2-10 tickers). E.g. ["AAPL", "MSFT", "GOOG"].',
      minItems: 2,
      maxItems: 10,
    }),
  },
  { additionalProperties: false },
);

function fmt(v: number | undefined | null, decimals = 2): string {
  if (v == null || !Number.isFinite(v)) return "N/A";
  return v.toFixed(decimals);
}

function fmtPct(v: string | undefined): string {
  return v ?? "N/A";
}

function fmtLarge(v: number | undefined | null): string {
  if (v == null || !Number.isFinite(v)) return "N/A";
  if (Math.abs(v) >= 1e12) return `$${(v / 1e12).toFixed(2)}T`;
  if (Math.abs(v) >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (Math.abs(v) >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  return `$${v.toFixed(0)}`;
}

type CompanyRow = {
  symbol: string;
  name: string;
  price: number;
  changePercent: number;
  marketCap: number | undefined;
  trailingPE: number | undefined;
  forwardPE: number | undefined;
  evToEbitda: number | undefined;
  evToRevenue: number | undefined;
  priceToBook: number | undefined;
  revenueTTM: number | undefined;
  revenueGrowth: string | undefined;
  grossMargin: string | undefined;
  operatingMargin: string | undefined;
  netMargin: string | undefined;
  roe: string | undefined;
  debtToEquity: number | undefined;
  freeCashflow: number | undefined;
  beta: number | undefined;
};

function buildMarkdownTable(rows: CompanyRow[]): string {
  const headers = [
    "Symbol",
    "Name",
    "Price",
    "Chg%",
    "Mkt Cap",
    "P/E",
    "Fwd P/E",
    "EV/EBITDA",
    "EV/Rev",
    "P/B",
    "Rev TTM",
    "Rev Grwth",
    "Gross Mgn",
    "Op Mgn",
    "Net Mgn",
    "ROE",
    "D/E",
    "FCF",
    "Beta",
  ];
  const divider = headers.map(() => "---").join(" | ");
  const headerRow = headers.join(" | ");

  const dataRows = rows.map((r) =>
    [
      r.symbol,
      r.name,
      `$${fmt(r.price)}`,
      `${fmt(r.changePercent)}%`,
      fmtLarge(r.marketCap),
      fmt(r.trailingPE),
      fmt(r.forwardPE),
      fmt(r.evToEbitda),
      fmt(r.evToRevenue),
      fmt(r.priceToBook),
      fmtLarge(r.revenueTTM),
      fmtPct(r.revenueGrowth),
      fmtPct(r.grossMargin),
      fmtPct(r.operatingMargin),
      fmtPct(r.netMargin),
      fmtPct(r.roe),
      fmt(r.debtToEquity),
      fmtLarge(r.freeCashflow),
      fmt(r.beta),
    ].join(" | "),
  );

  return [headerRow, divider, ...dataRows].join("\n");
}

export function createCompanyCompareTool() {
  return {
    name: "compare_companies",
    label: "Compare Companies",
    description:
      "Build a side-by-side comparable companies (comps) table for multiple tickers. Returns valuation multiples (P/E, EV/EBITDA, EV/Revenue, P/B), profitability (margins, ROE), growth, and balance sheet metrics for each company.",
    parameters: CompareSchema,
    execute: async (_toolCallId: string, rawParams: Record<string, unknown>) => {
      const rawSymbols = Array.isArray(rawParams.symbols) ? rawParams.symbols : [];
      const symbols = rawSymbols
        .map((s) => (typeof s === "string" ? s.trim().toUpperCase() : ""))
        .filter(Boolean)
        .slice(0, 10);

      if (symbols.length < 2) {
        throw new Error("compare_companies: provide at least 2 ticker symbols.");
      }

      // Fetch all quotes and fundamentals in parallel
      const [quotes, fundaments] = await Promise.all([
        Promise.allSettled(symbols.map((s) => fetchStockQuote(s))),
        Promise.allSettled(symbols.map((s) => fetchCompanyFundamentals(s))),
      ]);

      const rows: CompanyRow[] = symbols.map((symbol, i) => {
        const q = quotes[i].status === "fulfilled" ? quotes[i].value : null;
        const f = fundaments[i].status === "fulfilled" ? fundaments[i].value : null;

        return {
          symbol,
          name: q?.shortName ?? f?.shortName ?? symbol,
          price: q?.price ?? 0,
          changePercent: q?.changePercent ?? 0,
          marketCap: q?.marketCap,
          trailingPE: f?.trailingPE,
          forwardPE: f?.forwardPE,
          evToEbitda: f?.evToEbitda,
          evToRevenue: f?.evToRevenue,
          priceToBook: f?.priceToBook,
          revenueTTM: f?.reventtm,
          revenueGrowth: f ? `${((f.revenueGrowth ?? 0) * 100).toFixed(1)}%` : undefined,
          grossMargin: f ? `${((f.grossMargin ?? 0) * 100).toFixed(1)}%` : undefined,
          operatingMargin: f ? `${((f.operatingMargin ?? 0) * 100).toFixed(1)}%` : undefined,
          netMargin: f ? `${((f.profitMargin ?? 0) * 100).toFixed(1)}%` : undefined,
          roe: f ? `${((f.returnOnEquity ?? 0) * 100).toFixed(1)}%` : undefined,
          debtToEquity: f?.debtToEquity,
          freeCashflow: f?.freeCashflow,
          beta: f?.beta,
        };
      });

      const table = buildMarkdownTable(rows);

      const result: Record<string, unknown> = {
        symbols,
        count: rows.length,
        companies: rows.map((r) => ({
          ...r,
          name: wrapWebContent(r.name, "web_fetch"),
        })),
        markdownTable: table,
        source: "Yahoo Finance",
        note: "Data may be delayed ~15 minutes. N/A = not available for this ticker.",
      };

      return jsonResult(result);
    },
  };
}
