// "시사점" 탭의 규칙 엔진. 다른 탭이 받아 오는 데이터를 모아, 미리 정한 기준으로 해석 문장을 만듭니다.
// 화면 코드(JSX)가 없는 순수 함수라 서버 테스트(server/test)에서도 불러서 검사합니다.
//
// 각 시사점(item)의 모양:
//   { id, tone, title, detail, evidence, link }
//   tone: "positive"(주식에 우호적) | "caution"(주의) | "negative"(부담) | "neutral"(중립·참고)
//   link: 근거를 볼 수 있는 탭 (#macro 등)
// 기준(문턱값)은 흔히 쓰이는 경험칙이며, 정답이 아니라 "이렇게 읽는 사람이 많다"는 참고용입니다.

const r1 = (v) => (v == null ? "—" : v.toFixed(1));
const r2 = (v) => (v == null ? "—" : v.toFixed(2));
const sign = (v, d = 1) => (v == null ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(d)}`);

function indicator(macro, id) {
  const ind = macro?.indicators?.find((i) => i.id === id);
  return ind?.ok ? ind : null;
}

/** 시계열에서 n칸 전 값과 비교한 변화율(%) */
function changeOver(series, key, n) {
  const pts = (series || []).filter((p) => p[key] != null);
  if (pts.length <= n) return null;
  const now = pts[pts.length - 1][key];
  const then = pts[pts.length - 1 - n][key];
  return then ? ((now - then) / then) * 100 : null;
}

// ── 금리·물가·경기 ──────────────────────────────────────
export function macroInsights(macro) {
  const out = [];
  if (!macro) return out;
  const fed = indicator(macro, "fedRate");
  const y2 = indicator(macro, "ust2y");
  const y10 = indicator(macro, "ust10y");
  const spread = indicator(macro, "spread");
  const cpi = indicator(macro, "cpi");
  const core = indicator(macro, "coreCpi");
  const unrate = indicator(macro, "unrate");
  const vix = indicator(macro, "vix");

  if (fed && y2) {
    const gap = y2.latest.value - fed.latest.value;
    if (gap <= -0.25) {
      out.push({
        id: "rate-path",
        tone: "positive",
        title: "시장은 금리 인하 쪽에 무게",
        detail: `2년 국채금리(${r2(y2.latest.value)}%)가 기준금리 상단(${r2(fed.latest.value)}%)보다 ${r2(-gap)}%p 낮습니다. 2년 금리는 앞으로 1~2년 기준금리 예상을 반영하므로, 시장이 인하를 기대한다는 뜻입니다. 금리 인하 기대는 보통 주식, 특히 성장주에 우호적입니다.`,
        link: "#macro",
      });
    } else if (gap >= 0.25) {
      out.push({
        id: "rate-path",
        tone: "negative",
        title: "시장은 금리 인상(또는 고금리 장기화)을 반영",
        detail: `2년 국채금리(${r2(y2.latest.value)}%)가 기준금리 상단(${r2(fed.latest.value)}%)보다 ${r2(gap)}%p 높습니다. 시장이 기준금리가 더 오르거나 오래 높게 유지될 것으로 본다는 신호로, 주식 가치평가에 부담입니다.`,
        link: "#macro",
      });
    } else {
      out.push({
        id: "rate-path",
        tone: "neutral",
        title: "금리 방향에 대한 시장 예상은 '동결' 근처",
        detail: `2년 국채금리(${r2(y2.latest.value)}%)와 기준금리 상단(${r2(fed.latest.value)}%)의 차이가 ${sign(gap, 2)}%p로 작습니다. 당분간 기준금리 변화가 크지 않을 것으로 보는 상태입니다.`,
        link: "#macro",
      });
    }
  }

  if (y10) {
    const v = y10.latest.value;
    if (v >= 4.5) {
      out.push({
        id: "long-rate",
        tone: "negative",
        title: `10년 국채금리 ${r2(v)}% — 높은 수준`,
        detail: "10년 금리는 주택담보대출·회사채 금리와 주식 가치평가의 기준입니다. 4.5% 이상이면 안전자산(채권)의 매력이 커져 주식, 특히 미래 이익 비중이 큰 기술·성장주에 부담이 됩니다.",
        link: "#macro",
      });
    } else if (v <= 3.5) {
      out.push({
        id: "long-rate",
        tone: "positive",
        title: `10년 국채금리 ${r2(v)}% — 낮은 편`,
        detail: "장기금리가 낮으면 기업의 자금 조달 비용과 주식 가치평가 부담이 줄어 주식에 우호적입니다.",
        link: "#macro",
      });
    }
  }

  if (spread) {
    const v = spread.latest.value;
    if (v < 0) {
      out.push({
        id: "curve",
        tone: "negative",
        title: `장단기 금리차 ${sign(v, 2)}%p — 역전 상태`,
        detail: "10년 금리가 2년 금리보다 낮은 '역전'은 과거 미국 경기침체 전에 자주 나타났습니다. 다만 역전 후 실제 침체까지 1~2년 걸리는 경우가 많아 시점 판단에는 쓰기 어렵습니다.",
        link: "#macro",
      });
    } else if (v < 0.5) {
      out.push({
        id: "curve",
        tone: "caution",
        title: `장단기 금리차 ${sign(v, 2)}%p — 평탄`,
        detail: "역전은 아니지만 차이가 작습니다. 역전이 풀리는 '정상화' 과정에서 오히려 경기 둔화가 드러나는 경우가 있어 고용·소비 지표를 함께 보는 것이 좋습니다.",
        link: "#macro",
      });
    } else {
      out.push({
        id: "curve",
        tone: "positive",
        title: `장단기 금리차 ${sign(v, 2)}%p — 정상`,
        detail: "장기금리가 단기금리보다 충분히 높은 정상적인 모양으로, 채권시장이 경기 확장을 예상한다는 뜻입니다.",
        link: "#macro",
      });
    }
  }

  // 헤드라인 CPI와 근원 CPI 중 더 높은(더 나쁜) 쪽으로 판단합니다.
  const inflation = [cpi, core].filter(Boolean).sort((a, b) => b.latest.value - a.latest.value)[0];
  if (inflation) {
    const v = inflation.latest.value;
    const trend = inflation.change;
    const name = inflation === core ? "근원 CPI" : "CPI";
    const dir = trend > 0.05 ? "올라가는 중" : trend < -0.05 ? "내려가는 중" : "제자리";
    const tone = v >= 3 ? (trend > 0.05 ? "negative" : "caution") : v <= 2.5 ? "positive" : "neutral";
    out.push({
      id: "inflation",
      tone,
      title: `물가: ${name} 전년비 ${r1(v)}% (${dir})`,
      detail:
        v >= 3
          ? `연준 목표(2%)보다 ${trend > 0.05 ? "높고, 다시 오르고 있습니다" : "높습니다"}. 물가가 잡히지 않으면 금리 인하가 늦어지거나 인상 가능성이 커져 주식에 부담입니다.`
          : v <= 2.5
          ? "연준 목표(2%)에 가까워 금리 인하 여지가 있는 수준입니다."
          : "목표보다 조금 높은 수준이라 다음 발표의 방향이 중요합니다.",
      evidence:
        cpi && core
          ? `CPI ${r1(cpi.latest.value)}% (직전 ${sign(cpi.change, 2)}%p) · 근원 ${r1(core.latest.value)}% (직전 ${sign(core.change, 2)}%p) · 기준월 ${inflation.latest.date.slice(0, 7)}`
          : null,
      link: "#macro",
    });
  }

  if (unrate) {
    const v = unrate.latest.value;
    const ch = unrate.change;
    if (ch != null && ch >= 0.2) {
      out.push({
        id: "jobs",
        tone: "caution",
        title: `실업률 ${r1(v)}% — 한 달 새 ${sign(ch, 1)}%p 상승`,
        detail: "실업률이 빠르게 오르면 경기 둔화 신호입니다. 금리 인하 기대는 커지지만, 기업 이익 둔화 우려도 함께 커집니다.",
        link: "#macro",
      });
    } else {
      out.push({
        id: "jobs",
        tone: v <= 4.5 ? "positive" : "neutral",
        title: `실업률 ${r1(v)}% (직전 대비 ${sign(ch, 1)}%p)`,
        detail: v <= 4.5 ? "고용이 아직 견조해 경기 급랭 신호는 약합니다." : "실업률이 높은 편이라 고용 흐름을 계속 볼 필요가 있습니다.",
        link: "#macro",
      });
    }
  }

  if (vix) {
    const v = vix.latest.value;
    const [tone, mood] =
      v < 15 ? ["positive", "안정 (낙관이 지나치면 오히려 주의)"] : v < 20 ? ["neutral", "보통"] : v < 30 ? ["caution", "불안"] : ["negative", "공포"];
    out.push({
      id: "vix",
      tone,
      title: `VIX ${r1(v)} — 시장 심리 '${mood}'`,
      detail: "VIX는 앞으로 한 달간 S&P 500이 얼마나 출렁일지에 대한 옵션시장의 예상입니다. 20을 넘으면 불안, 30을 넘으면 공포 구간으로 봅니다. 공포 구간은 반대로 장기 투자자에게 분할 매수 기회가 되기도 합니다.",
      link: "#macro",
    });
  }
  return out;
}

// ── 유동성·달러 ─────────────────────────────────────────
export function liquidityInsights({ netLiquidity, m2, dxy }) {
  const out = [];
  if (netLiquidity?.series?.length) {
    const ch4 = changeOver(netLiquidity.series, "netLiquidity", 4); // 주간 데이터 4칸 ≈ 1개월
    const ch13 = changeOver(netLiquidity.series, "netLiquidity", 13); // ≈ 3개월
    const latest = netLiquidity.latest;
    const tone = ch13 == null ? "neutral" : ch13 > 1 ? "positive" : ch13 < -1 ? "negative" : "neutral";
    out.push({
      id: "net-liquidity",
      tone,
      title: `Fed 순유동성 3개월 ${sign(ch13)}% · 1개월 ${sign(ch4)}%`,
      detail:
        tone === "positive"
          ? "시장에 풀린 달러가 늘고 있습니다. 순유동성이 늘 때는 주식·코인 같은 위험자산이 오르기 쉬운 경향이 있습니다."
          : tone === "negative"
          ? "시장에 풀린 달러가 줄고 있습니다. 순유동성 감소기는 위험자산에 역풍이 되는 경우가 많습니다."
          : "순유동성 변화가 크지 않아 유동성 측면의 방향성은 약합니다.",
      evidence: latest ? `기준일 ${latest.date}` : null,
      link: "#liquidity",
    });
    if (latest?.rrp != null && latest.rrp < 50_000) {
      out.push({
        id: "rrp",
        tone: "neutral",
        title: "역레포(ON RRP) 잔액 거의 소진",
        detail: "역레포는 그동안 Fed가 돈을 거둬들일 때 충격을 흡수해 준 '완충 자금'이었습니다. 이 잔액이 거의 바닥이라, 앞으로 Fed 자산 축소나 재무부 자금 흡수(TGA 증가)는 은행 지급준비금을 직접 줄여 시장에 더 민감하게 전달될 수 있습니다.",
        link: "#liquidity",
      });
    }
  }

  const us = m2?.countries?.find((c) => c.id === "us");
  if (us?.latest) {
    const v = us.latest.value;
    out.push({
      id: "m2",
      tone: v >= 5 ? "positive" : v < 0 ? "negative" : "neutral",
      title: `미국 통화량(M2) 전년비 ${sign(v)}%`,
      detail:
        v >= 5
          ? "통화량이 빠르게 늘고 있어 자산 가격에 우호적이지만, 물가를 자극할 수도 있습니다."
          : v < 0
          ? "통화량이 줄고 있어(긴축) 위험자산에 역풍입니다."
          : "통화량이 완만하게 늘고 있는 평범한 수준입니다.",
      evidence: `기준월 ${us.latest.date.slice(0, 7)}`,
      link: "#liquidity",
    });
  }

  if (dxy?.dxy?.series?.length) {
    const s = dxy.dxy.series.map((p) => ({ v: p.value }));
    const ch1m = changeOver(s, "v", 21);
    const krw = dxy.fx?.find((f) => f.id === "usdkrw")?.latest?.value ?? null;
    const tone = ch1m == null ? "neutral" : ch1m > 2 ? "negative" : ch1m < -2 ? "positive" : "neutral";
    out.push({
      id: "dollar",
      tone,
      title: `달러 1개월 ${sign(ch1m)}%${krw ? ` · 원/달러 ${Math.round(krw).toLocaleString("ko-KR")}원` : ""}`,
      detail:
        (tone === "negative"
          ? "달러가 빠르게 강해지고 있습니다. 달러 강세기에는 외국인 자금이 한국 등 신흥국 주식에서 빠져나가기 쉽습니다."
          : tone === "positive"
          ? "달러가 약해지고 있습니다. 달러 약세는 보통 신흥국·한국 주식과 원자재에 우호적입니다."
          : "달러 움직임은 크지 않습니다.") +
        (krw && krw >= 1400 ? " 원/달러 1,400원 이상은 원화가 약한 구간으로, 수입 물가와 외국인 수급에 부담입니다(수출 기업 이익에는 도움)." : ""),
      link: "#liquidity",
    });
  }
  return out;
}

// ── 주가 추세·변동성 ────────────────────────────────────
const INDEX_LABELS = { "^KS11": "코스피", "^KQ11": "코스닥", "^GSPC": "S&P 500", "^IXIC": "나스닥" };

export function trendInsights(volatility) {
  const out = [];
  const rows = (volatility?.rows || []).filter((r) => r.ok);
  if (!rows.length) return out;

  for (const [sym, name] of Object.entries(INDEX_LABELS)) {
    const r = rows.find((x) => x.symbol === sym);
    if (!r) continue;
    const d90 = r.ma?.[90]?.deviation;
    const d270 = r.ma?.[270]?.deviation;
    const hv = r.volatility?.[90];
    const m = r.ma?.[90];
    const pos = m && m.devMax > m.devMin ? ((m.deviation - m.devMin) / (m.devMax - m.devMin)) * 100 : null;
    let tone = "neutral";
    let read;
    if (r.alignment === "bull") {
      tone = "positive";
      read = "가격이 모든 평균선 위에 정배열돼 상승 추세가 이어지고 있습니다.";
    } else if (r.alignment === "bear") {
      tone = "negative";
      read = "가격이 모든 평균선 아래에 역배열돼 하락 추세입니다. 추세가 돌아서는 신호(90일선 회복 등)를 확인하는 편이 안전합니다.";
    } else if (d90 < 0 && d270 >= 0) {
      tone = "caution";
      read = "단기(90일) 평균은 깨졌지만 장기(270일) 평균 위에 있어, 큰 상승 추세 속 조정 구간으로 볼 수 있습니다.";
    } else if (d90 < 0 && d270 < 0) {
      tone = "negative";
      read = "단기·장기 평균선을 모두 밑돌아 추세가 약해졌습니다.";
    } else {
      read = "평균선 순서가 섞여 방향이 뚜렷하지 않습니다.";
    }
    if (pos != null && pos <= 15) read += " 90일선 대비 이격도가 지난 1년 중 아래쪽 끝에 가까워 '과매도' 구간입니다(반등이 나오기 쉬운 자리지만 하락이 더 이어질 수도 있습니다).";
    else if (pos != null && pos >= 85) read += " 90일선 대비 이격도가 지난 1년 중 위쪽 끝에 가까워 '과열' 구간입니다.";
    out.push({
      id: `trend-${sym}`,
      tone,
      title: `${name}: 90일선 ${sign(d90)}% · 270일선 ${sign(d270)}% (${r.alignmentLabel?.split(" ")[0] ?? ""})`,
      detail: read,
      evidence: hv != null ? `90일 변동성 연 ${r1(hv)}%${hv >= 35 ? " — 지수치고 매우 큰 출렁임" : hv >= 25 ? " — 평소보다 큰 출렁임" : ""}` : null,
      link: "#volatility",
    });
  }

  // 개별 종목 중 이격도가 1년 범위의 끝에 있는 것
  const extremes = rows
    .filter((r) => !INDEX_LABELS[r.symbol] && r.ma?.[90]?.devMax > r.ma?.[90]?.devMin)
    .map((r) => {
      const m = r.ma[90];
      return { r, pos: ((m.deviation - m.devMin) / (m.devMax - m.devMin)) * 100 };
    })
    .filter((x) => x.pos <= 15 || x.pos >= 85);
  if (extremes.length) {
    out.push({
      id: "extremes",
      tone: "neutral",
      title: "이격도가 1년 범위 끝에 있는 종목",
      detail: extremes
        .map(({ r, pos }) => `${r.name} 90일선 ${sign(r.ma[90].deviation)}% (${pos <= 15 ? "과매도 쪽" : "과열 쪽"})`)
        .join(" · "),
      evidence: "평균선에서 크게 벌어진 종목은 되돌림(평균 회귀)이 나오기 쉽지만, 강한 추세에서는 더 벌어지기도 합니다.",
      link: "#volatility",
    });
  }
  return out;
}

// ── 거래량 상위 종목으로 본 시장 분위기 ───────────────────
export function volumeInsights({ kr, us }) {
  const out = [];
  if (kr?.rows?.length) {
    const rows = kr.rows;
    const limitUp = rows.filter((r) => r.changePct >= 25).length;
    const up = rows.filter((r) => r.changePct > 0).length;
    const kosdaq = rows.filter((r) => r.market === "KOSDAQ").length;
    const lowPrice = rows.filter((r) => r.price < 5000).length;
    const speculative = limitUp >= 5 || (kosdaq >= 20 && lowPrice >= 12);
    out.push({
      id: "kr-volume",
      tone: speculative ? "caution" : "neutral",
      title: `국내 거래량 상위 30: 상승 ${up} · 하락 ${rows.length - up} · 코스닥 ${kosdaq}종목`,
      detail: speculative
        ? `거래가 코스닥·저가주에 몰리고 ${limitUp}종목이 25% 이상 급등했습니다. 대형주보다 테마·단기 매매에 돈이 몰린 장으로, 급등주 추격 매수는 변동성이 매우 큽니다.`
        : "거래가 특정 테마에 쏠리지 않은 평범한 분포입니다.",
      evidence: `기준일 ${kr.asOf ?? "—"} · 5,000원 미만 ${lowPrice}종목 · 25% 이상 급등 ${limitUp}종목`,
      link: "#kr-volume",
    });
  }
  if (us?.rows?.length) {
    const rows = us.rows;
    const up = rows.filter((r) => r.changePct > 0).length;
    const tech = rows.filter((r) => r.category === "tech");
    const techUp = tech.filter((r) => r.changePct > 0).length;
    const def = rows.filter((r) => r.category === "defensive");
    const defUp = def.filter((r) => r.changePct > 0).length;
    const breadth = (up / rows.length) * 100;
    const tone = breadth >= 60 ? "positive" : breadth <= 40 ? "negative" : "neutral";
    const rotation =
      tech.length && def.length
        ? techUp / tech.length - defUp / def.length < -0.2
          ? " 기술주보다 경기방어주가 강해, 위험을 줄이는 '방어적' 흐름입니다."
          : techUp / tech.length - defUp / def.length > 0.2
          ? " 경기방어주보다 기술주가 강해, 위험을 감수하는 '공격적' 흐름입니다."
          : ""
        : "";
    out.push({
      id: "us-breadth",
      tone,
      title: `미국 거래량 상위 100 중 ${up}종목 상승 (${Math.round(breadth)}%)`,
      detail:
        (tone === "positive"
          ? "많이 거래된 종목 대부분이 올라 매수세가 넓게 퍼진 날입니다."
          : tone === "negative"
          ? "많이 거래된 종목 대부분이 내려 매도세가 넓게 퍼진 날입니다."
          : "오른 종목과 내린 종목이 비슷한 혼조세입니다.") + rotation,
      evidence: `기술주 ${techUp}/${tech.length} 상승 · 경기방어주 ${defUp}/${def.length} 상승`,
      link: "#us-volume",
    });
  }
  return out;
}

const TONE_SCORE = { positive: 1, neutral: 0, caution: -0.5, negative: -1 };

/** 모든 시사점을 모아 종합 판단을 붙입니다. */
export function buildInsights(data) {
  const sections = [
    { id: "macro", title: "금리 · 물가 · 경기", items: macroInsights(data.macro) },
    { id: "liquidity", title: "유동성 · 달러", items: liquidityInsights(data) },
    { id: "trend", title: "주가 추세 · 변동성", items: trendInsights(data.volatility) },
    { id: "volume", title: "거래량으로 본 시장 분위기", items: volumeInsights(data) },
  ].filter((s) => s.items.length);

  const all = sections.flatMap((s) => s.items);
  const score = all.reduce((a, i) => a + (TONE_SCORE[i.tone] ?? 0), 0);
  const ratio = all.length ? score / all.length : 0;
  const counts = Object.fromEntries(Object.keys(TONE_SCORE).map((t) => [t, all.filter((i) => i.tone === t).length]));
  const [label, tone, summary] =
    ratio >= 0.25
      ? ["우호적", "positive", "주식에 우호적인 신호가 더 많습니다. 다만 과열 신호가 있는지 함께 보세요."]
      : ratio <= -0.25
      ? ["신중", "negative", "부담 신호가 더 많습니다. 새로 사기보다 비중 조절·분할 매수처럼 보수적으로 접근하는 사람이 많은 환경입니다."]
      : ["중립", "neutral", "우호적인 신호와 부담 신호가 섞여 있습니다. 한쪽으로 크게 베팅하기보다 종목별로 선별하는 환경입니다."];

  return { overall: { label, tone, summary, score: Number(score.toFixed(1)), counts, total: all.length }, sections };
}
