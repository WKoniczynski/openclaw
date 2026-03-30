---
name: investment-diligence
description: "Run a structured due diligence checklist on a stock before investing. Use when: user asks 'should I buy X?', 'do a deep dive on X', 'research company X', or wants a full investment analysis. NOT for: quick price checks, portfolio rebalancing, options, or macro commentary alone."
homepage: https://openclaw.ai
metadata:
  { "openclaw": { "emoji": "🔍", "requires": { "config": ["plugins.entries.investment-helper"] } } }
---

# Investment Due Diligence Skill

Run a structured 5-layer due diligence checklist on any publicly traded company.

## When to Use

- User asks "should I invest in [ticker]?"
- User wants a deep-dive research report
- User is evaluating a new position
- User wants to understand the bear vs bull case

## Checklist Workflow

Work through all 5 layers. Use the tools in order. Present findings as you go.

---

### Layer 1 — Business Model & Competitive Moat

**Goal**: Understand what the company does and why it might win long-term.

**Action**: Use `search_sec_filings` to find the latest 10-K, then `get_sec_filing` to read the "Business" and "Risk Factors" sections.

**Questions to answer:**

- [ ] What does the company do? Who are its customers?
- [ ] What is the revenue model (subscription, transaction, advertising, hardware)?
- [ ] What is the moat? (network effects, switching costs, IP, scale, brand)
- [ ] Who are the main competitors? What is the market share?
- [ ] What are the top 3 risk factors from the 10-K?

---

### Layer 2 — Financial Health

**Goal**: Verify the company's financial strength and growth trajectory.

**Action**: Use `get_company_fundamentals` for the ticker.

**Questions to answer:**

- [ ] Is revenue growing? At what rate YoY?
- [ ] Are margins expanding or contracting? (gross, operating, net)
- [ ] Is the company profitable? Free cash flow positive?
- [ ] What is the balance sheet health? (debt/equity, current ratio)
- [ ] ROE above 15%? (indicates efficient capital allocation)

**Red flags:**

- Revenue declining more than 10% YoY without explanation
- Negative free cash flow for 3+ consecutive years
- Debt/equity > 2 with rising interest rates
- Shrinking gross margins (competitive pressure)

---

### Layer 3 — Valuation vs Peers

**Goal**: Determine if the stock is cheap, fair, or expensive relative to peers.

**Action**: Use `compare_companies` with the target ticker plus 3-5 comparable peers.

**Questions to answer:**

- [ ] What is the P/E relative to the peer median?
- [ ] What is EV/EBITDA relative to peers?
- [ ] Is the premium/discount justified by the growth rate? (PEG ratio)
- [ ] Where does the stock sit on its 52-week range? (use `get_stock_quote`)

**Rule of thumb**: PEG = P/E ÷ Growth Rate. PEG < 1 = potentially undervalued, PEG > 2 = expensive.

---

### Layer 4 — Management Quality

**Goal**: Assess whether management is credible and aligned with shareholders.

**Action**: Use `search_sec_filings` to find recent DEF 14A (proxy statement) and latest earnings call via 8-K.

**Questions to answer:**

- [ ] Is CEO/CFO compensation tied to long-term performance metrics?
- [ ] Do insiders own meaningful stock (> 3-5%)? Check proxy for ownership table.
- [ ] Has management guided accurately in the past? Check last 4 earnings calls.
- [ ] Any recent insider selling at unusual scale?
- [ ] Any related-party transactions or governance red flags in the proxy?

---

### Layer 5 — Catalysts & Risks

**Goal**: Identify what could move the stock in the next 12-18 months.

**Questions to answer:**

- [ ] What is the bull case catalyst? (new product, market expansion, margin improvement)
- [ ] What is the bear case? (competition, regulation, macro, execution risk)
- [ ] What is the next earnings date / major event?
- [ ] Is there a clear "variant perception" — a view that differs from consensus?

---

## Final Verdict Template

After completing all 5 layers, summarize:

**Company**: [Ticker] — [Name]
**One-line thesis**: [Why this stock is interesting / not interesting]

**Bull case**: [2-3 bullet points]
**Bear case**: [2-3 bullet points]

**Valuation**: [Cheap / Fair / Expensive] relative to peers
**Financial health**: [Strong / Adequate / Weak]
**Management quality**: [High / Medium / Low confidence]

**Recommendation**: [Strong Buy / Buy / Hold / Avoid] — with clear reasoning
**Key risk to monitor**: [The one thing that could invalidate the thesis]

---

## Important Disclaimer

This is educational analysis only. Always do your own research. Past fundamentals do not guarantee future performance. Consider your own risk tolerance and financial situation before investing.
