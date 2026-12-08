import { formatPrice } from "../format.js";

// 52주 최저~최고 사이에서 현재가가 어디쯤인지 막대 위의 점으로 보여줍니다.
export default function RangeBar({ low, high, value, currency }) {
  if (low == null || high == null || value == null || high <= low) {
    return <span className="muted">—</span>;
  }
  const pos = Math.min(100, Math.max(0, ((value - low) / (high - low)) * 100));
  return (
    <div
      className="range-bar"
      title={`52주 최저 ${formatPrice(low, currency)} · 최고 ${formatPrice(high, currency)}`}
    >
      <div className="range-track">
        <div className="range-dot" style={{ left: `${pos}%` }} />
      </div>
      <div className="range-labels">
        <span>{formatPrice(low, currency)}</span>
        <span>{formatPrice(high, currency)}</span>
      </div>
    </div>
  );
}
