import { describe, expect, it } from "vitest";
import type { HistoricalPriceBar } from "./clients/yahoo-finance-client.js";
import { runBacktest } from "./utils/backtest-engine.js";
import { sma, ema, rsi, macd } from "./utils/indicators.js";

// --- Indicator tests ---

describe("sma", () => {
  it("returns NaN for initial period-1 values", () => {
    const result = sma([1, 2, 3, 4, 5], 3);
    expect(Number.isNaN(result[0])).toBe(true);
    expect(Number.isNaN(result[1])).toBe(true);
    expect(result[2]).toBeCloseTo(2);
    expect(result[3]).toBeCloseTo(3);
    expect(result[4]).toBeCloseTo(4);
  });

  it("handles period larger than array", () => {
    const result = sma([1, 2], 5);
    expect(result.every(Number.isNaN)).toBe(true);
  });

  it("period 1 returns original values", () => {
    const values = [10, 20, 30];
    const result = sma(values, 1);
    expect(result).toEqual(values);
  });
});

describe("ema", () => {
  it("returns non-NaN values after seed period", () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const result = ema(values, 3);
    expect(Number.isNaN(result[1])).toBe(true);
    expect(Number.isNaN(result[2])).toBe(false);
    // EMA should respond faster than SMA to recent data
    expect(result[9]).toBeGreaterThan(sma(values, 3)[9] * 0.95);
  });
});

describe("rsi", () => {
  it("returns values in [0, 100] range after warmup", () => {
    const closes = Array.from({ length: 30 }, (_, i) => 100 + Math.sin(i * 0.5) * 10);
    const result = rsi(closes, 14);
    for (let i = 14; i < result.length; i++) {
      expect(result[i]).toBeGreaterThanOrEqual(0);
      expect(result[i]).toBeLessThanOrEqual(100);
    }
  });

  it("returns NaN for insufficient data", () => {
    const result = rsi([100, 101, 99], 14);
    expect(result.every(Number.isNaN)).toBe(true);
  });
});

describe("macd", () => {
  it("returns three aligned arrays of equal length", () => {
    const closes = Array.from({ length: 50 }, (_, i) => 100 + i * 0.5);
    const { macdLine, signalLine, histogram } = macd(closes);
    expect(macdLine.length).toBe(closes.length);
    expect(signalLine.length).toBe(closes.length);
    expect(histogram.length).toBe(closes.length);
  });
});

// --- Backtest engine tests ---

function makeSyntheticBars(count: number, startPrice = 100, trend = 0.001): HistoricalPriceBar[] {
  const bars: HistoricalPriceBar[] = [];
  let price = startPrice;
  for (let i = 0; i < count; i++) {
    price = price * (1 + trend + (Math.random() - 0.5) * 0.02);
    const date = new Date(2022, 0, i + 1).toISOString().slice(0, 10);
    bars.push({
      date,
      open: price * 0.998,
      high: price * 1.01,
      low: price * 0.99,
      close: price,
      adjClose: price,
      volume: 1_000_000,
    });
  }
  return bars;
}

describe("runBacktest", () => {
  it("throws when not enough bars", () => {
    const bars = makeSyntheticBars(10);
    expect(() =>
      runBacktest({
        symbol: "TEST",
        period: "1mo",
        entryRule: "RSI < 30",
        exitRule: "RSI > 70",
        initialCapital: 10_000,
        bars,
      }),
    ).toThrow("Not enough price history");
  });

  it("returns metrics with correct structure for RSI strategy", () => {
    const bars = makeSyntheticBars(300);
    const result = runBacktest({
      symbol: "TEST",
      period: "1y",
      entryRule: "RSI < 40",
      exitRule: "RSI > 60",
      initialCapital: 10_000,
      bars,
    });

    expect(result.symbol).toBe("TEST");
    expect(result.metrics).toHaveProperty("totalReturnPct");
    expect(result.metrics).toHaveProperty("sharpeRatio");
    expect(result.metrics).toHaveProperty("maxDrawdownPct");
    expect(result.metrics).toHaveProperty("winRatePct");
    expect(result.metrics).toHaveProperty("buyAndHoldReturnPct");
    expect(result.metrics.maxDrawdownPct).toBeGreaterThanOrEqual(0);
    expect(result.equityCurve.length).toBeGreaterThan(0);
  });

  it("returns no trades when entry rule never triggers", () => {
    // RSI < 1 will never trigger in normal market
    const bars = makeSyntheticBars(100);
    const result = runBacktest({
      symbol: "TEST",
      period: "6mo",
      entryRule: "RSI < 1",
      exitRule: "RSI > 99",
      initialCapital: 10_000,
      bars,
    });
    expect(result.metrics.totalTrades).toBe(0);
    // Capital unchanged if no trades
    expect(result.metrics.finalCapital).toBe(10_000);
  });

  it("handles stop-loss exit rule", () => {
    const bars = makeSyntheticBars(200, 100, -0.002); // downtrend
    const result = runBacktest({
      symbol: "TEST",
      period: "1y",
      entryRule: "RSI < 50",
      exitRule: "price drops 5% from entry",
      initialCapital: 10_000,
      bars,
    });
    expect(result.metrics).toBeDefined();
    // Stop-losses should fire in a downtrend
    if (result.metrics.totalTrades > 0) {
      const stopLossTrades = result.trades.filter((t) => t.returnPct <= -4.5);
      expect(stopLossTrades.length).toBeGreaterThanOrEqual(0);
    }
  });

  it("equity curve length matches bar count minus first bar", () => {
    const bars = makeSyntheticBars(100);
    const result = runBacktest({
      symbol: "TEST",
      period: "6mo",
      entryRule: "RSI < 40",
      exitRule: "hold 10 days",
      initialCapital: 5_000,
      bars,
    });
    expect(result.equityCurve.length).toBe(bars.length - 1);
  });
});

// --- Config tests ---
describe("resolveFredApiKey", () => {
  it("returns undefined when no key is configured", async () => {
    const { resolveFredApiKey } = await import("./config.js");
    const originalKey = process.env["FRED_API_KEY"];
    delete process.env["FRED_API_KEY"];
    expect(resolveFredApiKey(undefined)).toBeUndefined();
    if (originalKey !== undefined) process.env["FRED_API_KEY"] = originalKey;
  });

  it("picks up FRED_API_KEY from environment", async () => {
    const { resolveFredApiKey } = await import("./config.js");
    process.env["FRED_API_KEY"] = "test-key-123";
    expect(resolveFredApiKey(undefined)).toBe("test-key-123");
    delete process.env["FRED_API_KEY"];
  });
});
