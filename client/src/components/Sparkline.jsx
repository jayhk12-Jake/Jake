// 표 안에 들어가는 작은 가격 추이 선. 시작보다 끝이 높으면 빨강, 낮으면 파랑(한국식).
export default function Sparkline({ values, width = 96, height = 28 }) {
  const pts = (values || []).filter((v) => v != null && !Number.isNaN(v));
  if (pts.length < 2) return <span className="muted">—</span>;
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;
  const step = width / (pts.length - 1);
  const d = pts
    .map((v, i) => `${i === 0 ? "M" : "L"}${(i * step).toFixed(1)},${(height - 2 - ((v - min) / span) * (height - 4)).toFixed(1)}`)
    .join(" ");
  const up = pts[pts.length - 1] >= pts[0];
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="sparkline"
      role="img"
      aria-label={`최근 추이 ${up ? "상승" : "하락"}`}
    >
      <path d={d} fill="none" stroke={up ? "var(--price-up)" : "var(--price-down)"} strokeWidth="1.5" />
    </svg>
  );
}
