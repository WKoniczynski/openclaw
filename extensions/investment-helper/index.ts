import { definePluginEntry, type AnyAgentTool } from "openclaw/plugin-sdk/plugin-entry";
import { createBacktestStrategyTool } from "./src/tools/backtest-strategy-tool.js";
import { createCompanyFundamentalsTool } from "./src/tools/company-fundamentals-tool.js";
import { createCompanyCompareTool } from "./src/tools/compare-companies-tool.js";
import { createFredTool } from "./src/tools/fred-tool.js";
import { createHistoricalPricesTool } from "./src/tools/historical-prices-tool.js";
import { createSecFilingTool } from "./src/tools/sec-filing-tool.js";
import { createSecSearchTool } from "./src/tools/sec-search-tool.js";
import { createStockQuoteTool } from "./src/tools/stock-quote-tool.js";

export default definePluginEntry({
  id: "investment-helper",
  name: "Investment Helper",
  description:
    "AI investment research tools: real-time stock quotes, company fundamentals, SEC filing search, economic indicators (FRED), comparable company analysis, historical price data, and strategy backtesting.",
  register(api) {
    api.registerTool(createStockQuoteTool() as AnyAgentTool);
    api.registerTool(createCompanyFundamentalsTool() as AnyAgentTool);
    api.registerTool(createCompanyCompareTool() as AnyAgentTool);
    api.registerTool(createSecSearchTool() as AnyAgentTool);
    api.registerTool(createSecFilingTool() as AnyAgentTool);
    api.registerTool(createFredTool(api) as AnyAgentTool);
    api.registerTool(createHistoricalPricesTool() as AnyAgentTool);
    api.registerTool(createBacktestStrategyTool() as AnyAgentTool);
  },
});
