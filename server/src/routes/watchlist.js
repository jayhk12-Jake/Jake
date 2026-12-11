import { Router } from "express";
import { fetchChart, summarizeQuote, CHART_RANGES } from "../services/yahoo.js";
import { fetchRecentFilings } from "../services/sec.js";
import { parseSymbols, normalizeSymbol, DEFAULT_WATCHLIST } from "../config/watchlist.js";
import { KOREAN_NAMES } from "../config/names.js";

const router = Router();

const withKoreanName = (row) => ({ ...row, name: KOREAN_NAMES[row.symbol] || row.name });

// 관심 종목 시세 요약. ?symbols=AAPL,MSFT (없으면 기본 목록)
// 종목 하나가 실패해도 나머지는 보여주도록 종목별로 ok/error를 돌려줍니다.
router.get("/watchlist", async (req, res) => {
  const symbols = parseSymbols(req.query.symbols);
  const results = await Promise.allSettled(symbols.map((s) => fetchChart(s, "1y")));

  const rows = results.map((r, i) =>
    r.status === "fulfilled"
      ? withKoreanName({ ok: true, ...summarizeQuote(symbols[i], r.value) })
      : { ok: false, symbol: symbols[i], error: r.reason?.message }
  );

  if (rows.length > 0 && rows.every((r) => !r.ok)) {
    return res.status(502).json({ error: rows[0].error });
  }
  res.json({ defaults: DEFAULT_WATCHLIST, rows });
});

function requireSymbol(req, res) {
  const symbol = normalizeSymbol(req.params.symbol);
  if (!symbol) res.status(400).json({ error: "종목 코드 형식이 올바르지 않습니다" });
  return symbol;
}

// 종목 가격 차트. ?range=1mo|6mo|1y|5y
router.get("/stock/:symbol/history", async (req, res) => {
  const symbol = requireSymbol(req, res);
  if (!symbol) return;
  const range = CHART_RANGES[req.query.range] ? req.query.range : "1y";
  try {
    const { meta, series } = await fetchChart(symbol, range);
    res.json({
      symbol,
      range,
      name: KOREAN_NAMES[symbol] || meta.longName || meta.shortName || symbol,
      currency: meta.currency || null,
      series,
    });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

// SEC 최근 주요 공시
router.get("/stock/:symbol/filings", async (req, res) => {
  const symbol = requireSymbol(req, res);
  if (!symbol) return;
  try {
    res.json(await fetchRecentFilings(symbol));
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

export default router;
