---
name: investment-screen
description: "Screen a list of stocks by quantitative financial criteria to find investment candidates. Use when: user wants to filter stocks by valuation, growth, quality, or profitability criteria. NOT for: analyzing a single stock, macro commentary, or options."
homepage: https://openclaw.ai
metadata:
  { "openclaw": { "emoji": "🔎", "requires": { "config": ["plugins.entries.investment-helper"] } } }
---

# Investment Screen Skill

Filter a watchlist of stocks by quantitative criteria to surface the best candidates.

## When to Use

- "Screen the S&P 500 tech sector for cheap growth stocks"
- "Find value stocks with low P/E and positive free cash flow"
- "Which of these tickers passes a quality screen?"
- "Give me the top 5 stocks from this list by EV/EBITDA"

## Workflow

### Step 1 — Define the universe

Ask the user which stocks to screen. Options:

- A specific list provided by the user
- A common index subset (user must provide tickers)
- A sector peer group

### Step 2 — Define the criteria

Ask the user what they are looking for, or apply a standard screen:

**Common screens:**

#### Value Screen

- P/E < 20
- P/B < 3
- EV/EBITDA < 12
- Positive free cash flow

#### Growth Screen

- Revenue growth > 15% YoY
- Gross margin > 40%
- Net margin > 10%

#### Quality Screen (GARP — Growth at Reasonable Price)

- Revenue growth > 10%
- ROE > 15%
- Debt/equity < 1
- P/E < 30

#### Deep Value Screen

- P/E < 12
- P/B < 1.5
- Dividend yield > 3%
- Positive free cash flow

### Step 3 — Fetch data and filter

1. Call `compare_companies` with all tickers in the universe (up to 10 at a time)
2. For large universes, batch into multiple calls and merge results
3. Apply the criteria as filters
4. Rank survivors by the primary metric (e.g. lowest EV/EBITDA, highest revenue growth)

### Step 4 — Present results

Show:

1. A ranked table of stocks that passed the screen (with the key metrics)
2. A brief note on why each passed
3. Stocks that almost passed (1 criterion missed) — honorable mentions
4. Stocks that failed — with the specific failure reason

### Step 5 — Drill down on top candidates

For the top 2-3 names, optionally run full due diligence using the `investment-diligence` skill.

## Example Session

User: "Screen FAANG + Mag 7 for value"
Tickers: META, GOOG, AMZN, AAPL, MSFT, NVDA, TSLA, NFLX

Screen criteria:

- P/E < 30
- EV/EBITDA < 20
- Revenue growth > 10%
- Free cash flow positive

Process:

1. `compare_companies` with all 8 tickers
2. Apply filters, rank by EV/EBITDA ascending
3. Present passing tickers with commentary

## Tips

- Always check what is excluded and why — sometimes the exclusion is interesting
- Screens are starting points, not buy recommendations
- Macro context matters: a "cheap" stock in a rising rate environment may not re-rate
- Run the screen again in 1-3 months to see if the picture has changed
