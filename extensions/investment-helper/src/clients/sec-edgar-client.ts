import { fetchJson, fetchText, SEC_EDGAR_BASE, SEC_EFTS_SEARCH_BASE } from "../config.js";

export type SecFilingResult = {
  entityName: string;
  ticker: string;
  cik: string;
  form: string;
  filingDate: string;
  periodOfReport: string;
  accessionNumber: string;
  description: string;
};

export type SecFilingText = {
  accessionNumber: string;
  entityName: string;
  form: string;
  filingDate: string;
  text: string;
  truncated: boolean;
  rawLength: number;
};

export async function searchSecFilings(params: {
  query: string;
  forms: string;
  dateFrom: string;
  dateTo: string;
  limit: number;
}): Promise<SecFilingResult[]> {
  const { query, forms, dateFrom, dateTo, limit } = params;
  const qs = new URLSearchParams({
    q: `"${query}"`,
    dateRange: "custom",
    startdt: dateFrom,
    enddt: dateTo,
    forms,
    "hits.hits._source.period_of_report": "*",
  });
  qs.set("hits.hits.total.value", "true");
  const url = `${SEC_EFTS_SEARCH_BASE}?${qs.toString()}`;
  const data = await fetchJson(url);

  const hits = (data?.hits as Record<string, unknown>) ?? {};
  const hitsArr = Array.isArray(hits?.hits) ? (hits.hits as Record<string, unknown>[]) : [];

  const results: SecFilingResult[] = [];
  for (const hit of hitsArr.slice(0, limit)) {
    const src = (hit?._source as Record<string, unknown>) ?? {};
    const accRaw = typeof src.accession_no === "string" ? src.accession_no : "";
    results.push({
      entityName: typeof src.entity_name === "string" ? src.entity_name : "",
      ticker: typeof src.ticker === "string" ? src.ticker : "",
      cik:
        typeof src.file_num === "string"
          ? src.file_num
          : typeof src.ciks === "string"
            ? src.ciks
            : "",
      form: typeof src.form_type === "string" ? src.form_type : "",
      filingDate: typeof src.file_date === "string" ? src.file_date : "",
      periodOfReport: typeof src.period_of_report === "string" ? src.period_of_report : "",
      accessionNumber: accRaw,
      description: typeof src.display_names === "string" ? src.display_names : "",
    });
  }
  return results;
}

/** Normalise accession number to dashes format: 0001234567-24-000001 */
function normaliseAccession(raw: string): string {
  const cleaned = raw.replace(/-/g, "");
  if (cleaned.length === 18) {
    return `${cleaned.slice(0, 10)}-${cleaned.slice(10, 12)}-${cleaned.slice(12)}`;
  }
  return raw;
}

/** Format accession number for URL path: 0001234567-24-000001 → 000123456724000001 */
function accessionToPath(acc: string): string {
  return acc.replace(/-/g, "");
}

export async function fetchSecFiling(params: {
  accessionNumber: string;
  maxChars: number;
}): Promise<SecFilingText> {
  const { maxChars } = params;
  const acc = normaliseAccession(params.accessionNumber);
  const accPath = accessionToPath(acc);
  // CIK is the first 10 digits of the accession number path
  const cik = accPath.slice(0, 10).replace(/^0+/, "");

  // Fetch the filing index to find the primary document
  const indexUrl = `${SEC_EDGAR_BASE}/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}&type=&dateb=&owner=include&count=1&search_text=`;
  const filingIndexUrl = `${SEC_EDGAR_BASE}/Archives/edgar/data/${cik}/${accPath}/${accPath}-index.htm`;

  let rawText = "";
  let entityName = "";
  let form = "";
  let filingDate = "";

  try {
    // Try the JSON index first
    const jsonIndexUrl = `${SEC_EDGAR_BASE}/Archives/edgar/data/${cik}/${accPath}/`;
    const indexText = await fetchText(jsonIndexUrl);
    // Extract primary .htm/.txt document link from the index listing
    const docMatch = indexText.match(/<a href="([^"]+\.(?:htm|txt))"[^>]*>/i);
    if (docMatch) {
      const docUrl = docMatch[1].startsWith("http")
        ? docMatch[1]
        : `${SEC_EDGAR_BASE}${docMatch[1]}`;
      rawText = await fetchText(docUrl);
    } else {
      rawText = await fetchText(filingIndexUrl);
    }
  } catch {
    // Fall back to the index page itself
    try {
      rawText = await fetchText(filingIndexUrl);
    } catch {
      rawText = `Unable to fetch filing ${acc}. Verify the accession number is correct.`;
    }
  }

  // Strip HTML tags for cleaner text
  const stripped = rawText
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s{3,}/g, "  ")
    .trim();

  const truncated = stripped.length > maxChars;
  const text = truncated ? stripped.slice(0, maxChars) + "\n\n[... truncated ...]" : stripped;

  // Extract metadata from the index page if possible
  const entityMatch = rawText.match(/Company Name:\s*<[^>]+>([^<]+)/i);
  entityName = entityMatch ? entityMatch[1].trim() : "";
  const formMatch = rawText.match(/Form Type:\s*<[^>]+>([^<]+)/i);
  form = formMatch ? formMatch[1].trim() : "";
  const dateMatch = rawText.match(/Filing Date:\s*<[^>]+>([^<]+)/i);
  filingDate = dateMatch ? dateMatch[1].trim() : "";

  void indexUrl; // unused but kept for clarity

  return {
    accessionNumber: acc,
    entityName,
    form,
    filingDate,
    text,
    truncated,
    rawLength: stripped.length,
  };
}
