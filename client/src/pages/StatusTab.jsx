import { useState } from "react";
import { api } from "../api.js";
import { useApiData } from "../useApiData.js";
import Section from "../components/Section.jsx";
import AsyncBoundary from "../components/AsyncBoundary.jsx";
import Term from "../components/Term.jsx";
import { formatKst } from "../format.js";

const STATUS_VIEW = {
  ok: { icon: "●", label: "연결됨", cls: "st-ok" },
  error: { icon: "●", label: "연결 실패", cls: "st-error" },
  not_configured: { icon: "○", label: "설정 필요", cls: "st-warn" },
};

// 대시보드가 쓰는 외부 데이터 출처가 지금 제대로 연결되는지 한눈에 보여줍니다.
export default function StatusTab() {
  const [fresh, setFresh] = useState(0);
  const state = useApiData(() => api.status(fresh > 0), [fresh]);

  return (
    <Section
      title={
        <>
          <Term k="api">API</Term> 연결 상태
        </>
      }
      desc="각 데이터 출처에 실제로 요청을 보내 응답이 오는지 확인합니다. 빨간색이나 노란색 항목이 있으면 아래 안내를 따라 설정하세요."
      actions={
        <button
          type="button"
          className="btn"
          onClick={() => setFresh((n) => n + 1)}
          disabled={state.status === "loading"}
        >
          {state.status === "loading" ? "점검 중…" : "지금 다시 점검"}
        </button>
      }
    >
      <AsyncBoundary state={state} loadingText="모든 데이터 출처에 연결해 보는 중…">
        {(data) => {
          const okCount = data.sources.filter((s) => s.status === "ok").length;
          return (
            <>
              <div className={`card status-summary ${okCount === data.sources.length ? "all-ok" : ""}`}>
                <strong>
                  {data.sources.length}개 중 {okCount}개 연결됨
                </strong>
                <span className="muted small"> · 점검 시각 {formatKst(data.checkedAt)}</span>
              </div>
              <ul className="status-list">
                {data.sources.map((s) => {
                  const v = STATUS_VIEW[s.status];
                  return (
                    <li key={s.id} className="card status-item">
                      <div className="status-top">
                        <span className={`status-badge ${v.cls}`}>
                          <span aria-hidden="true">{v.icon}</span> {v.label}
                        </span>
                        <strong>{s.name}</strong>
                        <span className={`tag ${s.official ? "tag-def" : "tag-other"}`}>
                          <Term k="officialSource">{s.official ? "공식" : "비공식"}</Term>
                        </span>
                      </div>
                      <div className="small">
                        <span className="muted">쓰이는 곳:</span> {s.usedFor}
                      </div>
                      <div className="small">
                        <span className="muted">결과:</span> {s.detail}
                        {s.ms != null && (
                          <span className="muted">
                            {" "}
                            · <Term k="responseTime">응답 시간</Term> {s.ms.toLocaleString()}ms
                          </span>
                        )}
                      </div>
                      {s.status !== "ok" && s.envVar && (
                        <div className="fix-box small">
                          <strong>해결 방법</strong>
                          <ol>
                            {s.howToGet && <li>{s.howToGet}</li>}
                            <li>
                              server 폴더의 <code>.env</code> 파일에 <code>{s.envVar}=값</code> 한 줄을 넣습니다.
                            </li>
                            <li>서버를 껐다 켠 뒤 "지금 다시 점검"을 누릅니다.</li>
                          </ol>
                        </div>
                      )}
                      {s.status === "error" && !s.envVar && (
                        <div className="fix-box small">
                          비공식 출처라 사이트 사정으로 잠시 막혔을 수 있습니다. 몇 분 뒤 다시 점검해 보고, 계속 실패하면
                          코드 수정이 필요할 수 있습니다.
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              <p className="muted small">
                <Term k="apiKey">API 키</Term>는 비밀번호와 같습니다. 채팅이나 다른 사람에게 보여주지 말고 서버의 .env
                파일에만 넣으세요.
              </p>
            </>
          );
        }}
      </AsyncBoundary>
    </Section>
  );
}
