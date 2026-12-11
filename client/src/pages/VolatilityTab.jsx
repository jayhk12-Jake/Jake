import { useEffect, useRef, useState } from "react";
import { api, VOLATILITY_DEFAULTS } from "../api.js";
import { useApiData } from "../useApiData.js";
import Section from "../components/Section.jsx";
import AsyncBoundary from "../components/AsyncBoundary.jsx";
import Term from "../components/Term.jsx";
import Delta from "../components/Delta.jsx";
import StatTile from "../components/StatTile.jsx";
import RangeBar from "../components/RangeBar.jsx";
import MultiLineChart from "../components/MultiLineChart.jsx";
import { formatPrice, formatPct } from "../format.js";

const STORAGE_KEY = "dashboard.volatility";
const MAX_SYMBOLS = 20;
const SYMBOL_RE = /^[A-Z0-9^][A-Z0-9.\-=^]{0,14}$/;
const WINDOWS = [90, 180, 270];

// 선 색: 가격은 파랑, 90일선 주황, 180일선 청록, 270일선 보라. 세 차트에서 같은 기간은 같은 색입니다.
const PRICE_COLOR = "var(--series-1)";
const MA_COLORS = { 90: "var(--series-2)", 180: "var(--series-3)", 270: "var(--series-7)" };

const ALIGN_CLASS = { bull: "tag-up", bear: "tag-down", mixed: "tag-other", unknown: "tag-other" };
const ALIGN_SHORT = { bull: "정배열", bear: "역배열", mixed: "혼조", unknown: "—" };

// 지수는 통화 기호 없이 숫자로, 종목은 통화에 맞춰 표시
function priceFormatter(row) {
  if (row?.type === "INDEX") {
    return (v) =>
      v == null ? "—" : new Intl.NumberFormat("ko-KR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
  }
  return (v) => formatPrice(v, row?.currency || "USD");
}

const pctFmt = (v) => formatPct(v, 1);

// 차트 축 눈금용: 큰 숫자는 소수점 없이 짧게 (예: 5,250 / $240)
function axisFormatter(row) {
  const full = priceFormatter(row);
  return (v) => {
    if (v == null) return "—";
    if (Math.abs(v) < 1000) return full(v);
    const n = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 0 }).format(v);
    return row?.currency === "KRW" && row?.type !== "INDEX" ? `${n}원` : row?.currency === "USD" && row?.type !== "INDEX" ? `$${n}` : n;
  };
}

const ALIGN_NOTE = {
  bull: "가격 > 90일 > 180일 > 270일선",
  bear: "가격 < 90일 < 180일 < 270일선",
  mixed: "선 순서가 섞여 방향 불분명",
  unknown: "",
};

// 나중에 기본값에 추가한 종목. 이미 목록을 저장해 둔 브라우저에도 한 번만 덧붙입니다
// (사용자가 지운 뒤에는 다시 넣지 않도록 덧붙인 기록을 따로 저장).
const ADDED_DEFAULTS = ["SPCX", "GLD", "USDE", "OKLO"];
const ADDED_KEY = "dashboard.volatility.addedDefaults";

function loadSymbols() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (Array.isArray(saved) && saved.length > 0) {
      const applied = JSON.parse(localStorage.getItem(ADDED_KEY)) || [];
      const toAdd = ADDED_DEFAULTS.filter((s) => !applied.includes(s) && !saved.includes(s));
      localStorage.setItem(ADDED_KEY, JSON.stringify([...new Set([...applied, ...ADDED_DEFAULTS])]));
      return [...saved, ...toAdd].slice(0, MAX_SYMBOLS);
    }
    localStorage.setItem(ADDED_KEY, JSON.stringify(ADDED_DEFAULTS));
  } catch {
    // 저장값이 깨졌거나 저장소를 쓸 수 없으면 기본값
  }
  return VOLATILITY_DEFAULTS;
}

export default function VolatilityTab() {
  const [symbols, setSymbols] = useState(loadSymbols);
  const [selected, setSelected] = useState(null);
  const [input, setInput] = useState("");
  const [inputError, setInputError] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(symbols));
    } catch {
      // 저장소를 쓸 수 없는 환경에서는 저장만 건너뜀
    }
  }, [symbols]);

  const state = useApiData(() => api.volatility(symbols), [symbols.join(",")]);

  // 처음 열면 첫 번째 종목의 상세를 바로 보여줍니다.
  useEffect(() => {
    if (!selected && state.data?.rows) {
      const first = state.data.rows.find((r) => r.ok);
      if (first) setSelected(first.symbol);
    }
  }, [state.data, selected]);

  const addSymbol = (e) => {
    e.preventDefault();
    const s = input.trim().toUpperCase();
    if (!s) return;
    if (!SYMBOL_RE.test(s)) return setInputError("영문 티커(예: TSLA)나 005930.KS 형식으로 입력하세요.");
    if (symbols.includes(s)) return setInputError(`${s}는 이미 목록에 있습니다.`);
    if (symbols.length >= MAX_SYMBOLS) return setInputError(`최대 ${MAX_SYMBOLS}개까지 담을 수 있습니다.`);
    setSymbols([...symbols, s]);
    setSelected(s);
    setInput("");
    setInputError("");
  };

  const removeSymbol = (s) => {
    setSymbols(symbols.filter((x) => x !== s));
    if (selected === s) setSelected(null);
  };

  const selectedRow = state.data?.rows?.find((r) => r.symbol === selected && r.ok);

  return (
    <>
      <Section
        title={
          <>
            변동성 · <Term k="movingAverage">이동평균선</Term> 90 / 180 / 270일
          </>
        }
        desc="가격이 90·180·270거래일 평균선에서 얼마나 떨어져 있는지(이격도)와, 지난 1년 동안 얼마나 크게 출렁였는지(변동폭·변동성)를 봅니다. 종목을 누르면 아래에 차트가 나옵니다."
        actions={
          <button type="button" className="btn btn-ghost" onClick={state.reload} disabled={state.status === "loading"}>
            {state.status === "loading" ? "갱신 중…" : "새로고침"}
          </button>
        }
      >
        <form className="add-form" onSubmit={addSymbol}>
          <label htmlFor="add-vol-symbol" className="sr-only">
            추가할 종목 티커
          </label>
          <input
            id="add-vol-symbol"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setInputError("");
            }}
            placeholder="종목 추가 (예: TSLA, 035420.KS)"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
          />
          <button type="submit" className="btn">
            추가
          </button>
          <span className="muted small">
            <Term k="ticker">티커가 뭔가요?</Term> · <Term k="stockIndex">^KS11은?</Term>
          </span>
          {inputError && (
            <div className="form-error" role="alert">
              {inputError}
            </div>
          )}
        </form>

        <AsyncBoundary state={state} loadingText="5년치 일봉으로 이동평균선을 계산하는 중…">
          {(data) => (
            <div className="card table-card">
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>종목</th>
                      <th className="num-right">현재가</th>
                      {WINDOWS.map((w) => (
                        <th key={w} className={`num-right ${w === 90 ? "" : "hide-xs"}`}>
                          <Term k="disparity">{w}일선 이격도</Term>
                        </th>
                      ))}
                      <th>
                        <Term k="maAlignment">배열</Term>
                      </th>
                      <th className="num-right hide-sm">
                        <Term k="histVol">90일 변동성</Term>
                      </th>
                      <th aria-label="삭제" />
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((row) =>
                      row.ok ? (
                        <tr
                          key={row.symbol}
                          className={`clickable ${selected === row.symbol ? "selected" : ""}`}
                          onClick={() => setSelected(row.symbol)}
                        >
                          <td>
                            <button
                              type="button"
                              className="link-btn sym"
                              aria-label={`${row.name} 변동성 차트 보기`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelected(row.symbol);
                              }}
                            >
                              {row.name}
                            </button>
                            <span className="sub">
                              {row.symbol}
                              {row.type === "INDEX" ? " · 지수" : row.type === "ETF" ? " · ETF" : ""}
                            </span>
                          </td>
                          <td className="num-right strong">{priceFormatter(row)(row.price)}</td>
                          {WINDOWS.map((w) => (
                            <td key={w} className={`num-right ${w === 90 ? "" : "hide-xs"}`}>
                              <Delta value={row.ma[w].deviation} digits={1} signed />
                            </td>
                          ))}
                          <td>
                            <span className={`tag ${ALIGN_CLASS[row.alignment]}`}>{ALIGN_SHORT[row.alignment]}</span>
                          </td>
                          <td className="num-right hide-sm">{row.volatility[90] == null ? "—" : `${row.volatility[90].toFixed(1)}%`}</td>
                          <td>
                            <button
                              type="button"
                              className="icon-btn"
                              aria-label={`${row.name} 목록에서 삭제`}
                              title="삭제"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeSymbol(row.symbol);
                              }}
                            >
                              ×
                            </button>
                          </td>
                        </tr>
                      ) : (
                        <tr key={row.symbol}>
                          <td>
                            <span className="sym">{row.symbol}</span>
                          </td>
                          <td colSpan={6} className="error-text">
                            불러오지 못함: {row.error}
                          </td>
                          <td>
                            <button type="button" className="icon-btn" aria-label={`${row.symbol} 삭제`} onClick={() => removeSymbol(row.symbol)}>
                              ×
                            </button>
                          </td>
                        </tr>
                      )
                    )}
                  </tbody>
                </table>
              </div>
              <div className="data-source-note">
                출처: {data.source} · 기준일: {data.rows.find((r) => r.ok)?.asOf ?? "—"} · 이격도 = 현재가가 평균선보다 몇 % 위(▲)/아래(▼)인지
                {symbols.join(",") !== VOLATILITY_DEFAULTS.join(",") && (
                  <>
                    {" · "}
                    <button type="button" className="link-btn inline" onClick={() => setSymbols(VOLATILITY_DEFAULTS)}>
                      기본 목록으로 되돌리기
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </AsyncBoundary>
      </Section>

      {selected && <VolatilityDetail key={selected} symbol={selected} row={selectedRow} onClose={() => setSelected(null)} />}
    </>
  );
}

// 지금 상태를 쉬운 문장으로 풀어 줍니다.
function readingGuide(s) {
  const lines = [];
  const m = s.ma[90];
  if (m.deviation != null && m.devMin != null && m.devMax != null && m.devMax > m.devMin) {
    const pos = Math.round(((m.deviation - m.devMin) / (m.devMax - m.devMin)) * 100);
    const where = pos >= 80 ? "평균선 위로 많이 벌어진 편(과열 쪽)" : pos <= 20 ? "평균선 아래로 많이 벌어진 편(과매도 쪽)" : "보통 범위";
    lines.push(
      `현재 가격은 90일선보다 ${Math.abs(m.deviation).toFixed(1)}% ${m.deviation >= 0 ? "위" : "아래"}에 있습니다. 지난 1년 동안 90일선 이격도는 ${formatPct(m.devMin, 1)} ~ ${formatPct(m.devMax, 1)} 사이였으니, 지금은 그중 ${where}입니다.`
    );
  }
  lines.push(`이동평균선 배열은 ${s.alignmentLabel}입니다.`);
  const v90 = s.volatility[90];
  const v270 = s.volatility[270];
  if (v90 != null && v270 != null) {
    const trend = v90 > v270 * 1.15 ? "최근 들어 출렁임이 커졌습니다" : v90 < v270 * 0.85 ? "최근 들어 출렁임이 줄었습니다" : "출렁임은 평소 수준입니다";
    lines.push(`최근 90일 변동성은 연 ${v90.toFixed(1)}%로, 270일 기준(${v270.toFixed(1)}%)과 비교하면 ${trend}.`);
  }
  return lines;
}

function VolatilityDetail({ symbol, row, onClose }) {
  const state = useApiData(() => api.volatilityDetail(symbol), [symbol]);
  const ref = useRef(null);
  useEffect(() => {
    // 처음 열 때(자동 선택)는 스크롤하지 않고, 사용자가 고른 경우에만 상세로 이동
    if (ref.current && document.activeElement && document.activeElement !== document.body) {
      ref.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [symbol]);

  const title = state.data?.name || row?.name || symbol;

  return (
    <section className="section detail" ref={ref} aria-label={`${title} 변동성 상세`}>
      <div className="detail-head">
        <h2 className="section-title">
          {title} <span className="muted">· {symbol}</span>
        </h2>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          닫기
        </button>
      </div>

      <AsyncBoundary state={state} loadingText="차트 데이터를 불러오는 중…">
        {(d) => {
          const s = d.summary;
          const fmt = priceFormatter(d);
          return (
            <>
              <div className="card guide-box" style={{ marginBottom: 16 }}>
                <div className="card-title">한눈에 보기</div>
                <ul>
                  {readingGuide(s).map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
                <div className="small muted">과거 움직임을 정리한 것으로, 앞으로의 가격을 예측하거나 매매를 권하는 것이 아닙니다.</div>
              </div>

              <div className="grid tiles-grid" style={{ marginBottom: 16 }}>
                <StatTile label="현재가" value={fmt(s.price)} asOf={s.asOf} />
                <StatTile label={<Term k="maAlignment">추세 배열</Term>} value={ALIGN_SHORT[s.alignment]} note={ALIGN_NOTE[s.alignment]} />
                {WINDOWS.map((w) => (
                  <StatTile
                    key={w}
                    label={<Term k="histVol">{`${w}일 변동성`}</Term>}
                    value={s.volatility[w] == null ? "—" : `${s.volatility[w].toFixed(1)}%`}
                    note="연환산"
                  />
                ))}
              </div>

              <div className="card" style={{ marginBottom: 16 }}>
                <div className="card-title">
                  가격과 <Term k="movingAverage">이동평균선</Term> (최근 1년)
                </div>
                <MultiLineChart
                  data={d.chart}
                  formatValue={fmt}
                  axisFormat={axisFormatter(d)}
                  lines={[
                    { id: "close", label: "종가", color: PRICE_COLOR, width: 2.5 },
                    ...WINDOWS.map((w) => ({ id: `ma${w}`, label: `${w}일선`, color: MA_COLORS[w] })),
                  ]}
                  height={300}
                />
              </div>

              <div className="card table-card" style={{ marginBottom: 16 }}>
                <div className="card-title" style={{ margin: "6px 8px 10px" }}>
                  이동평균선별 <Term k="disparityRange">변동폭</Term> (최근 1년)
                </div>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>평균선</th>
                        <th className="num-right hide-xs">평균선 값</th>
                        <th className="num-right">
                          <Term k="disparity">현재 이격도</Term>
                        </th>
                        <th>
                          <Term k="disparityRange">1년 이격도 범위</Term>
                        </th>
                        <th className="num-right hide-sm">평균 이격도</th>
                        <th className="num-right hide-sm">
                          <Term k="maSlope">선 방향</Term>
                        </th>
                        <th className="num-right hide-sm">
                          <Term k="daysAbove">선 위 비율</Term>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {WINDOWS.map((w) => {
                        const m = s.ma[w];
                        return (
                          <tr key={w}>
                            <td>
                              <span className="legend-item">
                                <span className="legend-dot" style={{ background: MA_COLORS[w] }} />
                                {w}일선
                              </span>
                            </td>
                            <td className="num-right hide-xs">{fmt(m.value)}</td>
                            <td className="num-right strong">
                              <Delta value={m.deviation} digits={1} signed />
                            </td>
                            <td>
                              <RangeBar low={m.devMin} high={m.devMax} value={m.deviation} format={pctFmt} label="1년 이격도" />
                            </td>
                            <td className="num-right hide-sm">{formatPct(m.devAvg, 1)}</td>
                            <td className="num-right hide-sm">
                              <Delta value={m.slope20} digits={1} signed />
                            </td>
                            <td className="num-right hide-sm">{m.daysAboveShare == null ? "—" : `${m.daysAboveShare}%`}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="card" style={{ marginBottom: 16 }}>
                <div className="card-title">
                  <Term k="disparity">이격도</Term> 추이 (%) — 0선 위면 평균보다 비싸고, 아래면 싸게 거래된 날
                </div>
                <MultiLineChart
                  data={d.chart}
                  formatValue={pctFmt}
                  zeroLine
                  lines={WINDOWS.map((w) => ({ id: `dev${w}`, label: `${w}일선 대비`, color: MA_COLORS[w] }))}
                  height={240}
                />
              </div>

              <div className="card table-card" style={{ marginBottom: 16 }}>
                <div className="card-title" style={{ margin: "6px 8px 10px" }}>
                  <Term k="priceRange">기간 변동폭</Term> (최고가·최저가)
                </div>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>기간</th>
                        <th className="num-right">최저가</th>
                        <th className="num-right">최고가</th>
                        <th className="num-right">변동폭</th>
                        <th className="num-right hide-xs">최고가 대비</th>
                        <th className="hide-sm">현재 위치</th>
                      </tr>
                    </thead>
                    <tbody>
                      {WINDOWS.map((w) => {
                        const r = s.ranges[w];
                        return (
                          <tr key={w}>
                            <td>최근 {w}거래일</td>
                            <td className="num-right">{fmt(r.low)}</td>
                            <td className="num-right">{fmt(r.high)}</td>
                            <td className="num-right strong">{r.rangePct == null ? "—" : `${r.rangePct.toFixed(1)}%`}</td>
                            <td className="num-right hide-xs">
                              <Delta value={r.fromHigh} digits={1} signed />
                            </td>
                            <td className="hide-sm">
                              <RangeBar low={r.low} high={r.high} value={s.price} format={fmt} label={`${w}거래일`} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="card">
                <div className="card-title">
                  <Term k="histVol">변동성</Term> 추이 (연환산 %) — 높을수록 하루하루 크게 출렁인 시기
                </div>
                <MultiLineChart
                  data={d.chart}
                  formatValue={(v) => (v == null ? "—" : `${v.toFixed(0)}%`)}
                  lines={WINDOWS.map((w) => ({ id: `hv${w}`, label: `${w}일 변동성`, color: MA_COLORS[w] }))}
                  height={220}
                />
              </div>
            </>
          );
        }}
      </AsyncBoundary>
    </section>
  );
}
