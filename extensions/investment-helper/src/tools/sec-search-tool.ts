import { Type } from "@sinclair/typebox";
import {
  jsonResult,
  normalizeCacheKey,
  readCache,
  resolveCacheTtlMs,
  writeCache,
  wrapWebContent,
} from "openclaw/plugin-sdk/provider-web-search";
import { searchSecFilings } from "../clients/sec-edgar-client.js";
import { SEC_SEARCH_CACHE_TTL_MINUTES } from "../config.js";

const SEC_SEARCH_CACHE = new Map<
  string,
  { value: Record<string, unknown>; expiresAt: number; insertedAt: number }
>();

const SecSearchSchema = Type.Object(
  {
    query: Type.String({
      description: 'Company name or ticker to search for (e.g. "Apple Inc" or "AAPL").',
    }),
    forms: Type.Optional(
      Type.String({
        description:
          'Comma-separated SEC form types to filter by. Default: "10-K,10-Q". Other options: "8-K", "DEF 14A" (proxy), "S-1".',
      }),
    ),
    dateFrom: Type.Optional(
      Type.String({
        description: "Start date in YYYY-MM-DD format. Default: 2 years ago.",
      }),
    ),
    dateTo: Type.Optional(
      Type.String({
        description: "End date in YYYY-MM-DD format. Default: today.",
      }),
    ),
    limit: Type.Optional(
      Type.Number({
        description: "Maximum number of results to return (1-20). Default: 10.",
        minimum: 1,
        maximum: 20,
      }),
    ),
  },
  { additionalProperties: false },
);

export function createSecSearchTool() {
  return {
    name: "search_sec_filings",
    label: "Search SEC Filings",
    description:
      "Search SEC EDGAR for company filings (10-K annual reports, 10-Q quarterly reports, 8-K current events, proxy statements). Returns accession numbers you can use with get_sec_filing to read the full text.",
    parameters: SecSearchSchema,
    execute: async (_toolCallId: string, rawParams: Record<string, unknown>) => {
      const query = typeof rawParams.query === "string" ? rawParams.query.trim() : "";
      if (!query) {
        throw new Error("search_sec_filings: query is required.");
      }
      const forms = typeof rawParams.forms === "string" ? rawParams.forms.trim() : "10-K,10-Q";
      const today = new Date().toISOString().slice(0, 10);
      const twoYearsAgo = new Date(Date.now() - 2 * 365 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
      const dateFrom =
        typeof rawParams.dateFrom === "string" ? rawParams.dateFrom.trim() : twoYearsAgo;
      const dateTo = typeof rawParams.dateTo === "string" ? rawParams.dateTo.trim() : today;
      const rawLimit = typeof rawParams.limit === "number" ? rawParams.limit : 10;
      const limit = Math.max(1, Math.min(20, Math.floor(rawLimit)));

      const cacheKey = normalizeCacheKey(
        `sec-search:${query}:${forms}:${dateFrom}:${dateTo}:${limit}`,
      );
      const cached = readCache(SEC_SEARCH_CACHE, cacheKey);
      if (cached) return jsonResult({ ...cached.value, cached: true });

      const filings = await searchSecFilings({ query, forms, dateFrom, dateTo, limit });

      const result: Record<string, unknown> = {
        query,
        forms,
        dateFrom,
        dateTo,
        count: filings.length,
        filings: filings.map((f) => ({
          entityName: wrapWebContent(f.entityName, "web_fetch"),
          ticker: f.ticker,
          form: f.form,
          filingDate: f.filingDate,
          periodOfReport: f.periodOfReport,
          accessionNumber: f.accessionNumber,
          description: f.description ? wrapWebContent(f.description, "web_fetch") : "",
        })),
        tip: "Use get_sec_filing with an accessionNumber to read the full filing text.",
        source: "SEC EDGAR",
      };

      writeCache(
        SEC_SEARCH_CACHE,
        cacheKey,
        result,
        resolveCacheTtlMs(undefined, SEC_SEARCH_CACHE_TTL_MINUTES),
      );
      return jsonResult(result);
    },
  };
}
