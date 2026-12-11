// "투자 포인트" 탭의 규칙 엔진: 가상의 투자금(기본 1억 원)을 시장 상태에 맞춰 어떻게 나누고,
// 언제 나눠서 들어갈지(분할 매수) 계획표를 만듭니다. 순수 함수라 서버 테스트에서도 검사합니다.
//
// 전제(화면에도 표시): 생활비·비상금을 뺀 여윳돈, 3년 이상 묻어 둘 수 있는 돈, 원화 투자자.
// 비율과 조건은 흔히 쓰이는 보수적 경험칙이며 개인별 상황(나이·소득·목표)에 따라 달라져야 합니다.

// 종합 판단(시사점 탭)별 자산 배분 비율(%)
export const PROFILES = {
  신중: { cash: 35, bond: 20, us: 30, kr: 15 },
  중립: { cash: 25, bond: 15, us: 40, kr: 20 },
  우호적: { cash: 15, bond: 10, us: 50, kr: 25 },
};

export const BUCKETS = {
  us: { label: "미국 주식", examples: "S&P 500 지수 ETF(예: SPY, 국내 상장 미국S&P500 ETF), 나스닥100 ETF(예: QQQ)" },
  kr: { label: "한국 주식", examples: "코스피200 지수 ETF, 반도체 대형주(삼성전자·SK하이닉스)는 종목당 전체의 5% 이내" },
  bond: { label: "채권", examples: "미국 단기국채 ETF, 국내 단기채 ETF — 금리가 높아 이자만으로 연 4%대 수익" },
  cash: { label: "대기 자금", examples: "CMA·MMF·파킹통장 — 아래 2·3차 매수를 위해 남겨 두는 돈" },
};

const MAX_SINGLE_STOCK_PCT = 5; // 개별 종목 한 개당 전체 투자금의 최대 비중
const REVIEW_LOSS_PCT = 15; // 주식 부분 손실이 이만큼이면 계획 재점검

const pct = (a, b) => (a == null || b == null || b === 0 ? null : (a / b - 1) * 100);
const roundTo = (v, unit) => Math.round(v / unit) * unit;

function row(volatility, symbol) {
  return (volatility?.rows || []).find((r) => r.ok && r.symbol === symbol) || null;
}

function level(v) {
  return v == null ? "—" : Math.round(v).toLocaleString("ko-KR");
}

/**
 * 분할 매수 단계. 각 단계: { step, share(%), condition, status: "now"|"met"|"wait", note }
 */
function usTranches(volatility, vix) {
  const spx = row(volatility, "^GSPC");
  const ma270 = spx?.ma?.[270]?.value;
  const ma90 = spx?.ma?.[90]?.value;
  const price = spx?.price;
  const highVol = (spx?.volatility?.[90] ?? 0) >= 25;
  const above270 = price != null && ma270 != null && price >= ma270;
  const below270 = price != null && ma270 != null && price < ma270;
  // 장기 추세선(270일선) 아래이거나 변동성이 크면 1차를 줄이고, 줄인 만큼 3차(더 싸지면 담기)로 넘깁니다.
  const first = below270 ? 25 : highVol ? 30 : 40;
  const second = 30;
  const third = 100 - first - second;
  const above90 = price != null && ma90 != null && price >= ma90;
  const dip = price != null ? price * 0.9 : null;
  return [
    {
      step: "1차",
      share: first,
      condition: "지금 바로 (시장 시점을 맞히려 하지 않고 일부를 먼저 투자)",
      status: "now",
      note: below270
        ? "S&P 500이 장기 추세선(270일선) 아래로 내려가 1차 비중을 25%로 줄였습니다."
        : highVol
        ? "변동성이 평소보다 커서 1차 비중을 30%로 낮췄습니다."
        : null,
    },
    {
      step: "2차",
      share: second,
      condition: `S&P 500이 270일선(${level(ma270)}) 위에서 버티고, VIX가 20 아래로 내려올 때`,
      status: above270 && vix != null && vix < 20 ? "met" : "wait",
      note: `현재 S&P 500 ${level(price)} (270일선 대비 ${pct(price, ma270)?.toFixed(1) ?? "—"}%) · VIX ${vix?.toFixed(1) ?? "—"}`,
    },
    {
      step: "3차",
      share: third,
      condition: `90일선(${level(ma90)}) 회복으로 상승 추세 확인 시 — 또는 지금보다 10% 더 하락(${level(dip)})하면 싸게 담기`,
      status: above90 ? "met" : "wait",
      note: `현재 90일선 대비 ${pct(price, ma90)?.toFixed(1) ?? "—"}%`,
    },
  ];
}

function krTranches(volatility) {
  const ks = row(volatility, "^KS11");
  const ma90 = ks?.ma?.[90]?.value;
  const price = ks?.price;
  const highVol = (ks?.volatility?.[90] ?? 0) >= 30;
  const first = highVol ? 25 : 40;
  const second = Math.round((100 - first) / 2);
  const third = 100 - first - second;
  const above90 = price != null && ma90 != null && price >= ma90;
  const dip = price != null ? price * 0.9 : null;
  return [
    {
      step: "1차",
      share: first,
      condition: "지금 바로 — 지수 ETF 위주",
      status: "now",
      note: highVol ? `코스피 변동성이 매우 커서(연 ${ks.volatility[90].toFixed(0)}%) 1차 비중을 ${first}%로 줄였습니다.` : null,
    },
    {
      step: "2차",
      share: second,
      condition: `코스피가 90일선(${level(ma90)})을 되찾을 때 (하락 추세가 끝났다는 확인)`,
      status: above90 ? "met" : "wait",
      note: `현재 코스피 ${level(price)} (90일선 대비 ${pct(price, ma90)?.toFixed(1) ?? "—"}%)`,
    },
    {
      step: "3차",
      share: third,
      condition: `또는 지금보다 10% 더 하락(${level(dip)})하면 싸게 담기`,
      status: "wait",
      note: null,
    },
  ];
}

/**
 * @param {number} amount 투자금(원)
 * @param {object} insights buildInsights() 결과
 * @param {object} data { volatility, macro }
 */
export function buildActionPlan(amount, insights, data) {
  const stance = insights?.overall?.label || "중립";
  const profile = PROFILES[stance] || PROFILES.중립;
  const unit = amount >= 10_000_000 ? 100_000 : 10_000; // 금액은 10만 원 단위로 반올림

  const vix = data?.macro?.indicators?.find((i) => i.id === "vix" && i.ok)?.latest?.value ?? null;
  const tranches = { us: usTranches(data?.volatility, vix), kr: krTranches(data?.volatility) };

  const allocation = Object.entries(profile).map(([key, share]) => {
    const value = roundTo((amount * share) / 100, unit);
    // 단계별 금액은 반올림하고, 남는 차이는 마지막 단계에 붙여 합계가 정확히 맞게 합니다.
    let steps = tranches[key]?.map((t) => ({ ...t, amount: roundTo((value * t.share) / 100, unit) })) || null;
    if (steps) {
      const diff = value - steps.reduce((x, s) => x + s.amount, 0);
      steps = steps.map((s, i) => (i === steps.length - 1 ? { ...s, amount: s.amount + diff } : s));
    }
    return { key, ...BUCKETS[key], share, amount: value, steps };
  });

  // 오늘 실제로 할 일: 1차 매수분 + 채권 + 대기자금 예치
  const today = [];
  let investedNow = 0;
  for (const a of allocation) {
    if (a.steps) {
      const now = a.steps.filter((s) => s.status === "now" || s.status === "met");
      const sum = now.reduce((x, s) => x + s.amount, 0);
      investedNow += sum;
      if (sum > 0) today.push({ text: `${a.label}: ${sum.toLocaleString("ko-KR")}원 매수 (${now.map((s) => s.step).join("·")})`, detail: a.examples });
    } else if (a.key === "bond") {
      investedNow += a.amount;
      today.push({ text: `${a.label}: ${a.amount.toLocaleString("ko-KR")}원 매수`, detail: a.examples });
    }
  }
  const waiting = allocation
    .filter((a) => a.steps)
    .reduce((x, a) => x + a.steps.filter((s) => s.status === "wait").reduce((y, s) => y + s.amount, 0), 0);
  const cash = allocation.find((a) => a.key === "cash").amount;
  today.push({
    text: `대기 자금: ${(cash + waiting).toLocaleString("ko-KR")}원을 CMA·MMF·파킹통장에 넣어 두기`,
    detail: `대기 자금 ${cash.toLocaleString("ko-KR")}원 + 조건을 기다리는 2·3차 매수분 ${waiting.toLocaleString("ko-KR")}원. 기다리는 동안에도 이자를 받습니다.`,
  });


  const rules = [
    `개별 종목 한 개에는 전체의 ${MAX_SINGLE_STOCK_PCT}%(${roundTo((amount * MAX_SINGLE_STOCK_PCT) / 100, unit).toLocaleString("ko-KR")}원)까지만. 나머지는 지수 ETF로 분산합니다.`,
    `주식 부분이 산 가격보다 ${REVIEW_LOSS_PCT}% 넘게 빠지면 감정적으로 팔지 말고, 이 탭의 조건(평균선·VIX)을 다시 확인해 계획을 재점검합니다.`,
    "거래량 상위의 급등 테마주(하루 +20% 이상)는 추격 매수하지 않습니다. 레버리지·인버스 ETF도 장기 보유용이 아닙니다.",
    "분기에 한 번, 실제 비중이 위 배분과 10%p 이상 벌어지면 원래 비율로 되돌립니다(리밸런싱).",
    "미국 자산은 환율 영향을 받습니다. 달러로 바꿀 때도 한 번에 하지 말고 매수 단계에 맞춰 나눠 바꾸면 환율 위험도 분산됩니다.",
  ];

  return { stance, stanceTone: insights?.overall?.tone || "neutral", amount, allocation, today, investedNow, rules };
}
