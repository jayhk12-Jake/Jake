// 개발 환경에서는 비워두고 vite의 /api 프록시를 사용합니다.
// 프론트/백엔드를 다른 도메인에 배포할 경우 빌드 시 VITE_API_BASE=https://api.example.com 지정.
const API_BASE = import.meta.env.VITE_API_BASE || "";

// 미리보기(스냅샷) 모드: 서버 없이, 미리 저장해 둔 snapshot.json의 응답을 보여줍니다.
// `npm run build:snapshot`으로 만듭니다(client/scripts/make-snapshot.mjs 참고).
export const IS_SNAPSHOT = import.meta.env.VITE_SNAPSHOT === "1";
const SNAPSHOT_MISSING = "미리보기에는 이 데이터가 없습니다. 맥북에서 대시보드를 실행하면 볼 수 있습니다.";

let snapshotPromise = null;
export function loadSnapshot() {
  // 단일 HTML 파일(make-single-html.mjs)에는 데이터가 window.__SNAPSHOT__으로 들어 있습니다.
  if (!snapshotPromise && typeof window !== "undefined" && window.__SNAPSHOT__) {
    snapshotPromise = Promise.resolve(window.__SNAPSHOT__);
  }
  snapshotPromise ||= fetch("./snapshot.json").then((r) => {
    if (!r.ok) throw new Error("미리보기 데이터 파일(snapshot.json)을 불러오지 못했습니다.");
    return r.json();
  });
  return snapshotPromise;
}

async function getFromSnapshot(path) {
  const snap = await loadSnapshot();
  const hit = snap.responses[path.replace(/[?&]fresh=1$/, "")];
  if (!hit) throw new Error(SNAPSHOT_MISSING);
  if (hit.status >= 400) throw new Error(hit.body?.error || `요청 실패 (HTTP ${hit.status})`);
  return hit.body;
}

async function get(path) {
  if (IS_SNAPSHOT) return getFromSnapshot(path);
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`);
  } catch {
    throw new Error("대시보드 서버에 연결할 수 없습니다. 서버(server 폴더)가 실행 중인지 확인하세요.");
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json.error || `요청 실패: ${path} (HTTP ${res.status})`);
  }
  return json;
}

const enc = encodeURIComponent;

export const DEFAULT_WATCHLIST = [
  "SPY", "QQQ", "SCHD", "AAPL", "MSFT", "NVDA", "GOOGL", "AMZN",
  "000660.KS", // SK하이닉스
  "SPCX", // 스페이스X
  "GLD", // SPDR 골드 쉐어즈 ETF
  "USDE", // 스테이블코인X
  "005930.KS", // 삼성전자
  "OKLO", // 오클로
];
// 변동성 탭 기본 종목 (server/src/routes/volatility.js의 VOLATILITY_DEFAULTS와 같게)
export const VOLATILITY_DEFAULTS = [
  "^KS11", "^KQ11", "005930.KS", "000660.KS", "^GSPC", "^IXIC", "SPY", "QQQ", "AAPL", "NVDA",
  "SPCX", "GLD", "USDE", "OKLO",
];

export const paths = {
  watchlist: (symbols) => `/api/watchlist?symbols=${enc(symbols.join(","))}`,
  volatility: (symbols) => `/api/volatility?symbols=${enc(symbols.join(","))}`,
  volatilityDetail: (symbol) => `/api/volatility/${enc(symbol)}`,
  history: (symbol, range) => `/api/stock/${enc(symbol)}/history?range=${enc(range)}`,
  filings: (symbol) => `/api/stock/${enc(symbol)}/filings`,
};

// 미리보기에서는 기본 관심 종목 응답에서 고른 종목만 추려 보여줍니다(추가한 종목은 "없음"으로 표시).
async function snapshotWatchlist(symbols) {
  const all = await getFromSnapshot(paths.watchlist(DEFAULT_WATCHLIST));
  const bySymbol = new Map(all.rows.map((r) => [r.symbol, r]));
  return {
    ...all,
    rows: symbols.map((s) => bySymbol.get(s) || { ok: false, symbol: s, error: SNAPSHOT_MISSING }),
  };
}

// 미리보기에서는 기본 종목 응답에서 고른 종목만 추려 보여줍니다.
async function snapshotVolatility(symbols) {
  const all = await getFromSnapshot(paths.volatility(VOLATILITY_DEFAULTS));
  const bySymbol = new Map(all.rows.map((r) => [r.symbol, r]));
  return {
    ...all,
    rows: symbols.map((s) => bySymbol.get(s) || { ok: false, symbol: s, error: SNAPSHOT_MISSING }),
  };
}

export const api = {
  // 유동성 탭
  netLiquidity: () => get("/api/net-liquidity"),
  centralBanks: () => get("/api/central-banks"),
  globalM2: () => get("/api/global-m2"),
  dxyFx: () => get("/api/dxy-fx"),
  // 국내 거래량 / 미국 거래량 탭
  topVolumeKr: () => get("/api/stocks/top-volume/kr"),
  topVolumeUs: () => get("/api/stocks/top-volume/us"),
  // 변동성 탭
  volatility: (symbols) => (IS_SNAPSHOT ? snapshotVolatility(symbols) : get(paths.volatility(symbols))),
  volatilityDetail: (symbol) => get(paths.volatilityDetail(symbol)),
  // 관심 종목 탭
  watchlist: (symbols) => (IS_SNAPSHOT ? snapshotWatchlist(symbols) : get(paths.watchlist(symbols))),
  history: (symbol, range) => get(paths.history(symbol, range)),
  filings: (symbol) => get(paths.filings(symbol)),
  // 경제지표 탭
  macro: () => get("/api/macro"),
  // 시사점 탭: 해설 글(없으면 오류 → 화면에서 숨김)
  commentary: () => get("/api/commentary"),
  // 자산토큰화 뉴스 탭
  tokenNews: () => get("/api/news/tokenization"),
  tokenDigest: () => get("/api/token-digest"),
  // 청약 탭
  applyhome: () => get("/api/applyhome"),
  applyhomeDetail: (kind, houseManageNo, pblancNo) => get(`/api/applyhome/${enc(kind)}/${enc(houseManageNo)}/${enc(pblancNo)}`),
  // 투자 포인트 탭: Claude가 쓴 오늘의 액션(없으면 숨김)
  actionPlan: () => get("/api/action-plan"),
  // 연결 상태 탭
  status: (fresh = false) => get(`/api/status${fresh ? "?fresh=1" : ""}`),
};
