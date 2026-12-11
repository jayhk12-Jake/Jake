import fetch from "node-fetch";
import { withCache } from "./cache.js";

// 자산 토큰화 뉴스 (Yahoo Finance, 비공식).
// Yahoo는 "키워드" 뉴스 검색을 지원하지 않고 종목별 최신 뉴스만 줍니다. 그래서 토큰화와 관련된 회사들의
// 최신 뉴스를 모은 뒤, 제목에 토큰화·스테이블코인·블록체인 관련 단어가 있는 기사만 골라냅니다.
// (Investing.com은 공개 API가 없고 자동 수집을 허용하지 않아 쓰지 않습니다.)
const SEARCH_URL = "https://query1.finance.yahoo.com/v1/finance/search";
const TTL_MS = 30 * 60 * 1000; // 30분 캐시
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

// 토큰화와 관련된 회사 (이 회사들의 뉴스에서 관련 기사를 찾습니다)
export const TOKENIZATION_SOURCES = [
  { symbol: "NDAQ", name: "나스닥 (거래소)" },
  { symbol: "ICE", name: "ICE (뉴욕증권거래소 모회사)" },
  { symbol: "BLK", name: "블랙록 (토큰화 펀드 BUIDL)" },
  { symbol: "BK", name: "BNY (수탁 은행)" },
  { symbol: "STT", name: "스테이트스트리트 (수탁 은행)" },
  { symbol: "JPM", name: "JP모건 (블록체인 Kinexys)" },
  { symbol: "GS", name: "골드만삭스" },
  { symbol: "SCHW", name: "찰스슈왑" },
  { symbol: "COIN", name: "코인베이스" },
  { symbol: "HOOD", name: "로빈후드 (토큰화 주식)" },
  { symbol: "CRCL", name: "서클 (스테이블코인 USDC)" },
  { symbol: "GLXY", name: "갤럭시 디지털" },
  { symbol: "FIGR", name: "피겨 (블록체인 대출·증권)" },
  { symbol: "MSTR", name: "스트래티지" },
];

// 분류: 제목에 있는 단어로 판단 (위에서부터 먼저 맞는 것)
export const NEWS_CATEGORIES = [
  { id: "tokenization", label: "자산 토큰화", re: /tokeni[sz]|real[- ]world asset|\bRWAs?\b|BUIDL|tokenised|tokenized/i },
  { id: "stablecoin", label: "스테이블코인", re: /stablecoin|\bUSDC\b|\bUSDT\b|\bPYUSD\b/i },
  { id: "infra", label: "블록체인·디지털자산 인프라", re: /on-?chain|blockchain|digital asset|\btokens?\b|distributed ledger|\bDLT\b/i },
];

export function classifyTitle(title) {
  return NEWS_CATEGORIES.find((c) => c.re.test(title || ""))?.id ?? null;
}

async function fetchTickerNews(symbol) {
  const url = new URL(SEARCH_URL);
  url.searchParams.set("q", symbol);
  url.searchParams.set("quotesCount", "0");
  url.searchParams.set("newsCount", "30");
  const res = await fetch(url, { timeout: 15000, headers: { "User-Agent": BROWSER_UA, Accept: "application/json" } });
  if (!res.ok) throw new Error(`Yahoo Finance 뉴스 요청 실패 (${symbol}): HTTP ${res.status}`);
  const json = await res.json();
  return json.news || [];
}

/** 관련 회사 뉴스에서 토큰화 관련 기사만 골라 최신순으로 돌려줍니다. */
export function pickTokenizationNews(newsBySymbol, limit = 40) {
  const byId = new Map();
  for (const { symbol, news } of newsBySymbol) {
    for (const n of news) {
      const category = classifyTitle(n.title);
      if (!category) continue;
      const key = n.uuid || n.link;
      const existing = byId.get(key);
      if (existing) {
        if (!existing.relatedSymbols.includes(symbol)) existing.relatedSymbols.push(symbol);
        continue;
      }
      byId.set(key, {
        id: key,
        title: n.title,
        publisher: n.publisher || null,
        link: n.link || null,
        publishedAt: n.providerPublishTime ? new Date(n.providerPublishTime * 1000).toISOString() : null,
        category,
        relatedSymbols: [symbol, ...(n.relatedTickers || []).filter((t) => t !== symbol)].slice(0, 4),
        thumbnail: n.thumbnail?.resolutions?.find((r) => r.tag === "140x140")?.url || null,
      });
    }
  }
  return [...byId.values()].sort((a, b) => (b.publishedAt || "").localeCompare(a.publishedAt || "")).slice(0, limit);
}

export async function fetchTokenizationNews() {
  const { value } = await withCache("yahoo:news:tokenization", TTL_MS, async () => {
    const settled = await Promise.allSettled(TOKENIZATION_SOURCES.map((s) => fetchTickerNews(s.symbol)));
    const ok = [];
    const failed = [];
    settled.forEach((r, i) => {
      if (r.status === "fulfilled") ok.push({ symbol: TOKENIZATION_SOURCES[i].symbol, news: r.value });
      else failed.push(TOKENIZATION_SOURCES[i].symbol);
    });
    if (ok.length === 0) throw new Error("Yahoo Finance 뉴스를 하나도 받지 못했습니다");
    const items = pickTokenizationNews(ok);
    const counts = Object.fromEntries(NEWS_CATEGORIES.map((c) => [c.id, items.filter((i) => i.category === c.id).length]));
    return {
      fetchedAt: new Date().toISOString(),
      scanned: ok.reduce((x, s) => x + s.news.length, 0),
      failed,
      categories: NEWS_CATEGORIES.map(({ id, label }) => ({ id, label, count: counts[id] })),
      sources: TOKENIZATION_SOURCES,
      items,
    };
  });
  return value;
}
