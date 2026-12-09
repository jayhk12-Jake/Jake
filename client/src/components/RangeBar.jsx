import { formatPrice } from "../format.js";

// 최저~최고 사이에서 현재 값이 어디쯤인지 막대 위의 점으로 보여줍니다(기본: 52주 가격 범위).
// format을 주면 가격 대신 그 형식으로 양 끝을 표시합니다(예: 이격도 %).
export default function RangeBar({ low, high, value, currency, format, label = "52주" }) {
  const fmt = format || ((v) => formatPrice(v, currency));
  if (low == null || high == null || value == null || high <= low) {
    return <span className="muted">—</span>;
  }
  const pos = Math.min(100, Math.max(0, ((value - low) / (high - low)) * 100));
  return (
    <div
      className="range-bar"
      title={`${label} 최저 ${fmt(low)} · 최고 ${fmt(high)}`}
    >
      <div className="range-track">
        <div className="range-dot" style={{ left: `${pos}%` }} />
      </div>
      <div className="range-labels">
        <span>{fmt(low)}</span>
        <span>{fmt(high)}</span>
      </div>
    </div>
  );
}
