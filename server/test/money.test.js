// 내 돈 관리 대시보드(money/) 계산 로직 테스트
import { test } from "node:test";
import assert from "node:assert/strict";
import "../../money/calc.js";

const C = globalThis.MoneyCalc;
const near = (a, b, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b}`);

const ITEMS = [
  { cls: "kr", qty: 10, avg: 50000, price: 60000, cur: "KRW" },
  { cls: "us", qty: 2, avg: 500, price: 400, cur: "USD" },
  { cls: "cash", amount: 1000000 },
  { cls: "home", amount: 50000000 },
  { cls: "debt", amount: 20000000 },
];

test("내 돈: 순자산은 투자자산 + 집 − 대출이고 달러는 환율로 환산한다", () => {
  const t = C.totals(ITEMS, 1300);
  assert.equal(t.invest, 600000 + 1040000 + 1000000);
  assert.equal(t.net, 2640000 + 30000000);
  assert.equal(t.gain, 100000 - 260000);
  near(t.gainPct, (-160000 / 1800000) * 100, 1e-9);
});

test("내 돈: 자산이 없어도 0으로 나누지 않는다", () => {
  const t = C.totals([], 1300);
  assert.equal(t.net, 0);
  assert.equal(t.gainPct, null);
  assert.ok(C.allocation(t.byClass, { kr: 100 }).every((r) => r.pct === 0));
});

test("내 돈: 새로 넣는 돈은 부족한 자산에만, 합계가 맞게 나눈다", () => {
  const rows = C.allocation({ kr: 800, us: 100, bond: 100, cash: 0, alt: 0 }, { kr: 40, us: 40, bond: 20 }, 100);
  const buy = Object.fromEntries(rows.map((r) => [r.id, r.buy]));
  assert.equal(buy.kr, 0);
  near(buy.us + buy.bond, 100, 1e-9);
  assert.ok(buy.us > buy.bond);
  assert.equal(rows[0].diff, -400);
});

test("내 돈: 복리·물가를 반영해 불리고 집·대출은 그대로 둔다", () => {
  const base = { invest: 1000, fixed: 500, monthly: 0, annual: 10, inflation: 0, years: 1 };
  near(C.project(base).at(-1).total, 1600, 1e-6);
  near(C.project({ ...base, fixed: 0, inflation: 10 }).at(-1).total, 1000, 1e-6);
});

test("내 돈: 목표 도달 시점과 필요한 월 적립금이 서로 맞는다", () => {
  const input = { invest: 1e7, fixed: 0, monthly: 0, annual: 5, inflation: 2 };
  const need = C.monthlyNeeded(input, 1e8, 10);
  near(C.project({ ...input, monthly: need, years: 10 }).at(-1).total, 1e8);
  const months = C.monthsToGoal({ ...input, monthly: need + 1 }, 1e8);
  assert.ok(months >= 119 && months <= 120);
  assert.equal(C.monthsToGoal({ ...input, invest: 0 }, 1e8), null);
});

test("내 돈: 그 달의 수입·지출만 모아 저축률을 낸다", () => {
  const s = C.monthSummary(
    [
      { date: "2026-12-01", cat: "수입", amount: 400 },
      { date: "2026-12-02", cat: "식비", amount: 100 },
      { date: "2026-11-30", cat: "식비", amount: 999 },
    ],
    "2026-12"
  );
  assert.equal(s.spent, 100);
  assert.equal(s.rate, 75);
  assert.equal(C.monthSummary([], "2026-12").rate, null);
});

test("내 돈: 고정비는 범위 합계와 가운데 값, 분류별 합계를 낸다", () => {
  const s = C.fixedSummary([
    { cat: "주거", low: 300, high: 500 },
    { cat: "교육", low: 100, high: 100 },
    { cat: "교육", low: 50, high: 50 },
  ]);
  assert.deepEqual(s, { low: 450, high: 650, mid: 550, year: 6600, byCat: { 주거: 400, 교육: 150 } });
  assert.equal(C.fixedSummary([]).mid, 0);
});
