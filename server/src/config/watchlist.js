// 관심 종목 기본값. 대시보드 화면에서 종목을 추가/삭제하면 브라우저에 저장되고,
// 서버에는 ?symbols=AAPL,MSFT 형태로 전달됩니다. 아래 목록은 처음 열었을 때의 기본값입니다.
// 서버 환경변수 WATCHLIST=AAPL,MSFT,... 로 기본값을 바꿀 수도 있습니다.
export const DEFAULT_WATCHLIST = (
  process.env.WATCHLIST || "SPY,QQQ,SCHD,AAPL,MSFT,NVDA,GOOGL,AMZN,000660.KS,SPCX,GLD,USDE,005930.KS,OKLO"
)
  .split(",")
  .map((s) => s.trim().toUpperCase())
  .filter(Boolean);

export const MAX_SYMBOLS = 20;

// 미국 티커(BRK-B, BF.B), 지수(^GSPC), 한국 종목(005930.KS) 정도를 허용합니다.
const SYMBOL_RE = /^[A-Z0-9^][A-Z0-9.\-=^]{0,14}$/;

export function normalizeSymbol(raw) {
  const s = String(raw || "").trim().toUpperCase();
  return SYMBOL_RE.test(s) ? s : null;
}

export function parseSymbols(query) {
  if (!query) return DEFAULT_WATCHLIST;
  const list = String(query)
    .split(",")
    .map(normalizeSymbol)
    .filter(Boolean);
  return [...new Set(list)].slice(0, MAX_SYMBOLS);
}
