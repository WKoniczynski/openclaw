import { fetchJson, YAHOO_CHART_BASE, YAHOO_QUOTE_SUMMARY_BASE } from "../config.js";

export type StockQuote = {
  symbol: string;
  shortName: string;
  currency: string;
  exchange: string;
  price: number;
  previousClose: number;
  changePercent: number;
  volume: number;
  marketCap: number | undefined;
  fiftyTwoWeekHigh: number;
  fiftyTwoWeekLow: number;
  timestamp: string;
};

export type CompanyFundamentals = {
  symbol: string;
  shortName: string;
  // Valuation
  trailingPE: number | undefined;
  forwardPE: number | undefined;
  priceToBook: number | undefined;
  priceToSales: number | undefined;
  enterpriseValue: number | undefined;
  evToRevenue: number | undefined;
  evToEbitda: number | undefined;
  // Growth & profitability
  revenueGrowth: number | undefined;
  reventtm: number | undefined;
  grossMargin: number | undefined;
  operatingMargin: number | undefined;
  profitMargin: number | undefined;
  returnOnEquity: number | undefined;
  returnOnAssets: number | undefined;
  // Balance sheet / liquidity
  totalDebt: number | undefined;
  debtToEquity: number | undefined;
  currentRatio: number | undefined;
  freeCashflow: number | undefined;
  // Other
  beta: number | undefined;
  dividendYield: number | undefined;
  payoutRatio: number | undefined;
};

export type HistoricalPriceBar = {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  adjClose: number;
  volume: number;
};

function safeNum(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  return undefined;
}

function safeStr(v: unknown): string {
  return typeof v === "string" ? v : "";
}

export async function fetchStockQuote(symbol: string): Promise<StockQuote> {
  const upper = symbol.toUpperCase();
  const url = `${YAHOO_CHART_BASE}/${encodeURIComponent(upper)}?interval=1d&range=1d`;
  const data = await fetchJson(url);

  const result = (data as Record<string, unknown>)?.chart as Record<string, unknown> | undefined;
  const resultArr = Array.isArray(result?.result) ? result.result : [];
  const quote = (resultArr[0] as Record<string, unknown> | undefined) ?? {};
  const meta = (quote?.meta as Record<string, unknown>) ?? {};
  const indicators = (quote?.indicators as Record<string, unknown>) ?? {};
  const quoteBlock = Array.isArray(indicators?.quote)
    ? ((indicators.quote[0] as Record<string, unknown>) ?? {})
    : {};

  const prevClose =
    safeNum(meta?.chartPreviousClose) ??
    safeNum(meta?.previousClose) ??
    safeNum(meta?.regularMarketPreviousClose) ??
    0;
  const price = safeNum(meta?.regularMarketPrice) ?? safeNum(meta?.currentPrice) ?? 0;
  const chg = prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : 0;

  const volumes = Array.isArray(quoteBlock?.volume) ? quoteBlock.volume : [];
  const lastVol = volumes.length > 0 ? (safeNum(volumes[volumes.length - 1]) ?? 0) : 0;

  return {
    symbol: upper,
    shortName: safeStr(meta?.shortName ?? meta?.longName),
    currency: safeStr(meta?.currency),
    exchange: safeStr(meta?.fullExchangeName ?? meta?.exchangeName),
    price,
    previousClose: prevClose,
    changePercent: Math.round(chg * 100) / 100,
    volume: lastVol,
    marketCap: safeNum(meta?.marketCap),
    fiftyTwoWeekHigh: safeNum(meta?.fiftyTwoWeekHigh) ?? 0,
    fiftyTwoWeekLow: safeNum(meta?.fiftyTwoWeekLow) ?? 0,
    timestamp: new Date().toISOString(),
  };
}

export async function fetchCompanyFundamentals(symbol: string): Promise<CompanyFundamentals> {
  const upper = symbol.toUpperCase();
  const modules = "financialData,defaultKeyStatistics,summaryDetail";
  const url = `${YAHOO_QUOTE_SUMMARY_BASE}/${encodeURIComponent(upper)}?modules=${modules}`;
  const data = await fetchJson(url);

  const summary = (data?.quoteSummary as Record<string, unknown>) ?? {};
  const resultArr = Array.isArray(summary?.result) ? summary.result : [];
  const res = (resultArr[0] as Record<string, unknown>) ?? {};

  const fin = (res?.financialData as Record<string, unknown>) ?? {};
  const stats = (res?.defaultKeyStatistics as Record<string, unknown>) ?? {};
  const detail = (res?.summaryDetail as Record<string, unknown>) ?? {};

  function rawVal(obj: Record<string, unknown>, key: string): number | undefined {
    const v = obj[key];
    if (v && typeof v === "object") {
      return safeNum((v as Record<string, unknown>).raw);
    }
    return safeNum(v);
  }

  return {
    symbol: upper,
    shortName: safeStr(stats?.shortName ?? fin?.companyName),
    trailingPE: rawVal(detail, "trailingPE") ?? rawVal(stats, "trailingPE"),
    forwardPE: rawVal(detail, "forwardPE") ?? rawVal(stats, "forwardPE"),
    priceToBook: rawVal(stats, "priceToBook"),
    priceToSales: rawVal(stats, "priceToSalesTrailing12Months"),
    enterpriseValue: rawVal(stats, "enterpriseValue"),
    evToRevenue: rawVal(stats, "enterpriseToRevenue"),
    evToEbitda: rawVal(stats, "enterpriseToEbitda"),
    revenueGrowth: rawVal(fin, "revenueGrowth"),
    reventtm: rawVal(fin, "totalRevenue"),
    grossMargin: rawVal(fin, "grossMargins"),
    operatingMargin: rawVal(fin, "operatingMargins"),
    profitMargin: rawVal(fin, "profitMargins"),
    returnOnEquity: rawVal(fin, "returnOnEquity"),
    returnOnAssets: rawVal(fin, "returnOnAssets"),
    totalDebt: rawVal(fin, "totalDebt"),
    debtToEquity: rawVal(fin, "debtToEquity"),
    currentRatio: rawVal(fin, "currentRatio"),
    freeCashflow: rawVal(fin, "freeCashflow"),
    beta: rawVal(stats, "beta"),
    dividendYield: rawVal(detail, "dividendYield") ?? rawVal(stats, "dividendYield"),
    payoutRatio: rawVal(detail, "payoutRatio"),
  };
}

export async function fetchHistoricalPrices(
  symbol: string,
  period: string,
  interval: string,
): Promise<HistoricalPriceBar[]> {
  const upper = symbol.toUpperCase();
  const url = `${YAHOO_CHART_BASE}/${encodeURIComponent(upper)}?interval=${encodeURIComponent(interval)}&range=${encodeURIComponent(period)}`;
  const data = await fetchJson(url);

  const result = (data?.chart as Record<string, unknown>)?.result;
  const resultArr = Array.isArray(result) ? result : [];
  const quote = (resultArr[0] as Record<string, unknown>) ?? {};

  const timestamps: number[] = Array.isArray(quote.timestamp) ? (quote.timestamp as number[]) : [];
  const indicators = (quote.indicators as Record<string, unknown>) ?? {};
  const quoteBlock =
    Array.isArray(indicators.quote) && indicators.quote.length > 0
      ? ((indicators.quote[0] as Record<string, unknown>) ?? {})
      : {};
  const adjCloseBlock =
    Array.isArray(indicators.adjclose) && indicators.adjclose.length > 0
      ? ((indicators.adjclose[0] as Record<string, unknown>) ?? {})
      : {};

  const opens: (number | null)[] = Array.isArray(quoteBlock.open)
    ? (quoteBlock.open as (number | null)[])
    : [];
  const highs: (number | null)[] = Array.isArray(quoteBlock.high)
    ? (quoteBlock.high as (number | null)[])
    : [];
  const lows: (number | null)[] = Array.isArray(quoteBlock.low)
    ? (quoteBlock.low as (number | null)[])
    : [];
  const closes: (number | null)[] = Array.isArray(quoteBlock.close)
    ? (quoteBlock.close as (number | null)[])
    : [];
  const volumes: (number | null)[] = Array.isArray(quoteBlock.volume)
    ? (quoteBlock.volume as (number | null)[])
    : [];
  const adjCloses: (number | null)[] = Array.isArray(adjCloseBlock.adjclose)
    ? (adjCloseBlock.adjclose as (number | null)[])
    : [];

  const bars: HistoricalPriceBar[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const ts = timestamps[i];
    const close = closes[i];
    if (ts == null || close == null) continue;
    bars.push({
      date: new Date(ts * 1000).toISOString().slice(0, 10),
      open: opens[i] ?? close,
      high: highs[i] ?? close,
      low: lows[i] ?? close,
      close,
      adjClose: adjCloses[i] ?? close,
      volume: volumes[i] ?? 0,
    });
  }
  return bars;
}
