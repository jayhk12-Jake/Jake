import { useEffect, useRef, useState } from "react";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { api } from "../api.js";
import { useApiData } from "../useApiData.js";
import AsyncBoundary from "./AsyncBoundary.jsx";
import ChartTooltip from "./ChartTooltip.jsx";
import Term from "./Term.jsx";
import Delta from "./Delta.jsx";
import { FORM_TERM } from "../glossary.js";
import { formatPrice } from "../format.js";

const RANGES = [
  { id: "1mo", label: "1개월" },
  { id: "6mo", label: "6개월" },
  { id: "1y", label: "1년" },
  { id: "5y", label: "5년" },
];

// TradingView 표기: 한국 종목 005930.KS → KRX:005930, 그 외는 그대로
function toTradingViewSymbol(symbol) {
  const m = symbol.match(/^(\d{6})\.(KS|KQ)$/);
  return m ? `KRX:${m[1]}` : symbol.replace("-", ".");
}

export default function StockDetail({ symbol, onClose }) {
  const [range, setRange] = useState("1y");
  const history = useApiData(() => api.history(symbol, range), [symbol, range]);
  const filings = useApiData(() => api.filings(symbol), [symbol]);
  const ref = useRef(null);

  // 종목을 고르면 상세 화면으로 부드럽게 이동
  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [symbol]);

  return (
    <section className="section detail" ref={ref} aria-label={`${symbol} 상세`}>
      <div className="detail-head">
        <h2 className="section-title">
          {symbol}
          {history.data?.name && <span className="muted"> · {history.data.name}</span>}
        </h2>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          닫기
        </button>
      </div>

      <div className="card">
        <div className="toolbar">
          <div className="seg" role="group" aria-label="차트 기간">
            {RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                className={range === r.id ? "active" : ""}
                aria-pressed={range === r.id}
                onClick={() => setRange(r.id)}
              >
                {r.label}
              </button>
            ))}
          </div>
          <a
            className="btn btn-ghost"
            href={`https://www.tradingview.com/chart/?symbol=${encodeURIComponent(toTradingViewSymbol(symbol))}`}
            target="_blank"
            rel="noreferrer"
          >
            TradingView에서 자세히 보기 ↗
          </a>
        </div>
        <AsyncBoundary state={history}>
          {(data) => <PriceChart data={data} />}
        </AsyncBoundary>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-title">
          최근 <Term k="sec">SEC</Term> <Term k="filing">공시</Term>
        </div>
        <AsyncBoundary state={filings}>
          {(data) =>
            !data.found ? (
              <p className="muted small">
                {symbol}는 SEC 기업 공시 대상이 아닙니다. <Term k="etf">ETF</Term>, 지수, 한국 종목은 SEC에 회사 공시를
                내지 않습니다.
              </p>
            ) : data.filings.length === 0 ? (
              <p className="muted small">최근 주요 공시가 없습니다.</p>
            ) : (
              <>
                <ul className="filing-list">
                  {data.filings.map((f) => (
                    <li key={f.url}>
                      <span className="filing-date">{f.filingDate}</span>
                      <span className="filing-form">
                        {FORM_TERM[f.form] ? <Term k={FORM_TERM[f.form]}>{f.form}</Term> : f.form}
                      </span>
                      <a href={f.url} target="_blank" rel="noreferrer">
                        {f.formLabel}
                        {f.reportDate && <span className="muted"> (기준 {f.reportDate})</span>} ↗
                      </a>
                    </li>
                  ))}
                </ul>
                <div className="data-source-note">
                  원문은 영어입니다. 전체 목록:{" "}
                  <a href={data.edgarUrl} target="_blank" rel="noreferrer">
                    SEC EDGAR ↗
                  </a>
                </div>
              </>
            )
          }
        </AsyncBoundary>
      </div>
    </section>
  );
}

function PriceChart({ data }) {
  const series = data.series;
  if (!series?.length) return <p className="muted small">가격 데이터가 없습니다.</p>;
  const first = series[0].close;
  const last = series[series.length - 1].close;
  const change = ((last - first) / first) * 100;
  const color = last >= first ? "var(--price-up)" : "var(--price-down)";
  const fmt = (v) => formatPrice(v, data.currency);

  return (
    <>
      <div className="chart-summary">
        <span className="big">{fmt(last)}</span>
        <Delta value={change} />
        <span className="muted small">
          기간 수익률 ({series[0].date} ~ {series[series.length - 1].date})
        </span>
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <AreaChart data={series} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.22} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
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
            tickFormatter={fmt}
            width={72}
          />
          <Tooltip content={<ChartTooltip formatValue={fmt} />} />
          <Area
            type="monotone"
            dataKey="close"
            name="종가"
            stroke={color}
            strokeWidth={2}
            fill="url(#priceFill)"
            dot={false}
            activeDot={{ r: 4 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
      <div className="data-source-note">
        종가 기준 · 출처: Yahoo Finance · 5년은 주간 데이터
      </div>
    </>
  );
}
