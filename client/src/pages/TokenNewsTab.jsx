import { useState } from "react";
import { api } from "../api.js";
import { useApiData } from "../useApiData.js";
import Section from "../components/Section.jsx";
import AsyncBoundary from "../components/AsyncBoundary.jsx";
import Term from "../components/Term.jsx";
import { formatKstLabel } from "../format.js";

const CAT_CLASS = { tokenization: "tag-tech", stablecoin: "tag-def", infra: "tag-other" };
const CAT_TERM = { tokenization: "tokenization", stablecoin: "stablecoin", infra: "blockchainInfra" };

async function loadNews() {
  const [news, digest] = await Promise.allSettled([api.tokenNews(), api.tokenDigest()]);
  if (news.status === "rejected") throw news.reason;
  return { news: news.value, digest: digest.status === "fulfilled" ? digest.value : null };
}

export default function TokenNewsTab() {
  const state = useApiData(loadNews, []);
  const [filter, setFilter] = useState("all");

  return (
    <Section
      title={
        <>
          <Term k="tokenization">자산토큰화</Term> 뉴스
        </>
      }
      desc="주식·채권·펀드 같은 실물 자산을 블록체인 위의 토큰으로 바꾸는 흐름에 관한 최신 뉴스입니다. 거래소·은행·자산운용사·코인 기업 14곳의 Yahoo Finance 뉴스에서 관련 기사만 골랐습니다. 제목을 누르면 원문(영어)이 열립니다."
      actions={
        <button type="button" className="btn btn-ghost" onClick={state.reload} disabled={state.status === "loading"}>
          {state.status === "loading" ? "갱신 중…" : "새로고침"}
        </button>
      }
    >
      <AsyncBoundary state={state} loadingText="관련 회사 14곳의 뉴스를 모으는 중…">
        {({ news, digest }) => {
          const items = filter === "all" ? news.items : news.items.filter((i) => i.category === filter);
          return (
            <>
              {digest && <Digest d={digest} />}

              <div className="card table-card">
                <div className="toolbar">
                  <div className="seg" role="group" aria-label="뉴스 분류">
                    <button type="button" className={filter === "all" ? "active" : ""} aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
                      전체 <span className="count">{news.items.length}</span>
                    </button>
                    {news.categories.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className={filter === c.id ? "active" : ""}
                        aria-pressed={filter === c.id}
                        onClick={() => setFilter(c.id)}
                      >
                        {c.label} <span className="count">{c.count}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <ul className="news-list">
                  {items.map((n) => (
                    <li key={n.id} className="news-item">
                      <div className="news-meta small muted">
                        <span className={`tag ${CAT_CLASS[n.category]}`}>
                          <Term k={CAT_TERM[n.category]}>{news.categories.find((c) => c.id === n.category)?.label}</Term>
                        </span>
                        <span>{n.publishedAt ? formatKstLabel(n.publishedAt) : ""}</span>
                        <span>· {n.publisher}</span>
                      </div>
                      <a className="news-title" href={n.link} target="_blank" rel="noopener noreferrer">
                        {n.title}
                      </a>
                      <div className="small muted">관련: {n.relatedSymbols.join(", ")}</div>
                    </li>
                  ))}
                  {items.length === 0 && <li className="muted">이 분류의 기사가 없습니다.</li>}
                </ul>
                <div className="data-source-note">
                  출처: {news.source} · {formatKstLabel(news.fetchedAt)}에 기사 {news.scanned}개를 훑어 {news.items.length}개 선별
                  {news.failed?.length > 0 && ` · 받지 못한 회사: ${news.failed.join(", ")}`}
                </div>
              </div>

              <details className="card small" style={{ marginTop: 16 }}>
                <summary>어떤 회사의 뉴스를 보나요?</summary>
                <ul className="rule-list" style={{ marginTop: 8 }}>
                  {news.sources.map((s) => (
                    <li key={s.symbol}>
                      <strong>{s.symbol}</strong> {s.name}
                    </li>
                  ))}
                </ul>
                <p className="muted">
                  Yahoo Finance는 키워드 검색 대신 종목별 뉴스만 제공해서, 이 회사들의 최신 기사 중 제목에 토큰화·스테이블코인·블록체인 관련
                  단어가 있는 기사를 골랐습니다. Investing.com은 공개 API가 없고 자동 수집을 허용하지 않아 사용하지 않습니다.
                </p>
              </details>
            </>
          );
        }}
      </AsyncBoundary>
    </Section>
  );
}

function Digest({ d }) {
  return (
    <div className="card commentary-card">
      <div className="commentary-meta small muted">
        {d.author || "Claude 요약"} · {d.writtenAt ? formatKstLabel(d.writtenAt) : ""}
      </div>
      <h3 className="commentary-headline">{d.headline}</h3>
      {d.points.map((p) => (
        <div key={p.title} className="commentary-section">
          <h4>{p.title}</h4>
          <p>{p.body}</p>
        </div>
      ))}
    </div>
  );
}
