import { Type } from "@sinclair/typebox";
import {
  jsonResult,
  normalizeCacheKey,
  readCache,
  resolveCacheTtlMs,
  wrapWebContent,
  writeCache,
} from "openclaw/plugin-sdk/provider-web-search";
import { fetchSecFiling } from "../clients/sec-edgar-client.js";
import { SEC_FILING_CACHE_TTL_MINUTES } from "../config.js";

const SEC_FILING_CACHE = new Map<
  string,
  { value: Record<string, unknown>; expiresAt: number; insertedAt: number }
>();

const DEFAULT_MAX_CHARS = 40_000;

const SecFilingSchema = Type.Object(
  {
    accessionNumber: Type.String({
      description:
        'SEC EDGAR accession number (e.g. "0001234567-24-000001"). Obtain from search_sec_filings.',
    }),
    maxChars: Type.Optional(
      Type.Number({
        description: `Maximum characters of filing text to return. Default: ${DEFAULT_MAX_CHARS}. Increase for full filings (may be very large).`,
        minimum: 1000,
      }),
    ),
  },
  { additionalProperties: false },
);

export function createSecFilingTool() {
  return {
    name: "get_sec_filing",
    label: "Get SEC Filing",
    description:
      "Fetch and extract the text of a specific SEC filing (10-K, 10-Q, 8-K, etc.) by accession number. Use search_sec_filings first to find accession numbers. Returns up to 40,000 characters by default.",
    parameters: SecFilingSchema,
    execute: async (_toolCallId: string, rawParams: Record<string, unknown>) => {
      const accessionNumber =
        typeof rawParams.accessionNumber === "string" ? rawParams.accessionNumber.trim() : "";
      if (!accessionNumber) {
        throw new Error("get_sec_filing: accessionNumber is required.");
      }
      const maxChars =
        typeof rawParams.maxChars === "number" && rawParams.maxChars > 0
          ? Math.floor(rawParams.maxChars)
          : DEFAULT_MAX_CHARS;

      const cacheKey = normalizeCacheKey(`sec-filing:${accessionNumber}:${maxChars}`);
      const cached = readCache(SEC_FILING_CACHE, cacheKey);
      if (cached) return jsonResult({ ...cached.value, cached: true });

      const filing = await fetchSecFiling({ accessionNumber, maxChars });

      const result: Record<string, unknown> = {
        accessionNumber: filing.accessionNumber,
        entityName: filing.entityName ? wrapWebContent(filing.entityName, "web_fetch") : "",
        form: filing.form,
        filingDate: filing.filingDate,
        rawLength: filing.rawLength,
        truncated: filing.truncated,
        text: wrapWebContent(filing.text, "web_fetch"),
        source: "SEC EDGAR",
      };

      writeCache(
        SEC_FILING_CACHE,
        cacheKey,
        result,
        resolveCacheTtlMs(undefined, SEC_FILING_CACHE_TTL_MINUTES),
      );
      return jsonResult(result);
    },
  };
}
