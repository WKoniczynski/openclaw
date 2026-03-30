import fs from "node:fs/promises";
/**
 * Investment Analysis Dashboard
 * Run with: bun extensions/investment-helper/web/server.ts
 * Then open: http://localhost:3737
 */
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { searchSecFilings } from "../src/clients/sec-edgar-client.js";
import {
  fetchStockQuote,
  fetchCompanyFundamentals,
  fetchHistoricalPrices,
} from "../src/clients/yahoo-finance-client.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env["PORT"] ?? 3737);

function twoYearsAgo(): string {
  const d = new Date(Date.now() - 2 * 365 * 24 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function jsonResponse(res: http.ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  res.end(payload);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);

  // Serve UI
  if (url.pathname === "/" || url.pathname === "/index.html") {
    try {
      const html = await fs.readFile(path.join(__dirname, "index.html"), "utf8");
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(html);
    } catch {
      res.writeHead(500);
      res.end("UI not found — make sure index.html is in the web/ directory.");
    }
    return;
  }

  // Analysis API
  if (url.pathname === "/api/analyze") {
    const symbol = (url.searchParams.get("symbol") ?? "").trim().toUpperCase();
    if (!symbol) {
      jsonResponse(res, 400, { error: "symbol parameter is required" });
      return;
    }

    const [quote, fundamentals, history, filings] = await Promise.allSettled([
      fetchStockQuote(symbol),
      fetchCompanyFundamentals(symbol),
      fetchHistoricalPrices(symbol, "1y", "1wk"),
      searchSecFilings({
        query: symbol,
        forms: "10-K,10-Q",
        dateFrom: twoYearsAgo(),
        dateTo: today(),
        limit: 8,
      }),
    ]);

    jsonResponse(res, 200, {
      symbol,
      quote: quote.status === "fulfilled" ? quote.value : { error: String(quote.reason) },
      fundamentals:
        fundamentals.status === "fulfilled"
          ? fundamentals.value
          : { error: String(fundamentals.reason) },
      history: history.status === "fulfilled" ? history.value : { error: String(history.reason) },
      filings: filings.status === "fulfilled" ? filings.value : { error: String(filings.reason) },
    });
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not found");
});

server.listen(PORT, () => {
  console.log(`\n  Investment Analysis Dashboard`);
  console.log(`  ─────────────────────────────`);
  console.log(`  http://localhost:${PORT}\n`);
});
