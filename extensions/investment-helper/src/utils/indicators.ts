/**
 * Technical indicator calculations for backtesting.
 * All functions operate on arrays of numbers (prices) and return aligned arrays.
 */

/** Simple Moving Average over `period` days. First `period-1` values are NaN. */
export function sma(values: number[], period: number): number[] {
  const result: number[] = new Array(values.length).fill(NaN);
  if (period < 1 || period > values.length) return result;
  let sum = 0;
  for (let i = 0; i < period - 1; i++) sum += values[i];
  for (let i = period - 1; i < values.length; i++) {
    sum += values[i];
    result[i] = sum / period;
    sum -= values[i - period + 1];
  }
  return result;
}

/** Exponential Moving Average. First value is seeded from the first price. */
export function ema(values: number[], period: number): number[] {
  const result: number[] = new Array(values.length).fill(NaN);
  if (period < 1 || values.length === 0) return result;
  const k = 2 / (period + 1);
  // Seed with first SMA
  let sum = 0;
  const seedLen = Math.min(period, values.length);
  for (let i = 0; i < seedLen; i++) sum += values[i];
  let prev = sum / seedLen;
  result[seedLen - 1] = prev;
  for (let i = seedLen; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    result[i] = prev;
  }
  return result;
}

/** Relative Strength Index (RSI). First `period` values are NaN. */
export function rsi(closes: number[], period = 14): number[] {
  const result: number[] = new Array(closes.length).fill(NaN);
  if (closes.length < period + 1) return result;

  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff > 0) avgGain += diff;
    else avgLoss += Math.abs(diff);
  }
  avgGain /= period;
  avgLoss /= period;

  for (let i = period; i < closes.length; i++) {
    if (i > period) {
      const diff = closes[i] - closes[i - 1];
      const gain = diff > 0 ? diff : 0;
      const loss = diff < 0 ? Math.abs(diff) : 0;
      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;
    }
    const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    result[i] = 100 - 100 / (1 + rs);
  }
  return result;
}

/** MACD line, signal line, and histogram.
 *  Returns arrays aligned to input length (NaN for initial periods). */
export function macd(
  closes: number[],
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9,
): { macdLine: number[]; signalLine: number[]; histogram: number[] } {
  const fastEma = ema(closes, fastPeriod);
  const slowEma = ema(closes, slowPeriod);
  const macdLine = closes.map((_, i) => {
    const f = fastEma[i];
    const s = slowEma[i];
    return Number.isNaN(f) || Number.isNaN(s) ? NaN : f - s;
  });

  // Signal = EMA of MACD line (only over valid values)
  const validMacd = macdLine.map((v) => (Number.isNaN(v) ? 0 : v));
  const signalEma = ema(validMacd, signalPeriod);
  // Re-NaN the first values
  const firstValid = macdLine.findIndex((v) => !Number.isNaN(v));
  const signalLine = signalEma.map((v, i) => (i < firstValid + signalPeriod - 1 ? NaN : v));

  const histogram = macdLine.map((m, i) => {
    const s = signalLine[i];
    return Number.isNaN(m) || Number.isNaN(s) ? NaN : m - s;
  });

  return { macdLine, signalLine, histogram };
}

/** Average True Range (ATR) — measure of volatility. */
export function atr(highs: number[], lows: number[], closes: number[], period = 14): number[] {
  const result: number[] = new Array(closes.length).fill(NaN);
  if (closes.length < 2) return result;

  const trs: number[] = [NaN];
  for (let i = 1; i < closes.length; i++) {
    const hl = highs[i] - lows[i];
    const hc = Math.abs(highs[i] - closes[i - 1]);
    const lc = Math.abs(lows[i] - closes[i - 1]);
    trs.push(Math.max(hl, hc, lc));
  }

  // Initial ATR = simple average of first `period` TRs
  let atrVal = 0;
  for (let i = 1; i <= period && i < trs.length; i++) atrVal += trs[i];
  atrVal /= period;
  result[period] = atrVal;

  for (let i = period + 1; i < closes.length; i++) {
    atrVal = (atrVal * (period - 1) + trs[i]) / period;
    result[i] = atrVal;
  }
  return result;
}

/** Bollinger Bands: upper, middle (SMA), lower. */
export function bollingerBands(
  closes: number[],
  period = 20,
  stdDevMult = 2,
): { upper: number[]; middle: number[]; lower: number[] } {
  const middle = sma(closes, period);
  const upper: number[] = new Array(closes.length).fill(NaN);
  const lower: number[] = new Array(closes.length).fill(NaN);

  for (let i = period - 1; i < closes.length; i++) {
    const slice = closes.slice(i - period + 1, i + 1);
    const mean = middle[i];
    const variance = slice.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / period;
    const sd = Math.sqrt(variance);
    upper[i] = mean + stdDevMult * sd;
    lower[i] = mean - stdDevMult * sd;
  }
  return { upper, middle, lower };
}
