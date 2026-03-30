import type { HistoricalPriceBar } from "../clients/yahoo-finance-client.js";
import { atr, bollingerBands, ema, macd, rsi, sma } from "./indicators.js";

export type TradeRecord = {
  entryDate: string;
  entryPrice: number;
  exitDate: string;
  exitPrice: number;
  returnPct: number;
  holdingDays: number;
  exitReason: string;
};

export type BacktestMetrics = {
  totalReturnPct: number;
  buyAndHoldReturnPct: number;
  excessReturnPct: number;
  cagr: number;
  maxDrawdownPct: number;
  sharpeRatio: number;
  winRatePct: number;
  avgWinPct: number;
  avgLossPct: number;
  profitFactor: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  avgHoldingDays: number;
  finalCapital: number;
};

export type BacktestResult = {
  symbol: string;
  period: string;
  entryRule: string;
  exitRule: string;
  initialCapital: number;
  metrics: BacktestMetrics;
  trades: TradeRecord[];
  equityCurve: Array<{ date: string; equity: number }>;
};

type IndicatorSet = {
  closes: number[];
  sma20: number[];
  sma50: number[];
  sma200: number[];
  ema12: number[];
  ema26: number[];
  rsi14: number[];
  macdLine: number[];
  macdSignal: number[];
  macdHistogram: number[];
  atr14: number[];
  bbUpper: number[];
  bbMiddle: number[];
  bbLower: number[];
};

function buildIndicators(bars: HistoricalPriceBar[]): IndicatorSet {
  const closes = bars.map((b) => b.close);
  const highs = bars.map((b) => b.high);
  const lows = bars.map((b) => b.low);

  const { macdLine, signalLine: macdSignal, histogram: macdHistogram } = macd(closes);
  const { upper: bbUpper, middle: bbMiddle, lower: bbLower } = bollingerBands(closes);

  return {
    closes,
    sma20: sma(closes, 20),
    sma50: sma(closes, 50),
    sma200: sma(closes, 200),
    ema12: ema(closes, 12),
    ema26: ema(closes, 26),
    rsi14: rsi(closes),
    macdLine,
    macdSignal,
    macdHistogram,
    atr14: atr(highs, lows, closes),
    bbUpper,
    bbMiddle,
    bbLower,
  };
}

/**
 * Parse the entry/exit rule string and evaluate it for bar index `i`.
 * Supports simple rule patterns:
 *   - "RSI < 30"
 *   - "RSI > 70"
 *   - "price > SMA50" / "close > SMA200"
 *   - "SMA50 crosses above SMA200" (golden cross)
 *   - "SMA50 crosses below SMA200" (death cross)
 *   - "MACD crosses above signal"
 *   - "price drops X% from entry" (exit only, needs entryPrice)
 *   - "price gains X% from entry" (exit only)
 *   - "hold X days" (exit only, needs entryDay)
 */
function evalRule(
  rule: string,
  i: number,
  ind: IndicatorSet,
  context: { entryPrice?: number; entryDay?: number },
): boolean {
  if (i < 1) return false;
  const r = rule.toLowerCase().trim();
  const close = ind.closes[i];
  const prevClose = ind.closes[i - 1];

  // RSI rules
  const rsiMatch = r.match(/rsi\s*([<>])\s*(\d+)/);
  if (rsiMatch) {
    const rsiVal = ind.rsi14[i];
    if (Number.isNaN(rsiVal)) return false;
    const threshold = parseFloat(rsiMatch[2]);
    return rsiMatch[1] === "<" ? rsiVal < threshold : rsiVal > threshold;
  }

  // SMA/EMA crosses above/below
  const crossMatch = r.match(
    /(sma\d+|ema\d+|macd)\s+crosses?\s+(above|below)\s+(sma\d+|ema\d+|signal)/,
  );
  if (crossMatch) {
    const getIndicator = (name: string, idx: number): number => {
      if (name === "sma20") return ind.sma20[idx];
      if (name === "sma50") return ind.sma50[idx];
      if (name === "sma200") return ind.sma200[idx];
      if (name === "ema12") return ind.ema12[idx];
      if (name === "ema26") return ind.ema26[idx];
      if (name === "macd") return ind.macdLine[idx];
      if (name === "signal") return ind.macdSignal[idx];
      return NaN;
    };
    const aName = crossMatch[1].replace(" ", "");
    const bName = crossMatch[3].replace(" ", "");
    const aCur = getIndicator(aName, i);
    const aPrev = getIndicator(aName, i - 1);
    const bCur = getIndicator(bName, i);
    const bPrev = getIndicator(bName, i - 1);
    if ([aCur, aPrev, bCur, bPrev].some(Number.isNaN)) return false;
    if (crossMatch[2] === "above") return aPrev <= bPrev && aCur > bCur;
    return aPrev >= bPrev && aCur < bCur;
  }

  // Price vs SMA/EMA
  const priceVsMatch = r.match(/(?:price|close)\s*([<>])\s*(sma\d+|ema\d+)/);
  if (priceVsMatch) {
    const indName = priceVsMatch[2].replace(" ", "");
    let indVal = NaN;
    if (indName === "sma20") indVal = ind.sma20[i];
    else if (indName === "sma50") indVal = ind.sma50[i];
    else if (indName === "sma200") indVal = ind.sma200[i];
    else if (indName === "ema12") indVal = ind.ema12[i];
    else if (indName === "ema26") indVal = ind.ema26[i];
    if (Number.isNaN(indVal)) return false;
    return priceVsMatch[1] === ">" ? close > indVal : close < indVal;
  }

  // Exit: price drops X% from entry
  const dropMatch = r.match(/price\s+drops?\s+(\d+(?:\.\d+)?)\s*%/);
  if (dropMatch && context.entryPrice != null) {
    const threshold = parseFloat(dropMatch[1]) / 100;
    return close <= context.entryPrice * (1 - threshold);
  }

  // Exit: price gains X% from entry (take profit)
  const gainMatch = r.match(/price\s+(?:gains?|rises?|up)\s+(\d+(?:\.\d+)?)\s*%/);
  if (gainMatch && context.entryPrice != null) {
    const threshold = parseFloat(gainMatch[1]) / 100;
    return close >= context.entryPrice * (1 + threshold);
  }

  // Exit: hold X days
  const holdMatch = r.match(/hold\s+(\d+)\s+days?/);
  if (holdMatch && context.entryDay != null) {
    const days = parseInt(holdMatch[1], 10);
    return i - context.entryDay >= days;
  }

  // MACD above zero / below zero
  if (r.includes("macd") && r.includes("above") && r.includes("zero")) {
    return !Number.isNaN(ind.macdLine[i]) && ind.macdLine[i] > 0;
  }
  if (r.includes("macd") && r.includes("below") && r.includes("zero")) {
    return !Number.isNaN(ind.macdLine[i]) && ind.macdLine[i] < 0;
  }

  // Bollinger band squeeze: price below lower band
  if (r.includes("below") && r.includes("lower") && r.includes("band")) {
    return !Number.isNaN(ind.bbLower[i]) && close < ind.bbLower[i];
  }

  // Fallback: always true (buy-and-hold baseline)
  if (r === "always" || r === "buy") return prevClose != null && i === 1;

  return false;
}

function computeMaxDrawdown(equityCurve: number[]): number {
  let peak = -Infinity;
  let maxDD = 0;
  for (const v of equityCurve) {
    if (v > peak) peak = v;
    const dd = (peak - v) / peak;
    if (dd > maxDD) maxDD = dd;
  }
  return maxDD * 100;
}

function computeSharpe(returns: number[], riskFreeDaily = 0.000167): number {
  if (returns.length < 2) return 0;
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, v) => a + Math.pow(v - mean, 2), 0) / returns.length;
  const sd = Math.sqrt(variance);
  if (sd === 0) return 0;
  // Annualise assuming 252 trading days
  return ((mean - riskFreeDaily) / sd) * Math.sqrt(252);
}

export function runBacktest(params: {
  symbol: string;
  period: string;
  entryRule: string;
  exitRule: string;
  initialCapital: number;
  bars: HistoricalPriceBar[];
}): BacktestResult {
  const { symbol, period, entryRule, exitRule, initialCapital, bars } = params;

  if (bars.length < 30) {
    throw new Error(
      `Not enough price history to backtest (${bars.length} bars, need at least 30).`,
    );
  }

  const ind = buildIndicators(bars);
  const trades: TradeRecord[] = [];
  const equityCurve: Array<{ date: string; equity: number }> = [];
  const dailyReturns: number[] = [];

  let capital = initialCapital;
  let inPosition = false;
  let entryPrice = 0;
  let entryDay = 0;
  let entryDate = "";
  let prevEquity = initialCapital;

  for (let i = 1; i < bars.length; i++) {
    const bar = bars[i];

    if (!inPosition) {
      const shouldEnter = evalRule(entryRule, i, ind, {});
      if (shouldEnter) {
        inPosition = true;
        entryPrice = bar.close;
        entryDay = i;
        entryDate = bar.date;
      }
    } else {
      const shouldExit = evalRule(exitRule, i, ind, { entryPrice, entryDay });
      if (shouldExit || i === bars.length - 1) {
        const exitPrice = bar.close;
        const retPct = ((exitPrice - entryPrice) / entryPrice) * 100;
        const holdingDays = i - entryDay;
        capital = capital * (1 + retPct / 100);
        trades.push({
          entryDate,
          entryPrice,
          exitDate: bar.date,
          exitPrice,
          returnPct: Math.round(retPct * 100) / 100,
          holdingDays,
          exitReason:
            i === bars.length - 1 && !shouldExit ? "end of period" : "exit rule triggered",
        });
        inPosition = false;
        entryPrice = 0;
        entryDay = 0;
        entryDate = "";
      }
    }

    equityCurve.push({ date: bar.date, equity: Math.round(capital * 100) / 100 });
    const ret = prevEquity > 0 ? (capital - prevEquity) / prevEquity : 0;
    dailyReturns.push(ret);
    prevEquity = capital;
  }

  const firstPrice = bars[0].close;
  const lastPrice = bars[bars.length - 1].close;
  const buyHoldReturn = ((lastPrice - firstPrice) / firstPrice) * 100;
  const totalReturn = ((capital - initialCapital) / initialCapital) * 100;

  const years = bars.length / 252;
  const cagr = years > 0 ? (Math.pow(capital / initialCapital, 1 / years) - 1) * 100 : 0;

  const winTrades = trades.filter((t) => t.returnPct > 0);
  const lossTrades = trades.filter((t) => t.returnPct <= 0);
  const avgWin =
    winTrades.length > 0 ? winTrades.reduce((a, t) => a + t.returnPct, 0) / winTrades.length : 0;
  const avgLoss =
    lossTrades.length > 0 ? lossTrades.reduce((a, t) => a + t.returnPct, 0) / lossTrades.length : 0;
  const grossProfit = winTrades.reduce((a, t) => a + t.returnPct, 0);
  const grossLoss = Math.abs(lossTrades.reduce((a, t) => a + t.returnPct, 0));
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 999 : 0;
  const avgHolding =
    trades.length > 0 ? trades.reduce((a, t) => a + t.holdingDays, 0) / trades.length : 0;

  const metrics: BacktestMetrics = {
    totalReturnPct: Math.round(totalReturn * 100) / 100,
    buyAndHoldReturnPct: Math.round(buyHoldReturn * 100) / 100,
    excessReturnPct: Math.round((totalReturn - buyHoldReturn) * 100) / 100,
    cagr: Math.round(cagr * 100) / 100,
    maxDrawdownPct: Math.round(computeMaxDrawdown(equityCurve.map((e) => e.equity)) * 100) / 100,
    sharpeRatio: Math.round(computeSharpe(dailyReturns) * 100) / 100,
    winRatePct:
      trades.length > 0 ? Math.round((winTrades.length / trades.length) * 10000) / 100 : 0,
    avgWinPct: Math.round(avgWin * 100) / 100,
    avgLossPct: Math.round(avgLoss * 100) / 100,
    profitFactor: Math.round(profitFactor * 100) / 100,
    totalTrades: trades.length,
    winningTrades: winTrades.length,
    losingTrades: lossTrades.length,
    avgHoldingDays: Math.round(avgHolding),
    finalCapital: Math.round(capital * 100) / 100,
  };

  return {
    symbol,
    period,
    entryRule,
    exitRule,
    initialCapital,
    metrics,
    trades,
    equityCurve,
  };
}
