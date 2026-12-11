import { useEffect, useState } from "react";
import { useApiData } from "../useApiData.js";
import { loadMarketData } from "../marketData.js";
import { buildActionPlan } from "../actionPlan.js";
import Section from "../components/Section.jsx";
import AsyncBoundary from "../components/AsyncBoundary.jsx";
import Term from "../components/Term.jsx";
import { formatKstLabel as formatKst } from "../format.js";

const STORAGE_KEY = "dashboard.investAmount";
const DEFAULT_AMOUNT = 100_000_000; // 1억 원
const STATUS = { now: ["지금", "tone-positive"], met: ["조건 충족", "tone-positive"], wait: ["대기", "tone-neutral"] };
const BUCKET_COLORS = { us: "var(--series-1)", kr: "var(--series-8)", bond: "var(--series-3)", cash: "var(--series-4)" };

const won = (v) => `${Math.round(v).toLocaleString("ko-KR")}원`;
const eok = (v) => (v >= 100_000_000 ? `${(v / 100_000_000).toLocaleString("ko-KR", { maximumFractionDigits: 2 })}억 원` : `${Math.round(v / 10_000).toLocaleString("ko-KR")}만 원`);

function loadAmount() {
  const v = Number(localStorage.getItem(STORAGE_KEY));
  return Number.isFinite(v) && v >= 1_000_000 ? v : DEFAULT_AMOUNT;
}

export default function PointsTab() {
  const state = useApiData(loadMarketData, []);
  const [amount, setAmount] = useState(loadAmount);
  const [input, setInput] = useState(() => String(loadAmount() / 10_000));

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, String(amount));
    } catch {
      // 저장 불가 환경은 건너뜀
    }
  }, [amount]);

  const apply = (e) => {
    e.preventDefault();
    const man = Number(String(input).replace(/[^\d]/g, ""));
    if (man >= 100) setAmount(man * 10_000);
  };

  return (
    <>
      <Section
        title="투자 포인트 — 지금 무엇을 할까"
        desc="시사점 탭의 종합 판단과 평균선·변동성 숫자를 바탕으로, 가상의 투자금을 어떻게 나누고 언제 나눠서 살지 계획표를 만듭니다. 실제 주문은 하지 않습니다."
        actions={
          <button type="button" className="btn btn-ghost" onClick={state.reload} disabled={state.status === "loading"}>
            {state.status === "loading" ? "갱신 중…" : "새로고침"}
          </button>
        }
      >
        <form className="add-form" onSubmit={apply}>
          <label htmlFor="amount" className="small">
            투자금 (만 원)
          </label>
          <input id="amount" inputMode="numeric" value={input} onChange={(e) => setInput(e.target.value)} style={{ maxWidth: 160 }} />
          <button type="submit" className="btn">
            적용
          </button>
          <span className="small muted">현재 {eok(amount)} 기준 · 10000 = 1억 원</span>
        </form>

        <AsyncBoundary state={state} loadingText="시장 데이터를 모아 계획을 세우는 중… (처음엔 20초 정도)">
          {({ data, result, failed }) => <Plan data={data} result={result} failed={failed} amount={amount} />}
        </AsyncBoundary>
      </Section>

      <Roadmap />
    </>
  );
}

function Plan({ data, result, failed, amount }) {
  const plan = buildActionPlan(amount, result, data);
  return (
    <>
      <div className="card assumption-box small">
        <strong>전제</strong> · 생활비와 비상금(월 생활비 6개월 이상)을 뺀 여윳돈 · 3년 이상 묻어 둘 수 있는 돈 · 원화로 투자 · 나이·소득·목표에 따라
        비율은 달라져야 합니다. 이 계획은 정해진 규칙으로 만든 <strong>교육용 예시</strong>이며 투자 권유가 아닙니다.
      </div>

      {failed.length > 0 && <div className="warn-box small">{failed.join(", ")} 데이터를 받지 못해 일부 조건이 '—'로 보일 수 있습니다.</div>}

      {data.actionPlan && <ClaudePlan p={data.actionPlan} />}

      <div className={`card overall-card tone-${plan.stanceTone}`}>
        <div className="overall-label">
          시장 판단 <strong>{plan.stance}</strong> → <a href="#insights">시사점 탭</a> 기준
        </div>
        <p>
          그래서 {eok(amount)} 중 <strong>오늘 {eok(plan.investedNow)}</strong>만 투자하고, 나머지는 조건이 맞을 때 나눠서 들어가는 계획입니다.
        </p>
        <div className="alloc-bar" aria-label="자산 배분 비율">
          {plan.allocation.map((a) => (
            <span key={a.key} style={{ width: `${a.share}%`, background: BUCKET_COLORS[a.key] }} title={`${a.label} ${a.share}%`} />
          ))}
        </div>
        <div className="legend-row">
          {plan.allocation.map((a) => (
            <span key={a.key} className="legend-item">
              <span className="legend-dot" style={{ background: BUCKET_COLORS[a.key] }} />
              {a.label} {a.share}% · {eok(a.amount)}
            </span>
          ))}
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-title">✅ 오늘 할 일</div>
        <ol className="todo-list">
          {plan.today.map((t) => (
            <li key={t.text}>
              <strong>{t.text}</strong>
              <div className="small muted">{t.detail}</div>
            </li>
          ))}
        </ol>
      </div>

      {plan.allocation
        .filter((a) => a.steps)
        .map((a) => (
          <div key={a.key} className="card table-card" style={{ marginBottom: 16 }}>
            <div className="card-title" style={{ margin: "6px 8px 4px" }}>
              {a.label} {eok(a.amount)} — 3번에 나눠 사기 (<Term k="splitBuy">분할 매수</Term>)
            </div>
            <div className="small muted" style={{ margin: "0 8px 8px" }}>
              예시 상품: {a.examples}
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>단계</th>
                    <th className="num-right">금액</th>
                    <th>언제</th>
                    <th>상태</th>
                  </tr>
                </thead>
                <tbody>
                  {a.steps.map((s) => (
                    <tr key={s.step}>
                      <td className="strong">
                        {s.step}
                        <span className="sub">{s.share}%</span>
                      </td>
                      <td className="num-right strong">{won(s.amount)}</td>
                      <td>
                        {s.condition}
                        {s.note && <span className="sub wrap">{s.note}</span>}
                      </td>
                      <td>
                        <span className={`tone-badge ${STATUS[s.status][1]}`}>{STATUS[s.status][0]}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}

      <div className="grid grid-2" style={{ marginBottom: 16 }}>
        {plan.allocation
          .filter((a) => !a.steps)
          .map((a) => (
            <div key={a.key} className="card">
              <div className="card-title">
                {a.label} {eok(a.amount)} ({a.share}%)
              </div>
              <div className="small muted">{a.examples}</div>
            </div>
          ))}
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-title">🛡️ 지킬 규칙</div>
        <ul className="rule-list">
          {plan.rules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </div>
    </>
  );
}

function ClaudePlan({ p }) {
  return (
    <div className="card commentary-card">
      <div className="commentary-meta small muted">
        {p.author || "Claude"} · {p.writtenAt ? formatKst(p.writtenAt) : ""}
      </div>
      <h3 className="commentary-headline">{p.headline}</h3>
      <ol className="todo-list">
        {p.actions.map((a) => (
          <li key={a.text}>
            <strong>
              {a.when ? `[${a.when}] ` : ""}
              {a.text}
            </strong>
            {a.why && <div className="small muted">{a.why}</div>}
          </li>
        ))}
      </ol>
      {p.watch?.length > 0 && (
        <div className="commentary-section">
          <h4>지켜볼 신호</h4>
          <ul className="rule-list">
            {p.watch.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      {p.notes && <p className="small muted" style={{ marginTop: 8 }}>{p.notes}</p>}
    </div>
  );
}

const STAGES = [
  { n: 1, title: "대시보드", desc: "시세·경제지표·거래량·변동성·유동성 데이터를 한 화면에 모으기", state: "완료" },
  { n: 2, title: "AI 요약·해설", desc: "매일 아침 Claude가 데이터를 읽고 시사점과 오늘의 투자 포인트를 글로 정리 (지금 이 화면)", state: "진행 중" },
  { n: 3, title: "모의 투자", desc: "가상 계좌에서 이 계획대로 실제로 사고팔아 보고 수익률·실수를 기록해 전략 검증 (실제 돈 사용 안 함)", state: "다음" },
  { n: 4, title: "실전 투자", desc: "증권사 API로 주문 연결. 단, 모든 주문은 사람이 직접 확인·승인한 뒤에만 실행", state: "나중" },
];

function Roadmap() {
  return (
    <Section title="프로젝트 단계" desc="AI 투자 비서를 안전하게 키우기 위한 4단계입니다. 각 단계에서 충분히 검증한 뒤 다음으로 넘어갑니다.">
      <div className="stage-list">
        {STAGES.map((s) => (
          <div key={s.n} className={`card stage ${s.state === "진행 중" ? "stage-active" : ""}`}>
            <div className="stage-num">{s.n}단계</div>
            <div>
              <div className="strong">
                {s.title} <span className="tone-badge tone-neutral">{s.state}</span>
              </div>
              <div className="small muted">{s.desc}</div>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}
