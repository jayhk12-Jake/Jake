import { useState } from "react";
import { api } from "../api.js";
import { useApiData } from "../useApiData.js";
import Section from "../components/Section.jsx";
import AsyncBoundary from "../components/AsyncBoundary.jsx";
import Term from "../components/Term.jsx";
import Delta from "../components/Delta.jsx";
import { formatPrice, formatKoreanUnit, formatCompactUsd } from "../format.js";

// 업종 버튼. term은 용어 사전 키
const FILTERS = [
  { id: "all", label: "전체" },
  { id: "tech", label: "기술주", term: "tech" },
  { id: "defensive", label: "경기방어주", term: "defensive" },
  { id: "other", label: "기타 업종", term: "otherSector" },
];

const CATEGORY_CLASS = { tech: "tag-tech", defensive: "tag-def", other: "tag-other", unknown: "tag-other" };

function RefreshButton({ state }) {
  return (
    <button type="button" className="btn btn-ghost" onClick={state.reload} disabled={state.status === "loading"}>
      {state.status === "loading" ? "갱신 중…" : "새로고침"}
    </button>
  );
}

// "미국 거래량" 탭
export function UsVolumeTab() {
  const state = useApiData(api.topVolumeUs, []);
  const [filter, setFilter] = useState("all");

  return (
    <Section
      title={
        <>
          미국 <Term k="volume">거래량</Term> 상위 100
        </>
      }
      desc="오늘(미국 시간) 가장 많이 거래된 미국 주식입니다. 업종 버튼으로 기술주·경기방어주만 골라 볼 수 있습니다. 처음 열 때는 업종 분류 때문에 10~20초 걸릴 수 있습니다."
      actions={<RefreshButton state={state} />}
    >
      <AsyncBoundary state={state} loadingText="미국 거래량 상위 100개와 업종 정보를 불러오는 중… (처음엔 10~20초)">
        {(data) => <UsTable global={data} filter={filter} setFilter={setFilter} />}
      </AsyncBoundary>
    </Section>
  );
}

// "국내 거래량" 탭
export function KrVolumeTab() {
  const state = useApiData(api.topVolumeKr, []);

  return (
    <Section
      title={
        <>
          국내 <Term k="volume">거래량</Term> 상위 30
        </>
      }
      desc="코스피·코스닥 전체에서 거래량이 가장 많았던 종목입니다. 공공데이터포털 자료라 전날 장 마감 기준입니다(실시간 아님). 오류가 나면 연결 상태 탭에서 공공데이터포털 키 안내를 확인하세요."
      actions={<RefreshButton state={state} />}
    >
      <AsyncBoundary state={state} loadingText="국내 거래량 상위 30개를 불러오는 중…">
        {(data) => <KrTable domestic={data} />}
      </AsyncBoundary>
    </Section>
  );
}

function UsTable({ global, filter, setFilter }) {
  const rows = filter === "all" ? global.rows : global.rows.filter((r) => r.category === filter);
  const countOf = (id) => (id === "all" ? global.rows.length : global.counts?.[id] ?? 0);

  return (
    <div className="card table-card">
      <div className="toolbar">
        <div className="seg" role="group" aria-label="업종 필터">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={filter === f.id ? "active" : ""}
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
            >
              {f.label} <span className="count">{countOf(f.id)}</span>
            </button>
          ))}
        </div>
        {filter !== "all" && (
          <span className="small muted">
            <Term k={FILTERS.find((f) => f.id === filter).term}>
              {FILTERS.find((f) => f.id === filter).label}란?
            </Term>
          </span>
        )}
      </div>
      {global.warning && <div className="warn-box small">{global.warning}</div>}
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th className="num-right">순위</th>
              <th>종목</th>
              <th>
                <Term k="sic">업종</Term>
              </th>
              <th className="num-right">현재가</th>
              <th className="num-right">
                <Term k="changePct">등락률</Term>
              </th>
              <th className="num-right">
                <Term k="volume">거래량</Term>
              </th>
              <th className="num-right hide-sm">
                <Term k="marketCap">시가총액</Term>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.symbol}>
                <td className="num-right muted">{r.rank}</td>
                <td>
                  <span className="sym">{r.symbol}</span>
                  <span className="sub">{r.name}</span>
                </td>
                <td>
                  <span className={`tag ${CATEGORY_CLASS[r.category]}`}>{r.categoryLabel}</span>
                  {r.industry && <span className="sub">{r.industry}</span>}
                </td>
                <td className="num-right strong">{formatPrice(r.price, "USD")}</td>
                <td className="num-right">
                  <Delta value={r.changePct} />
                </td>
                <td className="num-right">{formatKoreanUnit(r.volume, "주")}</td>
                <td className="num-right hide-sm">{formatCompactUsd(r.marketCap)}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="muted">
                  이 업종에 해당하는 종목이 없습니다.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="data-source-note">
        출처: {global.source} · 업종은 <Term k="sic">SIC 업종코드</Term>로 자동 분류 · 순위는 전체 100개 기준
      </div>
    </div>
  );
}

function KrTable({ domestic }) {
  return (
    <div className="card table-card">
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th className="num-right">순위</th>
              <th>종목</th>
              <th className="num-right">종가</th>
              <th className="num-right">
                <Term k="changePct">등락률</Term>
              </th>
              <th className="num-right">
                <Term k="volume">거래량</Term>
              </th>
              <th className="num-right hide-sm">
                <Term k="tradeValue">거래대금</Term>
              </th>
            </tr>
          </thead>
          <tbody>
            {domestic.rows.map((r) => (
              <tr key={r.code}>
                <td className="num-right muted">{r.rank}</td>
                <td>
                  <span className="sym">{r.name}</span>
                  <span className="sub">
                    {r.code} · <Term k={r.market === "KOSPI" ? "kospi" : "kosdaq"}>{r.market}</Term>
                  </span>
                </td>
                <td className="num-right strong">{formatPrice(r.price, "KRW")}</td>
                <td className="num-right">
                  <Delta value={r.changePct} />
                </td>
                <td className="num-right">{formatKoreanUnit(r.volume, "주")}</td>
                <td className="num-right hide-sm">{formatKoreanUnit(r.tradeValue, "원")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="data-source-note">
        출처: {domestic.source} · 기준일: {domestic.asOf}
      </div>
    </div>
  );
}
