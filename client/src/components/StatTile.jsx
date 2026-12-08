import Delta from "./Delta.jsx";

// 숫자 하나를 크게 보여주는 카드.
//  deltaPct  : 변화율(또는 deltaUnit이 %p면 변화량)
//  deltaUnit : "%"(기본) 또는 "%p" 등
//  tone      : "neutral"이면 오르내림에 색을 입히지 않습니다(좋고 나쁨을 단정할 수 없는 지표)
export default function StatTile({ label, value, deltaPct, deltaUnit = "%", tone, asOf, note, deltaLabel }) {
  return (
    <div className="card stat-tile">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {deltaPct != null && (
        <div className="delta-row">
          <Delta value={deltaPct} unit={deltaUnit} tone={tone} />
          {deltaLabel && <span className="muted"> {deltaLabel}</span>}
        </div>
      )}
      {note && <div className="tile-note">{note}</div>}
      {asOf && <div className="as-of">기준일: {asOf}</div>}
    </div>
  );
}
