import { useEffect, useState } from "react";
import { api, DEFAULT_WATCHLIST } from "../api.js";
import { useApiData } from "../useApiData.js";
import Section from "../components/Section.jsx";
import AsyncBoundary from "../components/AsyncBoundary.jsx";
import Term from "../components/Term.jsx";
import Delta from "../components/Delta.jsx";
import Sparkline from "../components/Sparkline.jsx";
import RangeBar from "../components/RangeBar.jsx";
import StockDetail from "../components/StockDetail.jsx";
import { formatPrice } from "../format.js";

const STORAGE_KEY = "dashboard.watchlist";
const DEFAULT_SYMBOLS = DEFAULT_WATCHLIST;
const MAX_SYMBOLS = 20;
// 서버와 같은 규칙: 영문·숫자로 시작, 점(.) 하이픈(-) ^ = 허용. 예) BRK-B, 005930.KS, ^GSPC
const SYMBOL_RE = /^[A-Z0-9^][A-Z0-9.\-=^]{0,14}$/;

// 나중에 기본값에 추가한 종목. 이미 목록을 저장해 둔 브라우저에도 한 번만 덧붙입니다
// (사용자가 지운 뒤에는 다시 넣지 않도록 덧붙인 기록을 따로 저장).
const ADDED_DEFAULTS = ["000660.KS", "SPCX", "GLD", "USDE", "005930.KS", "OKLO"];
const ADDED_KEY = "dashboard.watchlist.addedDefaults";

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
    // 저장된 값이 깨졌거나 저장소를 쓸 수 없으면 기본값 사용
  }
  return DEFAULT_SYMBOLS;
}

export default function WatchlistTab() {
  const [symbols, setSymbols] = useState(loadSymbols);
  const [selected, setSelected] = useState(null);
  const [input, setInput] = useState("");
  const [inputError, setInputError] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(symbols));
    } catch {
      // 저장소를 쓸 수 없는 환경(사생활 보호 모드 등)에서는 저장만 건너뜁니다.
    }
  }, [symbols]);

  const state = useApiData(() => api.watchlist(symbols), [symbols.join(",")]);

  const addSymbol = (e) => {
    e.preventDefault();
    const s = input.trim().toUpperCase();
    if (!s) return;
    if (!SYMBOL_RE.test(s)) return setInputError("영문 티커(예: AAPL)나 005930.KS 형식으로 입력하세요.");
    if (symbols.includes(s)) return setInputError(`${s}는 이미 목록에 있습니다.`);
    if (symbols.length >= MAX_SYMBOLS) return setInputError(`최대 ${MAX_SYMBOLS}개까지 담을 수 있습니다.`);
    setSymbols([...symbols, s]);
    setInput("");
    setInputError("");
  };

  const removeSymbol = (s) => {
    setSymbols(symbols.filter((x) => x !== s));
    if (selected === s) setSelected(null);
  };

  return (
    <>
      <Section
        title={<Term k="watchlist">관심 종목</Term>}
        desc="종목을 누르면 아래에 가격 차트와 최근 공시가 나옵니다. 미국 주식은 미국 장 마감 기준이며 약 10분마다 갱신됩니다."
        actions={
          <button type="button" className="btn btn-ghost" onClick={state.reload} disabled={state.status === "loading"}>
            {state.status === "loading" ? "갱신 중…" : "새로고침"}
          </button>
        }
      >
        <form className="add-form" onSubmit={addSymbol}>
          <label htmlFor="add-symbol" className="sr-only">
            추가할 종목 티커
          </label>
          <input
            id="add-symbol"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setInputError("");
            }}
            placeholder="종목 추가 (예: TSLA, 005930.KS)"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
          />
          <button type="submit" className="btn">
            추가
          </button>
          <span className="muted small">
            <Term k="ticker">티커가 뭔가요?</Term>
          </span>
          {inputError && (
            <div className="form-error" role="alert">
              {inputError}
            </div>
          )}
        </form>

        <AsyncBoundary state={state}>
          {(data) => (
            <div className="card table-card">
              <div className="table-scroll">
                <table className="watch-table">
                  <thead>
                    <tr>
                      <th>종목</th>
                      <th className="num-right">현재가</th>
                      <th className="num-right">
                        <Term k="changePct">일간</Term>
                      </th>
                      <th className="num-right hide-xs">
                        <Term k="return1m">1개월</Term>
                      </th>
                      <th className="num-right">
                        <Term k="return1y">1년</Term>
                      </th>
                      <th className="hide-sm">
                        <Term k="range52">52주 범위</Term>
                      </th>
                      <th className="hide-sm">
                        <Term k="sparkline">3개월 추이</Term>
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
                            <div className="sym-line">
                              {/* 키보드로도 고를 수 있도록 티커는 버튼으로 둡니다(행 전체 클릭도 가능). */}
                              <button
                                type="button"
                                className="link-btn sym"
                                aria-label={`${row.symbol} 차트와 공시 보기`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelected(row.symbol);
                                }}
                              >
                                {row.symbol}
                              </button>
                              {row.type === "ETF" && (
                                <span className="tag tag-other" onClick={(e) => e.stopPropagation()}>
                                  <Term k="etf">ETF</Term>
                                </span>
                              )}
                            </div>
                            <span className="sub">{row.name}</span>
                          </td>
                          <td className="num-right strong">{formatPrice(row.price, row.currency)}</td>
                          <td className="num-right">
                            <Delta value={row.changePct} />
                          </td>
                          <td className="num-right hide-xs">
                            <Delta value={row.return1m} digits={1} />
                          </td>
                          <td className="num-right">
                            <Delta value={row.return1y} digits={1} />
                          </td>
                          <td className="hide-sm">
                            <RangeBar low={row.low52} high={row.high52} value={row.price} currency={row.currency} />
                          </td>
                          <td className="hide-sm">
                            <Sparkline values={row.sparkline} />
                          </td>
                          <td>
                            <button
                              type="button"
                              className="icon-btn"
                              aria-label={`${row.symbol} 관심 종목에서 삭제`}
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
                            <button
                              type="button"
                              className="icon-btn"
                              aria-label={`${row.symbol} 삭제`}
                              onClick={() => removeSymbol(row.symbol)}
                            >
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
                출처: Yahoo Finance (<Term k="officialSource">비공식</Term>) · 기준일:{" "}
                {data.rows.find((r) => r.ok)?.asOf ?? "—"}
                {symbols.join(",") !== DEFAULT_SYMBOLS.join(",") && (
                  <>
                    {" · "}
                    <button type="button" className="link-btn inline" onClick={() => setSymbols(DEFAULT_SYMBOLS)}>
                      기본 목록으로 되돌리기
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </AsyncBoundary>
      </Section>

      {selected && <StockDetail symbol={selected} onClose={() => setSelected(null)} />}
    </>
  );
}
