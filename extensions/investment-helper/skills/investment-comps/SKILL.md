---
name: investment-comps
description: "Build a comparable companies (comps) analysis table for investment research. Use when: user asks to compare stocks, build a comps table, value a company vs its peers, or asks 'how does X look vs competitors'. NOT for: portfolio tracking, options analysis, or tax questions."
homepage: https://openclaw.ai
metadata:
  { "openclaw": { "emoji": "📊", "requires": { "config": ["plugins.entries.investment-helper"] } } }
---

# Investment Comps Skill

Build a side-by-side comparable companies table to analyze relative valuation and financial strength.

## When to Use

Use this skill when the user wants to:

- Compare a stock to its competitors (e.g. "compare AAPL to MSFT and GOOG")
- Understand if a company is cheap or expensive relative to peers
- Build a valuation framework for a sector
- Answer "what's the cheapest stock in [sector]?"

## Workflow

### Step 1 — Identify the peer set

Ask the user (or infer from context) which tickers to compare. Aim for 3-8 companies in the same sector.

Common peer groups:

- **Mag 7**: AAPL, MSFT, GOOG, AMZN, NVDA, META, TSLA
- **Big banks**: JPM, BAC, WFC, C, GS, MS
- **Cloud**: MSFT, AMZN, GOOG, CRM, ORCL
- **Semis**: NVDA, AMD, INTC, AVGO, QCOM
- **Oil majors**: XOM, CVX, COP, SLB, BP

### Step 2 — Run compare_companies

Call the `compare_companies` tool with all tickers in a single request.

### Step 3 — Interpret the table

After the table, provide a structured summary:

**Valuation Analysis:**

- Which ticker trades at the lowest P/E, EV/EBITDA, EV/Revenue?
- Is the cheapest name cheap for good reason (slower growth, higher risk)?
- Is the most expensive name worth its premium (higher growth, moat)?

**Quality Analysis:**

- Which has the best gross margins, operating margins?
- Who has the highest ROE and revenue growth?
- Debt/equity — who has the strongest balance sheet?

**Overall Verdict:**

- Best value pick (if any)
- Best quality pick (if any)
- Names to avoid and why

### Step 4 — Dig deeper if needed

If the user wants more detail on a specific name:

- Use `get_company_fundamentals` for deeper metrics
- Use `search_sec_filings` + `get_sec_filing` for the latest 10-Q

## Key Metrics Reference

| Metric         | Low (Cheap) | Mid    | High (Expensive) |
| -------------- | ----------- | ------ | ---------------- |
| P/E            | < 15        | 15-25  | > 30             |
| EV/EBITDA      | < 8         | 8-15   | > 20             |
| EV/Revenue     | < 2         | 2-6    | > 8              |
| P/B            | < 1.5       | 1.5-4  | > 5              |
| Gross Margin   | < 30%       | 30-60% | > 60%            |
| Op. Margin     | < 10%       | 10-25% | > 25%            |
| Revenue Growth | < 5%        | 5-20%  | > 25%            |

_Context matters: high-growth companies deserve premium multiples._

## Example Prompts

- "Build a comps table for the semiconductor sector: NVDA, AMD, INTC, AVGO, QCOM"
- "Compare JPM, BAC, and WFC across key metrics"
- "Is TSLA cheap or expensive compared to legacy auto makers?"
