import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine } from "recharts";
import ChartTooltip from "./ChartTooltip.jsx";

const COLORS = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-7)"];

// 여러 선을 한 차트에 그립니다. data: [{date, id1: v, id2: v}], lines: [{id, label}]
// zeroLine: 0 기준선 표시(증가율처럼 플러스/마이너스가 의미 있는 값)
export default function MultiLineChart({ data, lines, formatValue = (v) => v, zeroLine = false, height = 280 }) {
  return (
    <>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="var(--gridline)" vertical={false} />
          <XAxis
            dataKey="date"
            tick={{ fill: "var(--text-muted)", fontSize: 11 }}
            axisLine={{ stroke: "var(--baseline)" }}
            tickLine={false}
            minTickGap={48}
            tickFormatter={(d) => d.slice(0, 7)}
          />
          <YAxis
            domain={["auto", "auto"]}
            tick={{ fill: "var(--text-muted)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={formatValue}
            width={52}
          />
          {zeroLine && <ReferenceLine y={0} stroke="var(--baseline)" />}
          <Tooltip content={<ChartTooltip formatValue={(v) => (v == null ? "—" : formatValue(v))} />} />
          {lines.map((l, i) => (
            <Line
              key={l.id}
              type="monotone"
              dataKey={l.id}
              name={l.label}
              stroke={COLORS[i % COLORS.length]}
              strokeWidth={2}
              dot={false}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <div className="legend-row">
        {lines.map((l, i) => (
          <span key={l.id} className="legend-item">
            <span className="legend-dot" style={{ background: COLORS[i % COLORS.length] }} />
            {l.label}
          </span>
        ))}
      </div>
    </>
  );
}
