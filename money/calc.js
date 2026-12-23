// 내 돈 관리 대시보드의 계산 로직. 화면(index.html)과 테스트(server/test/money.test.js)가 함께 씁니다.
// 파일을 더블클릭해도 열리도록 import/export 대신 전역 객체 MoneyCalc에 담습니다.
{
  // invest: true 인 자산만 목표 비중·수익률 계산에 들어갑니다(집·보증금은 제외).
  const CLASSES = [
    { id: "kr", name: "국내 주식", invest: true },
    { id: "us", name: "해외 주식", invest: true },
    { id: "bond", name: "채권", invest: true },
    { id: "cash", name: "현금·예금", invest: true },
    { id: "alt", name: "금·기타", invest: true },
    { id: "home", name: "집·보증금", invest: false },
    { id: "debt", name: "대출", invest: false },
  ];
  const INVEST = CLASSES.filter((c) => c.invest);
  const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);
  const rate = (h, fx) => (h.cur === "USD" ? fx : 1);

  // 종목은 수량 × 현재가, 예금·대출 같은 항목은 금액 그대로
  const valueOf = (h, fx) => (h.qty == null ? h.amount : h.qty * h.price * rate(h, fx));
  // 매입 원가. 달러 종목은 지금 환율로 환산하므로 환차손익은 빠집니다.
  const costOf = (h, fx) => (h.qty == null ? null : h.qty * h.avg * rate(h, fx));

  function totals(items, fx) {
    const byClass = Object.fromEntries(CLASSES.map((c) => [c.id, 0]));
    for (const h of items) byClass[h.cls] += valueOf(h, fx);
    const invest = sum(INVEST, (c) => byClass[c.id]);
    const held = items.filter((h) => h.qty != null);
    const cost = sum(held, (h) => costOf(h, fx));
    const gain = sum(held, (h) => valueOf(h, fx)) - cost;
    return {
      byClass,
      invest,
      fixed: byClass.home - byClass.debt,
      net: invest + byClass.home - byClass.debt,
      gain,
      gainPct: cost > 0 ? (gain / cost) * 100 : null,
    };
  }

  // 목표 비중과의 차이, 그리고 새로 넣는 돈(newMoney)만으로 부족한 쪽을 채우는 배분
  function allocation(byClass, target, newMoney = 0) {
    const total = sum(INVEST, (c) => byClass[c.id]);
    const after = total + newMoney;
    const rows = INVEST.map((c) => {
      const value = byClass[c.id];
      const t = target[c.id] || 0;
      return {
        ...c,
        value,
        target: t,
        pct: total > 0 ? (value / total) * 100 : 0,
        diff: (total * t) / 100 - value, // + 부족, − 초과
        lack: Math.max(0, (after * t) / 100 - value),
      };
    });
    const lack = sum(rows, (r) => r.lack);
    return rows.map((r) => ({ ...r, buy: lack > 0 ? (newMoney * r.lack) / lack : 0 }));
  }

  // 매달 적립하며 불릴 때의 순자산. 모든 결과는 "오늘 돈 가치"로 환산합니다.
  // total: 순자산, saved: 수익 없이 모으기만 했을 때
  function project({ invest, fixed, monthly, annual, inflation, years }) {
    const g = (1 + annual / 100) ** (1 / 12);
    const p = (1 + inflation / 100) ** (1 / 12);
    let grown = invest;
    const out = [{ month: 0, total: invest + fixed, saved: invest + fixed }];
    for (let m = 1; m <= years * 12; m++) {
      grown = grown * g + monthly;
      const d = p ** m;
      out.push({ month: m, total: (grown + fixed) / d, saved: (invest + fixed + monthly * m) / d });
    }
    return out;
  }

  // 목표 금액(오늘 돈 가치)에 처음 닿는 달. 60년 안에 못 닿으면 null
  function monthsToGoal(input, goal) {
    return project({ ...input, years: 60 }).find((r) => r.total >= goal)?.month ?? null;
  }

  // 정한 기간 안에 목표에 닿으려면 매달 얼마를 모아야 하는지
  function monthlyNeeded(input, goal, years) {
    const end = (monthly) => project({ ...input, monthly, years }).at(-1).total;
    const base = end(0);
    if (base >= goal) return 0;
    return (goal - base) / (end(1) - base); // 적립금에 대해 선형
  }

  function monthSummary(entries, month) {
    const list = entries.filter((e) => e.date.startsWith(month));
    const income = sum(list.filter((e) => e.cat === "수입"), (e) => e.amount);
    const byCat = {};
    for (const e of list) if (e.cat !== "수입") byCat[e.cat] = (byCat[e.cat] || 0) + e.amount;
    const spent = sum(Object.values(byCat), (v) => v);
    return { list, income, spent, byCat, saved: income - spent, rate: income > 0 ? ((income - spent) / income) * 100 : null };
  }

  // 고정비 합계. 계절마다 달라지는 항목은 low~high로 받고, 계산에는 가운데 값을 씁니다.
  const midOf = (f) => (f.low + f.high) / 2;
  function fixedSummary(list) {
    const byCat = {};
    for (const f of list) byCat[f.cat] = (byCat[f.cat] || 0) + midOf(f);
    const mid = sum(list, midOf);
    return { low: sum(list, (f) => f.low), high: sum(list, (f) => f.high), mid, year: mid * 12, byCat };
  }

  globalThis.MoneyCalc = { midOf, fixedSummary, CLASSES, INVEST, valueOf, costOf, totals, allocation, project, monthsToGoal, monthlyNeeded, monthSummary };
}
