import { Router } from "express";
import { fetchSeries } from "../services/fred.js";
import { MONEY_GROWTH } from "../config/series.js";
import { toYoY } from "./macro.js";

const router = Router();

const CHART_YEARS = 5; // 차트는 최근 5년

/** 나라별 월간 증가율을 차트용 행 [{date, us, eu, jp}]으로 합칩니다(같은 달끼리). */
export function mergeMonthly(countries, sinceDate) {
  const rows = new Map();
  for (const c of countries) {
    for (const p of c.series) {
      if (p.date < sinceDate) continue;
      const month = p.date.slice(0, 7);
      const row = rows.get(month) || { date: `${month}-01` };
      row[c.id] = p.value;
      rows.set(month, row);
    }
  }
  return [...rows.values()].sort((a, b) => a.date.localeCompare(b.date));
}

// 주소는 예전과 같이 /global-m2를 씁니다(화면·미리보기 호환).
router.get("/global-m2", async (req, res) => {
  const settled = await Promise.allSettled(
    MONEY_GROWTH.map(async (c) => {
      const raw = await fetchSeries(c.series, { limit: c.limit });
      const series = c.transform === "yoy" ? toYoY(raw) : raw;
      return {
        id: c.id,
        label: c.label,
        seriesId: c.series,
        series,
        latest: series[series.length - 1] ?? null,
        previous: series[series.length - 2] ?? null,
      };
    })
  );
  const countries = settled.filter((r) => r.status === "fulfilled").map((r) => r.value);
  const missing = settled
    .map((r, i) => (r.status === "rejected" ? { label: MONEY_GROWTH[i].label, error: r.reason?.message } : null))
    .filter(Boolean);
  if (countries.length === 0) {
    return res.status(502).json({ error: missing[0]?.error || "통화량 데이터를 받지 못했습니다" });
  }

  const since = new Date();
  since.setFullYear(since.getFullYear() - CHART_YEARS);
  res.json({
    unit: "YOY_PCT",
    countries: countries.map(({ series, ...rest }) => rest),
    chart: mergeMonthly(countries, since.toISOString().slice(0, 10)),
    missing,
  });
});

export default router;
