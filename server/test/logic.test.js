// 계산 로직 자동 테스트 (외부 인터넷 없이 실행됩니다).
//   cd server
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseChartResult, summarizeQuote } from "../src/services/yahoo.js";
import { parseRecentFilings, classifySic } from "../src/services/sec.js";
import { rankByVolume } from "../src/services/krx.js";
import { toYoY, mergeDaily } from "../src/routes/macro.js";
import { mergeMonthly } from "../src/routes/m2.js";
import { parseSymbols, normalizeSymbol } from "../src/config/watchlist.js";

const DAY = 86400;

function sampleChart() {
  const start = Date.UTC(2025, 11, 1, 20) / 1000; // 미국 장 마감 무렵
  const timestamp = Array.from({ length: 30 }, (_, i) => start + i * DAY);
  const close = timestamp.map((_, i) => (i === 5 ? null : 100 + i)); // 5번째 날은 값 없음
  return {
    meta: {
      currency: "USD",
      longName: "Test Inc.",
      regularMarketPrice: 129,
      fiftyTwoWeekHigh: 140,
      fiftyTwoWeekLow: 90,
      exchangeTimezoneName: "America/New_York",
    },
    timestamp,
    indicators: { quote: [{ close }] },
  };
}

test("Yahoo 차트: 빈 값을 빼고 거래소 시간대 날짜로 바꾼다", () => {
  const { series } = parseChartResult(sampleChart());
  assert.equal(series.length, 29);
  assert.equal(series[0].date, "2025-12-01");
});

test("관심 종목 요약: 등락률·1개월 수익률·52주 범위", () => {
  const q = summarizeQuote("TEST", parseChartResult(sampleChart()));
  assert.equal(q.price, 129);
  assert.ok(Math.abs(q.changePct - ((129 - 128) / 128) * 100) < 1e-9);
  assert.ok(Math.abs(q.return1m - ((129 - 108) / 108) * 100) < 1e-9); // 21거래일 전 = 108
  assert.equal(q.high52, 140);
  assert.equal(q.low52, 90);
});

test("SEC 공시: 주요 공시만 골라 원문 주소를 만든다", () => {
  const subs = {
    filings: {
      recent: {
        form: ["4", "8-K", "10-Q", "10-K"],
        filingDate: ["2026-12-01", "2026-11-01", "2026-10-31", "2026-09-30"],
        reportDate: ["", "2026-10-30", "2026-09-27", "2026-09-27"],
        accessionNumber: ["0000320193-26-000001", "0000320193-26-000002", "0000320193-26-000003", "0000320193-26-000004"],
        primaryDocument: ["a.xml", "b.htm", "c.htm", "e.htm"],
      },
    },
  };
  const rows = parseRecentFilings(320193, subs);
  assert.deepEqual(rows.map((r) => r.form), ["8-K", "10-Q", "10-K"]);
  assert.equal(rows[0].url, "https://www.sec.gov/Archives/edgar/data/320193/000032019326000002/b.htm");
});

test("업종 분류: SIC 코드로 기술주/경기방어주/기타", () => {
  assert.equal(classifySic(3674), "tech"); // 반도체 (엔비디아)
  assert.equal(classifySic(3571), "tech"); // 컴퓨터 (애플)
  assert.equal(classifySic(7372), "tech"); // 소프트웨어 (MS)
  assert.equal(classifySic(2834), "defensive"); // 의약품 (화이자)
  assert.equal(classifySic(2080), "defensive"); // 음료 (코카콜라)
  assert.equal(classifySic(4911), "defensive"); // 전력
  assert.equal(classifySic(5331), "defensive"); // 할인점 (월마트)
  assert.equal(classifySic(3711), "other"); // 자동차 (테슬라)
  assert.equal(classifySic(6022), "other"); // 은행
  assert.equal(classifySic(null), "unknown"); // ETF 등
});

test("국내 거래량 순위: 코넥스 제외, 거래량 내림차순", () => {
  const items = [
    { srtnCd: "000001", itmsNm: "가", mrktCtg: "KOSPI", clpr: "1000", fltRt: "1.5", trqu: "500", trPrc: "500000" },
    { srtnCd: "000002", itmsNm: "나", mrktCtg: "KOSDAQ", clpr: "2000", fltRt: "-0.5", trqu: "900", trPrc: "1800000" },
    { srtnCd: "000003", itmsNm: "다", mrktCtg: "KONEX", clpr: "3000", fltRt: "0", trqu: "99999", trPrc: "1" },
  ];
  const rows = rankByVolume(items, 30);
  assert.deepEqual(rows.map((r) => r.name), ["나", "가"]);
  assert.equal(rows[0].rank, 1);
  assert.equal(rows[0].changePct, -0.5);
});

test("물가 전년비: 1년 전 같은 달과 비교", () => {
  const obs = [];
  for (let y = 2024; y <= 2025; y++)
    for (let m = 1; m <= 12; m++) obs.push({ date: `${y}-${String(m).padStart(2, "0")}-01`, value: y === 2024 ? 300 : 309 });
  const yoy = toYoY(obs);
  assert.equal(yoy.length, 12);
  assert.ok(Math.abs(yoy[0].value - 3) < 1e-9);
});

test("금리 병합: 빈 날은 직전 값으로 채운다", () => {
  const merged = mergeDaily(
    {
      ust10y: [{ date: "2026-01-02", value: 4.1 }, { date: "2026-01-05", value: 4.2 }],
      fedRate: [{ date: "2026-01-01", value: 4.5 }, { date: "2026-01-04", value: 4.25 }],
    },
    "ust10y"
  );
  assert.deepEqual(merged, [
    { date: "2026-01-02", ust10y: 4.1, fedRate: 4.5 },
    { date: "2026-01-05", ust10y: 4.2, fedRate: 4.25 },
  ]);
});

test("통화량 증가율 차트: 같은 달끼리 묶고 기간 밖은 뺀다", () => {
  const rows = mergeMonthly(
    [
      { id: "us", series: [{ date: "2020-01-01", value: 9 }, { date: "2026-01-01", value: 4.5 }] },
      { id: "jp", series: [{ date: "2026-01-01", value: 1.2 }, { date: "2026-02-01", value: 1.1 }] },
    ],
    "2025-01-01"
  );
  assert.deepEqual(rows, [
    { date: "2026-01-01", us: 4.5, jp: 1.2 },
    { date: "2026-02-01", jp: 1.1 },
  ]);
});

test("종목 코드 검사: 이상한 입력은 걸러낸다", () => {
  assert.deepEqual(parseSymbols("aapl, brk-b,005930.ks,^gspc,DROP TABLE,aapl"), ["AAPL", "BRK-B", "005930.KS", "^GSPC"]);
  assert.equal(normalizeSymbol("../etc"), null);
});

test("parseDataGoKr: JSON/XML 인증 오류와 정상 응답을 해석", async () => {
  const { parseDataGoKr } = await import("../src/services/krx.js");
  const jsonErr = JSON.stringify({ OpenAPI_ServiceResponse: { cmmMsgHeader: { errMsg: "SERVICE_KEY_IS_NOT_REGISTERED_ERROR", returnAuthMsg: "등록되지 않은 서비스키" } } });
  assert.throws(() => parseDataGoKr(jsonErr, 403), /등록되지 않은 서비스키/);
  const xmlErr = "<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE ERROR</errMsg><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>";
  assert.throws(() => parseDataGoKr(xmlErr, 200), /등록되지 않은 서비스키/);
  const ok = JSON.stringify({ response: { header: { resultCode: "00" }, body: { items: { item: { srtnCd: "005930" } } } } });
  assert.deepEqual(parseDataGoKr(ok, 200), [{ srtnCd: "005930" }]);
});

test("movingAverage: 앞쪽은 null, 이후는 n일 평균", async () => {
  const { movingAverage } = await import("../src/services/volatility.js");
  assert.deepEqual(movingAverage([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4]);
});

test("rollingVolatility: 일정한 비율로 오르면 변동성 0, 출렁이면 0보다 큼", async () => {
  const { rollingVolatility } = await import("../src/services/volatility.js");
  const steady = Array.from({ length: 30 }, (_, i) => 100 * 1.01 ** i);
  assert.ok(Math.abs(rollingVolatility(steady, 20).at(-1)) < 1e-9);
  const zigzag = Array.from({ length: 30 }, (_, i) => (i % 2 ? 110 : 100));
  assert.ok(rollingVolatility(zigzag, 20).at(-1) > 100);
});

test("computeVolatility: 꾸준한 상승은 정배열, 하락은 역배열", async () => {
  const { computeVolatility } = await import("../src/services/volatility.js");
  const mk = (f) => Array.from({ length: 600 }, (_, i) => ({ date: `d${i}`, close: f(i) }));
  const up = computeVolatility(mk((i) => 100 + i));
  assert.equal(up.summary.alignment, "bull");
  assert.equal(up.chart.length, 252);
  assert.ok(up.summary.ma[90].deviation > 0);
  assert.equal(up.summary.ranges[90].position, 100);
  // 90일 단순평균: 마지막 90개(510~599 → 610~699)의 평균 = 654.5
  assert.equal(up.summary.ma[90].value, 654.5);
  assert.equal(computeVolatility(mk((i) => 1000 - i)).summary.alignment, "bear");
  assert.throws(() => computeVolatility(mk((i) => i + 1).slice(0, 50)), /너무 적습니다/);
});

test("buildInsights: 기준에 맞게 우호적/부담을 판단하고, 데이터가 없어도 멈추지 않음", async () => {
  const { buildInsights } = await import("../../client/src/insights.js");
  const ind = (id, value, change = 0) => ({ ok: true, id, latest: { date: "2026-12-01", value }, change });
  const hawkish = buildInsights({
    macro: { indicators: [ind("fedRate", 4), ind("ust2y", 4.8), ind("ust10y", 5), ind("spread", -0.2), ind("cpi", 3.7, 0.3), ind("vix", 32)] },
  });
  const tones = Object.fromEntries(hawkish.sections[0].items.map((i) => [i.id, i.tone]));
  assert.equal(tones["rate-path"], "negative");
  assert.equal(tones.curve, "negative");
  assert.equal(tones.inflation, "negative");
  assert.equal(tones.vix, "negative");
  assert.equal(hawkish.overall.label, "신중");

  const dovish = buildInsights({
    macro: { indicators: [ind("fedRate", 4), ind("ust2y", 3.5), ind("ust10y", 3.4), ind("spread", 0.8), ind("cpi", 2.2, -0.1)] },
  });
  assert.equal(dovish.overall.label, "우호적");

  const empty = buildInsights({});
  assert.equal(empty.sections.length, 0);
  assert.equal(empty.overall.label, "중립");
});

test("buildActionPlan: 배분 합계가 투자금과 같고, 시장 판단에 따라 비중이 바뀜", async () => {
  const { buildActionPlan } = await import("../../client/src/actionPlan.js");
  const vol = {
    rows: [
      { ok: true, symbol: "^GSPC", price: 7258, ma: { 90: { value: 7605 }, 270: { value: 7240 } }, volatility: { 90: 17.6 } },
      { ok: true, symbol: "^KS11", price: 5328, ma: { 90: { value: 6096 } }, volatility: { 90: 57 } },
    ],
  };
  for (const label of ["신중", "중립", "우호적"]) {
    const plan = buildActionPlan(100_000_000, { overall: { label, tone: "neutral" } }, { volatility: vol });
    const total = plan.allocation.reduce((x, a) => x + a.amount, 0);
    assert.equal(total, 100_000_000, label);
    for (const a of plan.allocation.filter((x) => x.steps)) {
      assert.equal(a.steps.reduce((x, s) => x + s.amount, 0), a.amount, `${label} ${a.key} 단계 합계`);
    }
    const waiting = plan.today.at(-1).text.match(/([\d,]+)원/)[1].replace(/,/g, "");
    assert.equal(plan.investedNow + Number(waiting), 100_000_000, `${label} 오늘 투자 + 대기 = 전체`);
  }
  const cautious = buildActionPlan(100_000_000, { overall: { label: "신중" } }, { volatility: vol });
  const bullish = buildActionPlan(100_000_000, { overall: { label: "우호적" } }, { volatility: vol });
  assert.ok(cautious.investedNow < bullish.investedNow);
  // 코스피 변동성이 크면 1차 비중을 줄임
  assert.equal(cautious.allocation.find((a) => a.key === "kr").steps[0].share, 25);
});

test("자산토큰화 뉴스: 제목 분류와 중복 제거", async () => {
  const { classifyTitle, pickTokenizationNews } = await import("../src/services/news.js");
  assert.equal(classifyTitle("Nasdaq to Launch Venue for Tokenized Equities"), "tokenization");
  assert.equal(classifyTitle("ICE to Accept USDC Stablecoin As Collateral"), "stablecoin");
  assert.equal(classifyTitle("Palantir Unifies Blockchain Records"), "infra");
  assert.equal(classifyTitle("Apple reports record iPhone sales"), null);
  const n = (uuid, title, t) => ({ uuid, title, providerPublishTime: t, publisher: "X", link: "https://x" });
  const items = pickTokenizationNews([
    { symbol: "NDAQ", news: [n("a", "Nasdaq tokenized stocks", 200), n("b", "Earnings beat", 300)] },
    { symbol: "BK", news: [n("a", "Nasdaq tokenized stocks", 200), n("c", "BNY digital asset push", 100)] },
  ]);
  assert.deepEqual(items.map((i) => i.id), ["a", "c"]);
  assert.deepEqual(items[0].relatedSymbols, ["NDAQ", "BK"]);
});
