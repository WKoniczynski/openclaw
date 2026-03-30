import { Type } from "@sinclair/typebox";
import { jsonResult } from "openclaw/plugin-sdk/provider-web-search";
import { fetchHistoricalPrices } from "../clients/yahoo-finance-client.js";
import { runBacktest } from "../utils/backtest-engine.js";

const VALID_PERIODS = ["6mo", "1y", "2y", "3y", "5y", "10y"] as const;

const BacktestSchema = Type.Object(
  {
    symbol: Type.String({
      description: 'Stock ticker symbol to backtest (e.g. "AAPL", "SPY").',
    }),
    period: Type.Optional(
      Type.Unsafe<(typeof VALID_PERIODS)[number]>({
        type: "string",
        enum: [...VALID_PERIODS],
        description:
          'Historical period to test over. Options: "6mo", "1y", "2y", "3y", "5y", "10y". Default: "2y".',
      }),
    ),
    entryRule: Type.String({
      description: `Rule that triggers a BUY. Supported patterns:
- "RSI < 30" — buy when RSI drops below 30 (oversold)
- "RSI > 70" — buy when RSI is above 70 (momentum)
- "SMA50 crosses above SMA200" — golden cross
- "SMA50 crosses below SMA200" — death cross (short signal)
- "MACD crosses above signal" — MACD bullish crossover
- "price > SMA50" — price above 50-day moving average
- "price < SMA200" — price below 200-day MA
- "price below lower band" — Bollinger Band oversold`,
    }),
    exitRule: Type.String({
      description: `Rule that triggers a SELL. Supported patterns:
- "RSI > 70" — sell when overbought
- "price drops 8% from entry" — stop loss at -8%
- "price gains 20% from entry" — take profit at +20%
- "hold 30 days" — exit after 30 days
- "SMA50 crosses below SMA200" — death cross exit
- "MACD crosses below signal" — bearish crossover exit`,
    }),
    initialCapital: Type.Optional(
      Type.Number({
        description: "Starting capital in USD. Default: 10000.",
        minimum: 100,
      }),
    ),
  },
  { additionalProperties: false },
);

export function createBacktestStrategyTool() {
  return {
    name: "backtest_strategy",
    label: "Backtest Strategy",
    description:
      "Backtest a trading strategy on historical price data using technical indicator rules. Tests entry/exit conditions and computes performance metrics: total return, Sharpe ratio, max drawdown, win rate, and comparison to buy-and-hold benchmark. Use this to learn whether an investment thesis would have worked historically.",
    parameters: BacktestSchema,
    execute: async (_toolCallId: string, rawParams: Record<string, unknown>) => {
      const symbol =
        typeof rawParams.symbol === "string" ? rawParams.symbol.trim().toUpperCase() : "";
      if (!symbol) {
        throw new Error("backtest_strategy: symbol is required.");
      }
      const period =
        typeof rawParams.period === "string" &&
        (VALID_PERIODS as readonly string[]).includes(rawParams.period)
          ? rawParams.period
          : "2y";
      const entryRule = typeof rawParams.entryRule === "string" ? rawParams.entryRule.trim() : "";
      const exitRule = typeof rawParams.exitRule === "string" ? rawParams.exitRule.trim() : "";
      if (!entryRule) {
        throw new Error("backtest_strategy: entryRule is required.");
      }
      if (!exitRule) {
        throw new Error("backtest_strategy: exitRule is required.");
      }
      const rawCapital =
        typeof rawParams.initialCapital === "number" ? rawParams.initialCapital : 10_000;
      const initialCapital = Math.max(100, rawCapital);

      const bars = await fetchHistoricalPrices(symbol, period, "1d");
      if (bars.length < 30) {
        throw new Error(
          `backtest_strategy: not enough price history for ${symbol} (${bars.length} bars). Try a longer period.`,
        );
      }

      const result = runBacktest({ symbol, period, entryRule, exitRule, initialCapital, bars });

      // Omit the full equity curve from the default result to keep response size manageable
      // (it can have 500+ entries). Include summary only.
      const equitySample = result.equityCurve.filter(
        (_, i) => i % Math.ceil(result.equityCurve.length / 50) === 0,
      );

      return jsonResult({
        symbol: result.symbol,
        period: result.period,
        entryRule: result.entryRule,
        exitRule: result.exitRule,
        initialCapital: result.initialCapital,
        metrics: result.metrics,
        trades: result.trades.slice(0, 50), // cap at 50 trades for display
        totalTradesReturned: result.trades.length,
        equityCurveSample: equitySample,
        interpretation: buildInterpretation(result.metrics),
        source: "Yahoo Finance (historical data)",
        note: "Past performance does not guarantee future results. This is for educational purposes only.",
      });
    },
  };
}

function buildInterpretation(m: import("../utils/backtest-engine.js").BacktestMetrics): string {
  const lines: string[] = [];

  if (m.totalTrades === 0) {
    return "No trades were triggered. The entry rule may be too restrictive for this period and symbol.";
  }

  const vsHold = m.excessReturnPct >= 0 ? "outperformed" : "underperformed";
  lines.push(
    `Strategy ${vsHold} buy-and-hold by ${Math.abs(m.excessReturnPct).toFixed(2)}% (${m.totalReturnPct.toFixed(2)}% vs ${m.buyAndHoldReturnPct.toFixed(2)}%).`,
  );

  if (m.sharpeRatio >= 1.5) lines.push("Excellent risk-adjusted returns (Sharpe ≥ 1.5).");
  else if (m.sharpeRatio >= 1.0) lines.push("Good risk-adjusted returns (Sharpe 1.0–1.5).");
  else if (m.sharpeRatio >= 0.5) lines.push("Moderate risk-adjusted returns (Sharpe 0.5–1.0).");
  else
    lines.push(
      `Low risk-adjusted returns (Sharpe ${m.sharpeRatio.toFixed(2)}). Consider refining rules.`,
    );

  if (m.maxDrawdownPct > 30)
    lines.push(
      `High max drawdown (${m.maxDrawdownPct.toFixed(1)}%) — strategy carries significant downside risk.`,
    );
  else if (m.maxDrawdownPct > 15)
    lines.push(`Moderate max drawdown (${m.maxDrawdownPct.toFixed(1)}%).`);
  else
    lines.push(`Low max drawdown (${m.maxDrawdownPct.toFixed(1)}%) — good capital preservation.`);

  lines.push(
    `Win rate: ${m.winRatePct.toFixed(1)}% over ${m.totalTrades} trades (avg hold: ${m.avgHoldingDays} days).`,
  );

  if (m.profitFactor >= 2)
    lines.push("Strong profit factor (≥ 2): winners significantly outweigh losers.");
  else if (m.profitFactor < 1)
    lines.push("Profit factor < 1: losses exceed gains — strategy needs work.");

  return lines.join(" ");
}
