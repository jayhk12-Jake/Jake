// 미리보기 데이터의 주소 규칙. client/src/api.js의 paths와 반드시 같아야 합니다
// (화면이 이 주소를 열쇠로 snapshot.json에서 응답을 찾습니다).
const enc = encodeURIComponent;

export const DEFAULT_WATCHLIST = [
  "SPY", "QQQ", "SCHD", "AAPL", "MSFT", "NVDA", "GOOGL", "AMZN",
  "000660.KS", "SPCX", "GLD", "USDE", "005930.KS", "OKLO",
];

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
