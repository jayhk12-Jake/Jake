import fetch from "node-fetch";
import { withCache } from "./cache.js";

// 비공식 소스: Yahoo Finance의 screener 엔드포인트("most_actives" = 당일 거래량 상위, 최대 100개 확인). 공식 API가 아니므로
// 언제든 구조/차단 정책이 바뀔 수 있습니다. 실패 시 상위 라우트에서 에러로 처리됩니다.
const YAHOO_SCREENER_URL =
  "https://query1.finance.yahoo.com/v1/finance/screener/predefined/saved";
const TTL_MS = 30 * 60 * 1000; // 30분 캐시

export async function fetchGlobalTopVolume(limit = 100) {
  const { value } = await withCache(`yahoo:top-volume:${limit}`, TTL_MS, async () => {
    const url = new URL(YAHOO_SCREENER_URL);
    url.searchParams.set("formatted", "true");
    url.searchParams.set("lang", "en-US");
    url.searchParams.set("region", "US");
    url.searchParams.set("scrIds", "most_actives");
    url.searchParams.set("count", String(limit));

    const res = await fetch(url, {
      timeout: 15000,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
        Accept: "application/json",
      },
    });
    if (!res.ok) {
      throw new Error(`Yahoo Finance 요청 실패: HTTP ${res.status}`);
    }
    const json = await res.json();
    const quotes = json?.finance?.result?.[0]?.quotes || [];
    if (quotes.length === 0) {
      throw new Error("Yahoo Finance 응답에서 종목 목록을 찾지 못했습니다");
    }
    return quotes.slice(0, limit).map((q, i) => ({
      rank: i + 1,
      symbol: q.symbol,
      name: q.shortName || q.longName || q.symbol,
      price: q.regularMarketPrice?.raw ?? null,
      changePct: q.regularMarketChangePercent?.raw ?? null,
      volume: q.regularMarketVolume?.raw ?? null,
      marketCap: q.marketCap?.raw ?? null, // 시가총액(달러)
      exchange: q.fullExchangeName || null,
    }));
  });
  return value;
}

// ---------------------------------------------------------------------------
// 관심 종목 시세/차트: Yahoo Finance chart 엔드포인트 (비공식).
// 별도 인증(crumb) 없이 일별 가격과 종목 기본 정보(meta)를 함께 받을 수 있습니다.
// ---------------------------------------------------------------------------
const YAHOO_CHART_URL = "https://query1.finance.yahoo.com/v8/finance/chart/";
const CHART_TTL_MS = 10 * 60 * 1000; // 10분 캐시

export const CHART_RANGES = {
  "1mo": "1d",
  "6mo": "1d",
  "1y": "1d",
  "5y": "1wk",
};

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
  Accept: "application/json",
};

/**
 * 종목의 가격 이력과 기본 정보를 가져옵니다.
 * @returns {Promise<{meta: object, series: {date: string, close: number}[]}>}
 */
export async function fetchChart(symbol, range = "1y", interval = CHART_RANGES[range]) {
  if (!CHART_RANGES[range] || !["1d", "1wk"].includes(interval)) {
    throw new Error(`지원하지 않는 기간입니다: ${range}`);
  }

  const { value } = await withCache(`yahoo:chart:${symbol}:${range}:${interval}`, CHART_TTL_MS, async () => {
    const url = new URL(YAHOO_CHART_URL + encodeURIComponent(symbol));
    url.searchParams.set("range", range);
    url.searchParams.set("interval", interval);
    url.searchParams.set("includePrePost", "false");

    const res = await fetch(url, { timeout: 15000, headers: BROWSER_HEADERS });
    if (res.status === 404) throw new Error(`종목을 찾을 수 없습니다: ${symbol}`);
    if (!res.ok) throw new Error(`Yahoo Finance 요청 실패 (${symbol}): HTTP ${res.status}`);

    const json = await res.json();
    const result = json?.chart?.result?.[0];
    if (!result) {
      const msg = json?.chart?.error?.description || "응답 형식이 예상과 다릅니다";
      throw new Error(`Yahoo Finance 오류 (${symbol}): ${msg}`);
    }
    return parseChartResult(result);
  });
  return value;
}

export function parseChartResult(result) {
  const timestamps = result.timestamp || [];
  const closes = result.indicators?.quote?.[0]?.close || [];
  const tz = result.meta?.exchangeTimezoneName || "America/New_York";
  const dateFmt = new Intl.DateTimeFormat("en-CA", { timeZone: tz }); // YYYY-MM-DD

  const series = [];
  timestamps.forEach((ts, i) => {
    const close = closes[i];
    if (close == null || Number.isNaN(close)) return;
    series.push({ date: dateFmt.format(new Date(ts * 1000)), close });
  });
  return { meta: result.meta || {}, series };
}

function pctChange(from, to) {
  if (from == null || to == null || from === 0) return null;
  return ((to - from) / from) * 100;
}

/** 1년 일봉을 바탕으로 관심 종목 표에 필요한 요약 수치를 만듭니다. */
export function summarizeQuote(symbol, { meta, series }) {
  const n = series.length;
  const last = series[n - 1] ?? null;
  const price = meta.regularMarketPrice ?? last?.close ?? null;
  const prevClose = n >= 2 ? series[n - 2].close : meta.chartPreviousClose ?? null;
  const at = (daysBack) => (n > daysBack ? series[n - 1 - daysBack].close : null);

  return {
    symbol,
    name: meta.longName || meta.shortName || symbol,
    currency: meta.currency || null,
    exchange: meta.fullExchangeName || meta.exchangeName || null,
    type: meta.instrumentType || null,
    price,
    changePct: pctChange(prevClose, price),
    return1m: pctChange(at(21), price), // 약 21거래일 = 1개월
    return1y: pctChange(series[0]?.close, price),
    high52: meta.fiftyTwoWeekHigh ?? (n ? Math.max(...series.map((d) => d.close)) : null),
    low52: meta.fiftyTwoWeekLow ?? (n ? Math.min(...series.map((d) => d.close)) : null),
    asOf: last?.date ?? null,
    sparkline: series.slice(-60).map((d) => d.close),
  };
}

async function pingJson(url) {
  let res;
  try {
    res = await fetch(url, { timeout: 15000, headers: BROWSER_HEADERS });
  } catch (err) {
    throw new Error(`접속 실패: ${err.code || err.type || "network_error"}`);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** 연결 점검용: 캐시 없이 애플 최근 5일 시세를 요청합니다. */
export async function pingYahooChart() {
  const url = new URL(YAHOO_CHART_URL + "AAPL");
  url.searchParams.set("range", "5d");
  url.searchParams.set("interval", "1d");
  const json = await pingJson(url);
  const { meta, series } = parseChartResult(json?.chart?.result?.[0] || {});
  if (!series.length) throw new Error("응답에 가격 데이터가 없습니다");
  return `AAPL $${meta.regularMarketPrice ?? series[series.length - 1].close}`;
}

/** 연결 점검용: 거래량 순위(screener)가 응답하는지 확인합니다. */
export async function pingYahooScreener() {
  const url = new URL(YAHOO_SCREENER_URL);
  url.searchParams.set("scrIds", "most_actives");
  url.searchParams.set("count", "1");
  url.searchParams.set("region", "US");
  url.searchParams.set("lang", "en-US");
  const json = await pingJson(url);
  const q = json?.finance?.result?.[0]?.quotes?.[0];
  if (!q) throw new Error("응답에 종목이 없습니다");
  return `거래량 1위 ${q.symbol}`;
}
