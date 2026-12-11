import { useApiData } from "../useApiData.js";
import { loadMarketData as loadAll } from "../marketData.js";
import Section from "../components/Section.jsx";
import AsyncBoundary from "../components/AsyncBoundary.jsx";
import { formatKstLabel as formatKst } from "../format.js";

const TONE_LABEL = { positive: "우호적", neutral: "중립", caution: "주의", negative: "부담" };

export default function InsightsTab() {
  const state = useApiData(loadAll, []);

  return (
    <Section
      title="오늘의 시사점"
      desc="다른 탭의 숫자를 모아 '그래서 지금 시장이 어떤 상태인지'를 쉬운 말로 정리했습니다. 각 항목의 '근거 보기'를 누르면 해당 탭으로 이동합니다."
      actions={
        <button type="button" className="btn btn-ghost" onClick={state.reload} disabled={state.status === "loading"}>
          {state.status === "loading" ? "갱신 중…" : "새로고침"}
        </button>
      }
    >
      <AsyncBoundary state={state} loadingText="여러 데이터를 모아 시사점을 만드는 중… (처음엔 20초 정도)">
        {({ data, failed, result }) => (
          <>
            <div className={`card overall-card tone-${result.overall.tone}`}>
              <div className="overall-label">
                종합 판단 <strong>{result.overall.label}</strong>
              </div>
              <p>{result.overall.summary}</p>
              <div className="small muted">
                신호 {result.overall.total}개 중 우호적 {result.overall.counts.positive} · 중립 {result.overall.counts.neutral} · 주의{" "}
                {result.overall.counts.caution} · 부담 {result.overall.counts.negative}
              </div>
            </div>

            {data.commentary && <Commentary c={data.commentary} />}

            {failed.length > 0 && (
              <div className="warn-box small">
                {failed.join(", ")} 데이터를 받지 못해 그 부분의 시사점은 빠졌습니다.
              </div>
            )}

            {result.sections.map((sec) => (
              <div key={sec.id} className="insight-section">
                <h3 className="insight-section-title">{sec.title}</h3>
                <div className="insight-list">
                  {sec.items.map((it) => (
                    <article key={it.id} className={`card insight tone-${it.tone}`}>
                      <div className="insight-head">
                        <span className={`tone-badge tone-${it.tone}`}>{TONE_LABEL[it.tone]}</span>
                        <h4>{it.title}</h4>
                      </div>
                      <p>{it.detail}</p>
                      <div className="insight-foot">
                        {it.evidence && <span className="small muted">{it.evidence}</span>}
                        {it.link && (
                          <a className="small" href={it.link}>
                            근거 보기 →
                          </a>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            ))}

            <p className="small muted" style={{ marginTop: 16 }}>
              이 시사점은 정해진 기준에 따라 자동으로 만든 참고 정보이며, 투자 권유나 미래 예측이 아닙니다. 같은 숫자도 사람마다 다르게
              해석할 수 있으니 판단은 직접 하세요.
            </p>
          </>
        )}
      </AsyncBoundary>
    </Section>
  );
}

function Commentary({ c }) {
  return (
    <div className="card commentary-card">
      <div className="commentary-meta small muted">
        {c.author || "해설"} · {c.writtenAt ? formatKst(c.writtenAt) : ""}
      </div>
      <h3 className="commentary-headline">{c.headline}</h3>
      {c.sections.map((s) => (
        <div key={s.title} className="commentary-section">
          <h4>{s.title}</h4>
          <p>{s.body}</p>
        </div>
      ))}
    </div>
  );
}
