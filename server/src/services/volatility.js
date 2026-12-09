// 변동성 탭 계산. 일봉 종가로 90·180·270일 이동평균선과, 가격이 그 선에서 얼마나 벌어졌다 좁혀졌는지(변동폭)를 구합니다.
// "일"은 달력 날짜가 아니라 장이 열린 날(거래일) 기준입니다. 1년 ≈ 252거래일.

export const MA_WINDOWS = [90, 180, 270];
export const TRADING_DAYS_PER_YEAR = 252;
const DISPLAY_DAYS = TRADING_DAYS_PER_YEAR; // 차트·범위 계산에 쓰는 최근 기간(약 1년)
const SLOPE_LOOKBACK = 20; // 이동평균선 방향: 20거래일(약 한 달) 전 값과 비교

/** 단순 이동평균. 앞쪽 n-1개는 계산할 수 없어 null입니다. */
export function movingAverage(values, n) {
  const out = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= n) sum -= values[i - n];
    if (i >= n - 1) out[i] = sum / n;
  }
  return out;
}

/** 표본 표준편차 */
function stdev(arr) {
  if (arr.length < 2) return null;
  const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
  const v = arr.reduce((a, b) => a + (b - mean) ** 2, 0) / (arr.length - 1);
  return Math.sqrt(v);
}

/**
 * 역사적 변동성(연환산, %): 최근 n거래일 일간 로그수익률의 표준편차 × √252 × 100.
 * 예) 20%면 "1년 동안 대략 ±20% 범위에서 움직이는 정도의 출렁임"이라는 뜻입니다.
 * 결과 배열의 i번째 = i일까지 n일 동안의 변동성 (계산 불가 구간은 null)
 */
export function rollingVolatility(closes, n) {
  const rets = closes.map((c, i) => (i === 0 ? null : Math.log(c / closes[i - 1])));
  const out = new Array(closes.length).fill(null);
  for (let i = n; i < closes.length; i++) {
    const sd = stdev(rets.slice(i - n + 1, i + 1));
    out[i] = sd == null ? null : sd * Math.sqrt(TRADING_DAYS_PER_YEAR) * 100;
  }
  return out;
}

const pct = (a, b) => (a == null || b == null || b === 0 ? null : (a / b - 1) * 100);
const round = (v, d = 2) => (v == null || !Number.isFinite(v) ? null : Number(v.toFixed(d)));

/** 정배열(가격 > 90일 > 180일 > 270일) / 역배열(반대) / 혼조 */
export function maAlignment(price, ma) {
  const [a, b, c] = MA_WINDOWS.map((w) => ma[w]);
  if ([price, a, b, c].some((v) => v == null)) return "unknown";
  if (price > a && a > b && b > c) return "bull";
  if (price < a && a < b && b < c) return "bear";
  return "mixed";
}

export const ALIGNMENT_LABELS = {
  bull: "정배열 (상승 추세)",
  bear: "역배열 (하락 추세)",
  mixed: "혼조 (추세 불분명)",
  unknown: "데이터 부족",
};

/**
 * 일봉 시계열로 변동성 요약과 차트 데이터를 만듭니다.
 * @param {{date: string, close: number}[]} series  오래된 날짜 → 최근 순
 */
export function computeVolatility(series) {
  const closes = series.map((d) => d.close);
  const n = closes.length;
  if (n < MA_WINDOWS[0] + 1) throw new Error(`가격 데이터가 너무 적습니다 (${n}거래일). 최소 ${MA_WINDOWS[0] + 1}거래일이 필요합니다.`);

  const maSeries = Object.fromEntries(MA_WINDOWS.map((w) => [w, movingAverage(closes, w)]));
  const hvSeries = Object.fromEntries(MA_WINDOWS.map((w) => [w, rollingVolatility(closes, w)]));
  const start = Math.max(0, n - DISPLAY_DAYS);
  const last = n - 1;
  const price = closes[last];

  // 이동평균선별 요약: 현재 이격도와, 최근 1년 동안 이격도가 움직인 범위(변동폭)
  const ma = {};
  const maValues = {};
  for (const w of MA_WINDOWS) {
    const value = maSeries[w][last];
    maValues[w] = value;
    const devs = [];
    for (let i = start; i <= last; i++) {
      const d = pct(closes[i], maSeries[w][i]);
      if (d != null) devs.push(d);
    }
    const deviation = pct(price, value);
    const devMin = devs.length ? Math.min(...devs) : null;
    const devMax = devs.length ? Math.max(...devs) : null;
    const prev = last - SLOPE_LOOKBACK >= 0 ? maSeries[w][last - SLOPE_LOOKBACK] : null;
    // 최근 1년 중 가격이 이 선 위에 있었던 날의 비율
    let above = 0;
    let counted = 0;
    for (let i = start; i <= last; i++) {
      if (maSeries[w][i] == null) continue;
      counted++;
      if (closes[i] > maSeries[w][i]) above++;
    }
    ma[w] = {
      value: round(value, 4),
      deviation: round(deviation),
      devMin: round(devMin),
      devMax: round(devMax),
      devAvg: round(devs.length ? devs.reduce((a, b) => a + b, 0) / devs.length : null),
      slope20: round(pct(value, prev)), // 20거래일 전보다 선이 몇 % 올라갔나/내려갔나
      daysAboveShare: counted ? round((above / counted) * 100, 0) : null,
    };
  }

  // 기간별 가격 변동폭: n거래일 동안의 최고가·최저가와 그 차이(%)
  const ranges = {};
  for (const w of MA_WINDOWS) {
    const slice = closes.slice(Math.max(0, n - w));
    const high = Math.max(...slice);
    const low = Math.min(...slice);
    ranges[w] = {
      days: slice.length,
      high: round(high, 4),
      low: round(low, 4),
      rangePct: round(pct(high, low)),
      fromHigh: round(pct(price, high)),
      fromLow: round(pct(price, low)),
      position: high > low ? round(((price - low) / (high - low)) * 100, 0) : null,
    };
  }

  const volatility = Object.fromEntries(MA_WINDOWS.map((w) => [w, round(hvSeries[w][last])]));
  const alignment = maAlignment(price, maValues);

  const chart = [];
  for (let i = start; i <= last; i++) {
    const row = { date: series[i].date, close: round(closes[i], 4) };
    for (const w of MA_WINDOWS) {
      row[`ma${w}`] = round(maSeries[w][i], 4);
      row[`dev${w}`] = round(pct(closes[i], maSeries[w][i]));
      row[`hv${w}`] = round(hvSeries[w][i]);
    }
    chart.push(row);
  }

  return {
    summary: {
      price: round(price, 4),
      asOf: series[last].date,
      tradingDays: n,
      ma,
      ranges,
      volatility,
      alignment,
      alignmentLabel: ALIGNMENT_LABELS[alignment],
    },
    chart,
  };
}
