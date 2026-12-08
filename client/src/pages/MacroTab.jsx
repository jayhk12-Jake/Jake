import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { api } from "../api.js";
import { useApiData } from "../useApiData.js";
import Section from "../components/Section.jsx";
import AsyncBoundary from "../components/AsyncBoundary.jsx";
import StatTile from "../components/StatTile.jsx";
import ChartTooltip from "../components/ChartTooltip.jsx";
import Term from "../components/Term.jsx";

function formatValue(ind) {
  const v = ind.latest?.value;
  if (v == null) return "—";
  if (ind.unit === "%") return `${v.toFixed(2)}%`;
  if (ind.unit === "%p") return `${v > 0 ? "+" : ""}${v.toFixed(2)}%p`;
  return v.toFixed(1);
}

// 숫자를 보고 바로 감을 잡을 수 있도록 간단한 해석을 붙입니다. (투자 조언이 아닌 일반적인 기준)
function interpret(ind) {
  const v = ind.latest?.value;
  if (v == null) return null;
  switch (ind.id) {
    case "spread":
      return v < 0 ? "⚠ 금리 역전: 과거 경기침체 전 자주 나타난 신호" : "정상 (장기 금리가 더 높음)";
    case "vix":
      if (v >= 30) return "⚠ 공포 구간 (30 이상)";
      if (v >= 20) return "불안 구간 (20~30)";
      return "안정 구간 (20 미만)";
    case "cpi":
    case "coreCpi":
      if (v >= 3) return "연준 목표(2%)보다 높음 → 금리 인하가 늦어질 수 있음";
      if (v > 2.2) return "연준 목표(2%)보다 조금 높음";
      return "연준 목표(2%) 근처";
    default:
      return null;
  }
}

function changeLabel(ind) {
  if (!ind.previous) return null;
  return `직전 대비 (${ind.previous.date})`;
}

const LINE_COLORS = {
  fedRate: "var(--series-2)",
  ust2y: "var(--series-1)",
  ust10y: "var(--series-7)",
};

export default function MacroTab() {
  const state = useApiData(api.macro, []);

  return (
    <>
      <Section
        title="미국 주요 경제지표"
        desc="주식시장에 큰 영향을 주는 금리·물가·고용·변동성 지표입니다. 각 이름 옆 ⓘ를 누르면 뜻과 보는 법이 나옵니다."
        actions={
          <button type="button" className="btn btn-ghost" onClick={state.reload} disabled={state.status === "loading"}>
            {state.status === "loading" ? "갱신 중…" : "새로고침"}
          </button>
        }
      >
        <AsyncBoundary state={state}>
          {(data) => (
            <>
              <div className="grid tiles-grid macro-tiles">
                {data.indicators.map((ind) =>
                  ind.ok ? (
                    <StatTile
                      key={ind.id}
                      label={<Term k={ind.id}>{ind.label}</Term>}
                      value={formatValue(ind)}
                      deltaPct={ind.change}
                      deltaUnit={ind.unit === "pt" ? "" : "%p"}
                      tone="neutral"
                      deltaLabel={changeLabel(ind)}
                      note={interpret(ind) || ind.desc}
                      asOf={ind.latest?.date}
                    />
                  ) : (
                    <div key={ind.id} className="card stat-tile error-box">
                      <div className="label">{ind.label}</div>
                      <div className="small">불러오지 못함: {ind.error}</div>
                    </div>
                  )
                )}
              </div>
              <p className="muted small" style={{ marginTop: 8 }}>
                변화 폭은 <Term k="pp">%p</Term> 단위입니다. 물가는 <Term k="yoy">전년비</Term> 상승률입니다. 기준금리는{" "}
                <Term k="fomc">FOMC</Term> 회의에서 정해집니다.
              </p>
            </>
          )}
        </AsyncBoundary>
      </Section>

      <Section
        title="금리 추이 (최근 약 2년)"
        desc="기준금리와 국채 금리가 어떻게 움직였는지 봅니다. 2년물이 기준금리보다 낮으면 시장이 금리 인하를 예상한다는 뜻입니다."
      >
        <AsyncBoundary state={state}>
          {(data) =>
            data.rateChart.data.length === 0 ? (
              <div className="card muted small">금리 데이터를 불러오지 못했습니다.</div>
            ) : (
              <div className="card">
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={data.rateChart.data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="var(--gridline)" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                      axisLine={{ stroke: "var(--baseline)" }}
                      tickLine={false}
                      minTickGap={48}
                    />
                    <YAxis
                      domain={["auto", "auto"]}
                      tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v.toFixed(1)}%`}
                      width={48}
                    />
                    <Tooltip content={<ChartTooltip formatValue={(v) => (v == null ? "—" : `${v.toFixed(2)}%`)} />} />
                    {data.rateChart.series.map((s) => (
                      <Line
                        key={s.id}
                        type={s.id === "fedRate" ? "stepAfter" : "monotone"}
                        dataKey={s.id}
                        name={s.label}
                        stroke={LINE_COLORS[s.id]}
                        strokeWidth={2}
                        dot={false}
                        isAnimationActive={false}
                        connectNulls
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
                <div className="legend-row">
                  {data.rateChart.series.map((s) => (
                    <span key={s.id} className="legend-item">
                      <span className="legend-dot" style={{ background: LINE_COLORS[s.id] }} />
                      <Term k={s.id}>{s.label}</Term>
                    </span>
                  ))}
                </div>
                <div className="data-source-note">
                  출처: <Term k="fred">FRED</Term> (공식) · 일간 데이터
                </div>
              </div>
            )
          }
        </AsyncBoundary>
      </Section>
    </>
  );
}
