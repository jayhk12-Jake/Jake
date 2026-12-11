// 서버 없이 열리는 "미리보기" 페이지용 데이터 파일을 만듭니다.
//   1) 서버를 켭니다:            cd server && npm run dev
//   2) 미리보기를 빌드합니다:     cd client && npm run build:snapshot
// 결과: client/dist-snapshot/ 폴더 (index.html + snapshot.json). 아무 정적 호스팅에 올려도 열립니다.
// 다른 주소의 서버를 쓰려면 SNAPSHOT_API=https://서버주소 를 붙입니다.
import { readFile, writeFile } from "node:fs/promises";
import { DEFAULT_WATCHLIST, VOLATILITY_DEFAULTS, paths } from "./snapshot-paths.mjs";

const API = process.env.SNAPSHOT_API || "http://localhost:4000";
const OUT = new URL("../dist-snapshot/", import.meta.url);
const RANGES = ["1mo", "6mo", "1y", "5y"];

const list = [
  "/api/status",
  "/api/commentary",
  "/api/action-plan",
  "/api/news/tokenization",
  "/api/applyhome",
  "/api/token-digest",
  "/api/macro",
  "/api/stocks/top-volume/kr",
  "/api/stocks/top-volume/us",
  paths.volatility(VOLATILITY_DEFAULTS),
  ...VOLATILITY_DEFAULTS.map((s) => paths.volatilityDetail(s)),
  "/api/net-liquidity",
  "/api/central-banks",
  "/api/global-m2",
  "/api/dxy-fx",
  paths.watchlist(DEFAULT_WATCHLIST),
  ...DEFAULT_WATCHLIST.flatMap((s) => [...RANGES.map((r) => paths.history(s, r)), paths.filings(s)]),
];

const responses = {};
for (const p of list) {
  // 하나씩 차례로 요청합니다(SEC 접속 제한을 지키기 위해).
  try {
    const res = await fetch(API + p);
    const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    responses[p] = { status: res.status, body };
    console.log(`${res.ok ? "✅" : "⚠️ "} ${p}${res.ok ? "" : ` — ${body.error}`}`);
  } catch (err) {
    console.error(`❌ ${p} — 서버에 연결할 수 없습니다 (${API}). 서버를 먼저 켜세요.`);
    process.exit(1);
  }
}

await writeFile(new URL("snapshot.json", OUT), JSON.stringify({ takenAt: new Date().toISOString(), responses }));

// 미리보기 페이지 설명(검색용) 추가
const htmlUrl = new URL("index.html", OUT);
let html = await readFile(htmlUrl, "utf8");
if (!html.includes('name="claude:search"')) {
  html = html.replace(
    "</title>",
    '</title>\n    <meta name="claude:search" content="주식 투자 대시보드의 미리보기입니다. 관심 종목 시세와 차트, SEC 공시, 국내 거래량 상위 30, 미국 거래량 상위 100(기술주·경기방어주 필터), 90·180·270일 이동평균선 기준 변동성, 데이터 연결 상태를 탭으로 봅니다. 전문 용어 옆 i 표시를 누르면 쉬운 설명이 나옵니다." />'
  );
  await writeFile(htmlUrl, html);
}
console.log(`\n미리보기 완성: client/dist-snapshot/ (${Object.keys(responses).length}개 응답 저장)`);
