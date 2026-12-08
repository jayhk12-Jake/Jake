// FRED(https://fred.stlouisfed.org) 시리즈 ID 매핑.
// 일부 ID(특히 중앙은행 대차대조표/M2 계열)는 FRED에서 개편/중단될 수 있으므로,
// 데이터가 비정상적으로 보이면 아래 ID를 FRED 사이트에서 검색해 갱신하세요.

export const FED_NET_LIQUIDITY = {
  fedAssets: "WALCL", // Fed 총자산 (주간, 백만 달러)
  tga: "WTREGEN", // 재무부 일반계정 (TGA, 주간, 백만 달러)
  rrp: "RRPONTSYD", // 익일 역레포 (일간, 십억 달러)
};

// 주요국 중앙은행 총자산 (자국 통화 기준). USD 환산을 위해 fxSeries 필요.
export const CENTRAL_BANKS = [
  { id: "fed", label: "Fed (미국)", series: "WALCL", unit: "USD_MM", fxSeries: null },
  { id: "ecb", label: "ECB (유럽)", series: "ECBASSETSW", unit: "EUR_MM", fxSeries: "DEXUSEU", fxDirection: "multiply" },
  { id: "boj", label: "BOJ (일본)", series: "JPNASSETS", unit: "JPY_100M", fxSeries: "DEXJPUS", fxDirection: "divide" },
  // PBOC(중국 인민은행) 총자산(CHNASSETS)은 FRED에서 삭제되어 뺐습니다(2026-12 확인, FRED 검색에도 대체 시리즈 없음).
  // 다른 출처를 찾으면 아래 형식으로 다시 넣을 수 있습니다.
  // { id: "pboc", label: "PBOC (중국)", series: "...", unit: "CNY_MM", fxSeries: "DEXCHUS", fxDirection: "divide" },
];

// 주요국 통화량 증가율 (전년 같은 달 대비 %).
// 예전에는 각국 M2 "금액"을 달러로 바꿔 합쳤지만, FRED가 유로존·일본 금액 시리즈 갱신을 2023-11에,
// 중국은 2018-12에 중단해(2026-12 확인) 지금도 갱신되는 "증가율" 시리즈로 바꿨습니다. 중국은 대체 시리즈가 없어 뺐습니다.
// transform: "yoy" → 금액 시리즈를 받아 전년비 %로 계산 / 없으면 이미 전년비 %인 시리즈
export const MONEY_GROWTH = [
  { id: "us", label: "미국 M2", series: "M2SL", transform: "yoy", limit: 150 },
  { id: "eu", label: "유로존 M3", series: "EA19MABMM301GYSAM", limit: 130 },
  { id: "jp", label: "일본 M3", series: "JPNMABMM301GYSAM", limit: 130 },
];

export const DXY_SERIES = "DTWEXBGS"; // ICE DXY 자체는 FRED 미제공. 무역가중 달러지수(Broad)로 대체.

export const FX_PAIRS = [
  { id: "usdkrw", label: "USD/KRW", series: "DEXKOUS", invert: false },
  { id: "usdjpy", label: "USD/JPY", series: "DEXJPUS", invert: false },
  { id: "eurusd", label: "EUR/USD", series: "DEXUSEU", invert: false },
  { id: "usdcny", label: "USD/CNY", series: "DEXCHUS", invert: false },
];

// 거시경제 지표 (경제지표 탭). transform: "yoy"는 전년 같은 달 대비 상승률(%)로 바꿔 보여줍니다.
// 금리·실업률·물가처럼 이미 %인 지표는 변화량을 %p(퍼센트포인트)로 표시합니다.
export const MACRO_INDICATORS = [
  { id: "fedRate", label: "미 기준금리 (상단)", series: "DFEDTARU", unit: "%", limit: 800, desc: "FOMC 목표금리 상단" },
  { id: "ust2y", label: "미 국채 2년", series: "DGS2", unit: "%", limit: 520 },
  { id: "ust10y", label: "미 국채 10년", series: "DGS10", unit: "%", limit: 520 },
  { id: "spread", label: "장단기 금리차 (10년−2년)", series: "T10Y2Y", unit: "%p", limit: 520, desc: "마이너스면 경기침체 신호로 해석" },
  { id: "cpi", label: "소비자물가 (CPI, 전년비)", series: "CPIAUCSL", unit: "%", transform: "yoy", limit: 40 },
  { id: "coreCpi", label: "근원 CPI (전년비)", series: "CPILFESL", unit: "%", transform: "yoy", limit: 40, desc: "식품·에너지 제외" },
  { id: "unrate", label: "실업률", series: "UNRATE", unit: "%", limit: 40 },
  { id: "vix", label: "VIX (변동성 지수)", series: "VIXCLS", unit: "pt", limit: 520, desc: "20 이상이면 시장 불안" },
];

// 금리 추이 차트에 함께 그릴 시리즈 (MACRO_INDICATORS의 id)
export const RATE_CHART_IDS = ["fedRate", "ust2y", "ust10y"];
