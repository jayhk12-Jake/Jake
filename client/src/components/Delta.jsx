// 오르고 내림을 한국식 색으로 표시합니다: 상승 빨강 ▲, 하락 파랑 ▼, 변동 없음 회색.
// unit="%"  → "▲ 1.23%"     (가격 등락률)
// unit="%p" → "▲ 0.25%p"    (금리처럼 이미 %인 값의 차이)
// tone="neutral" 이면 색 없이 회색으로만 보여줍니다(오르는 게 좋은지 나쁜지 정할 수 없는 지표).
export default function Delta({ value, unit = "%", digits = 2, tone, signed = false }) {
  if (value == null || Number.isNaN(value)) return <span className="delta neutral">—</span>;
  // 반올림해서 0이 되는 아주 작은 변화(예: -0.001%)는 "변동 없음"으로 봅니다(“–0.00%” 같은 표시 방지).
  const rounded = Number(value.toFixed(digits));
  const dir = rounded > 0 ? "up" : rounded < 0 ? "down" : "flat";
  if (dir === "flat") value = 0;
  const icon = dir === "up" ? "▲" : dir === "down" ? "▼" : "";
  const cls = tone === "neutral" ? "neutral" : dir === "flat" ? "neutral" : dir;
  const label = dir === "up" ? "상승" : dir === "down" ? "하락" : "변동 없음";
  const shown = signed ? `${value > 0 ? "+" : ""}${value.toFixed(digits)}` : Math.abs(value).toFixed(digits);
  return (
    <span className={`delta ${cls}`} aria-label={`${label} ${Math.abs(value).toFixed(digits)}${unit}`}>
      <span aria-hidden="true">{icon}</span>
      {shown}
      {unit}
    </span>
  );
}
