// 개발 환경에서는 비워두고 vite의 /api 프록시를 사용합니다.
// 프론트/백엔드를 다른 도메인에 배포할 경우 빌드 시 VITE_API_BASE=https://api.example.com 지정.
const API_BASE = import.meta.env.VITE_API_BASE || "";

async function get(path) {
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

export const api = {
  // 유동성 탭
  netLiquidity: () => get("/api/net-liquidity"),
  centralBanks: () => get("/api/central-banks"),
  globalM2: () => get("/api/global-m2"),
  dxyFx: () => get("/api/dxy-fx"),
  // 거래량 순위 탭
  topVolume: () => get("/api/stocks/top-volume"),
  // 관심 종목 탭
  watchlist: (symbols) => get(`/api/watchlist?symbols=${enc(symbols.join(","))}`),
  history: (symbol, range) => get(`/api/stock/${enc(symbol)}/history?range=${enc(range)}`),
  filings: (symbol) => get(`/api/stock/${enc(symbol)}/filings`),
  // 경제지표 탭
  macro: () => get("/api/macro"),
  // 연결 상태 탭
  status: (fresh = false) => get(`/api/status${fresh ? "?fresh=1" : ""}`),
};
