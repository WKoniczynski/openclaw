---
name: investment-backtest
description: "Backtest a trading or investment strategy on historical data and learn from the results. Use when: user wants to test if an entry/exit rule would have worked historically, compare strategy performance to buy-and-hold, or iteratively improve a strategy through data. NOT for: live trading, real-time signals, or financial advice."
homepage: https://openclaw.ai
metadata:
  { "openclaw": { "emoji": "📈", "requires": { "config": ["plugins.entries.investment-helper"] } } }
---

# Investment Backtest Skill

Test investment strategies against historical data and learn which rules have edge.

## When to Use

- "Would buying when RSI < 30 have worked on AAPL?"
- "Test a golden cross strategy on SPY"
- "Was a stop-loss at -8% better than holding?"
- "Backtest this idea and tell me if it beats buy-and-hold"

## The Learning Loop

This skill follows a structured "form hypothesis → test → analyze → iterate" loop:

```
1. State hypothesis
      ↓
2. Backtest (backtest_strategy tool)
      ↓
3. Analyze results vs buy-and-hold
      ↓
4. Identify patterns across runs
      ↓
5. Refine rule → repeat
```

---

## Workflow

### Step 1 — Form a hypothesis

Help the user articulate a clear, testable hypothesis:

**Good hypothesis**: "When RSI drops below 30 on SPY, prices tend to bounce. Buying at RSI < 30 and selling when RSI > 60 should outperform buy-and-hold over a 2-year period."

**Bad hypothesis**: "SPY will go up" (no rule, not testable)

Common hypothesis types:

- Mean reversion: "Oversold stocks bounce" (RSI < 30 entry)
- Momentum: "Stocks above their 200-day MA keep rising" (price > SMA200)
- Trend following: "Golden cross is bullish" (SMA50 crosses above SMA200)
- Risk management: "Stop losses at -8% improve risk-adjusted returns"

### Step 2 — Run the backtest

Call `backtest_strategy` with:

- `symbol`: the ticker (start with liquid names like SPY, QQQ, or large caps)
- `period`: use at least 2y for statistically meaningful results (5y is better)
- `entryRule`: the buy signal
- `exitRule`: the sell signal
- `initialCapital`: 10000 (default)

**Supported entry rules:**

- `"RSI < 30"` — oversold
- `"RSI > 70"` — momentum
- `"SMA50 crosses above SMA200"` — golden cross
- `"MACD crosses above signal"` — MACD bullish crossover
- `"price > SMA50"` — price above 50-day MA
- `"price below lower band"` — Bollinger Band squeeze

**Supported exit rules:**

- `"RSI > 70"` — overbought exit
- `"price drops 8% from entry"` — stop loss
- `"price gains 20% from entry"` — take profit
- `"hold 30 days"` — time-based exit
- `"SMA50 crosses below SMA200"` — death cross exit

### Step 3 — Analyze the results

After each backtest, interpret:

**Did it beat buy-and-hold?**

- Total return% vs buy-and-hold return%
- CAGR (annualized return)

**Risk-adjusted performance:**

- Sharpe ratio (> 1.0 = good, > 1.5 = excellent)
- Max drawdown (how much did you lose at the worst point?)

**Trade quality:**

- Win rate (> 50% is encouraging)
- Avg win vs avg loss (profit factor > 1.5 = strong edge)
- Number of trades (too few = not enough data; too many = over-trading)

### Step 4 — Identify patterns

Run the same strategy on different tickers and time periods. After 3-5 runs, look for patterns:

- Does RSI < 30 work better on volatile stocks (TSLA, NVDA) vs stable ones (JNJ, KO)?
- Does a stop-loss at -5% or -10% produce better Sharpe?
- Is a 1-year or 3-year window more representative?

**ML-style learning (without a model):** Collect results in a table:

| Symbol | Period | Entry  | Exit   | Return% | Sharpe | Max DD | Win Rate |
| ------ | ------ | ------ | ------ | ------- | ------ | ------ | -------- |
| AAPL   | 2y     | RSI<30 | RSI>60 | +18%    | 1.2    | -12%   | 62%      |
| SPY    | 2y     | RSI<30 | RSI>60 | +9%     | 0.9    | -8%    | 55%      |
| NVDA   | 2y     | RSI<30 | RSI>60 | +34%    | 1.6    | -18%   | 68%      |

Then reason: "RSI mean-reversion works better on high-beta tech (NVDA, TSLA) than low-vol names. The entry threshold matters: RSI < 25 triggers fewer but higher-quality trades than RSI < 35."

### Step 5 — Refine and iterate

Based on analysis, propose improvements:

- Tighten or loosen the entry threshold
- Add a volume confirmation (not yet automatable, but note it)
- Change the time period or asset class
- Combine rules ("RSI < 30 AND price > SMA200" = oversold but still in uptrend)

---

## Important Caveats

1. **Past performance does not predict future results.** A strategy that worked 2019-2024 may not work 2025+.
2. **Survivorship bias**: testing only on stocks that still exist today overstates results.
3. **Transaction costs**: the backtest assumes no commissions or slippage. Real costs reduce returns.
4. **Overfitting**: if you run 50 variations and pick the best one, you've found noise, not signal.
5. **This is educational only.** Do not make real investment decisions based solely on backtests.

---

## Example Session

**User**: "Test buying AAPL when RSI drops below 30 and selling when it recovers above 60, over 3 years"

```
backtest_strategy({
  symbol: "AAPL",
  period: "3y",
  entryRule: "RSI < 30",
  exitRule: "RSI > 60",
  initialCapital: 10000
})
```

Then interpret: Did it beat the 3-year AAPL buy-and-hold? What was the max drawdown? How many trades? Was the win rate above 50%?

**Follow-up**: Run the same on SPY and NVDA. Compare and draw conclusions about where RSI mean-reversion has edge.
