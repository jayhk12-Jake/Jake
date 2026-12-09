import { Router } from "express";
import { fetchChart } from "../services/yahoo.js";
import { computeVolatility, MA_WINDOWS } from "../services/volatility.js";
import { normalizeSymbol, MAX_SYMBOLS } from "../config/watchlist.js";

const router = Router();

// 변동성 탭 기본 종목: 한국·미국 대표 지수와 대형주. 화면에서 다른 종목을 추가할 수 있습니다.
export const VOLATILITY_DEFAULTS = ["^KS11", "^KQ11", "005930.KS", "000660.KS", "^GSPC", "^IXIC", "SPY", "QQQ", "AAPL", "NVDA"];

// Yahoo가 영어로 주는 이름 대신 보여줄 한국어 이름
const KOREAN_NAMES = {
  "^KS11": "코스피 지수",
  "^KQ11": "코스닥 지수",
  "^GSPC": "S&P 500 지수",
  "^IXIC": "나스닥 종합지수",
  "^DJI": "다우존스 지수",
  "005930.KS": "삼성전자",
  "000660.KS": "SK하이닉스",
  SPY: "SPDR S&P 500 ETF",
  QQQ: "인베스코 QQQ (나스닥100 ETF)",
};

// 270일선 + 최근 1년을 보려면 500거래일 이상이 필요해 5년치 일봉을 받습니다.
async function load(symbol) {
  const { meta, series } = await fetchChart(symbol, "5y", "1d");
  const { summary, chart } = computeVolatility(series);
  return {
    symbol,
    name: KOREAN_NAMES[symbol] || meta.longName || meta.shortName || symbol,
    currency: meta.currency || null,
    type: meta.instrumentType || null,
    summary,
    chart,
  };
}

function parseList(query) {
  if (!query) return VOLATILITY_DEFAULTS;
  const list = String(query).split(",").map(normalizeSymbol).filter(Boolean);
  return [...new Set(list)].slice(0, MAX_SYMBOLS);
}

// 여러 종목의 요약(차트 제외). ?symbols=^KS11,AAPL
router.get("/volatility", async (req, res) => {
  const symbols = parseList(req.query.symbols);
  const results = await Promise.allSettled(symbols.map(load));
  const rows = results.map((r, i) =>
    r.status === "fulfilled"
      ? { ok: true, symbol: r.value.symbol, name: r.value.name, currency: r.value.currency, type: r.value.type, ...r.value.summary }
      : { ok: false, symbol: symbols[i], error: r.reason?.message }
  );
  if (rows.length > 0 && rows.every((r) => !r.ok)) return res.status(502).json({ error: rows[0].error });
  res.json({ windows: MA_WINDOWS, defaults: VOLATILITY_DEFAULTS, source: "Yahoo Finance (비공식) 일봉 종가", rows });
});

// 한 종목의 요약 + 최근 1년 차트 데이터
router.get("/volatility/:symbol", async (req, res) => {
  const symbol = normalizeSymbol(req.params.symbol);
  if (!symbol) return res.status(400).json({ error: "종목 코드 형식이 올바르지 않습니다" });
  try {
    res.json({ windows: MA_WINDOWS, ...(await load(symbol)) });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

export default router;
