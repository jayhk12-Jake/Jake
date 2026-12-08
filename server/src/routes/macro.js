import { Router } from "express";
import { fetchSeries } from "../services/fred.js";
import { MACRO_INDICATORS, RATE_CHART_IDS } from "../config/series.js";

const router = Router();

/** 월간 지수를 전년 같은 달 대비 상승률(%)로 바꿉니다. */
export function toYoY(observations) {
  const byMonth = new Map(observations.map((o) => [o.date.slice(0, 7), o.value]));
  const out = [];
  for (const o of observations) {
    const [y, m] = o.date.split("-");
    const prev = byMonth.get(`${Number(y) - 1}-${m}`);
    if (prev) out.push({ date: o.date, value: ((o.value - prev) / prev) * 100 });
  }
  return out;
}

async function loadIndicator(ind) {
  const raw = await fetchSeries(ind.series, { limit: ind.limit });
  const series = ind.transform === "yoy" ? toYoY(raw) : raw;
  const latest = series[series.length - 1] ?? null;
  const previous = series[series.length - 2] ?? null;
  return {
    id: ind.id,
    label: ind.label,
    unit: ind.unit,
    desc: ind.desc || null,
    seriesId: ind.series,
    latest,
    previous,
    change: latest && previous ? latest.value - previous.value : null,
    series,
  };
}

/** 여러 일간 시리즈를 날짜 기준으로 합칩니다. 비어 있는 날은 직전 값으로 채웁니다. */
export function mergeDaily(seriesById, baseId) {
  const base = seriesById[baseId] || [];
  const cursors = Object.fromEntries(Object.keys(seriesById).map((k) => [k, { i: 0, v: null }]));
  return base.map(({ date }) => {
    const row = { date };
    for (const [id, s] of Object.entries(seriesById)) {
      const c = cursors[id];
      while (c.i < s.length && s[c.i].date <= date) c.v = s[c.i++].value;
      row[id] = c.v;
    }
    return row;
  });
}

router.get("/macro", async (req, res) => {
  const results = await Promise.allSettled(MACRO_INDICATORS.map(loadIndicator));

  const indicators = results.map((r, i) =>
    r.status === "fulfilled"
      ? { ok: true, ...r.value, series: undefined }
      : { ok: false, id: MACRO_INDICATORS[i].id, label: MACRO_INDICATORS[i].label, error: r.reason?.message }
  );

  if (indicators.every((ind) => !ind.ok)) {
    return res.status(502).json({ error: indicators[0].error });
  }

  // 금리 추이 차트: 최근 약 2년
  const rateSeries = {};
  results.forEach((r, i) => {
    const id = MACRO_INDICATORS[i].id;
    if (r.status === "fulfilled" && RATE_CHART_IDS.includes(id)) rateSeries[id] = r.value.series;
  });
  const baseId = rateSeries.ust10y ? "ust10y" : Object.keys(rateSeries)[0];
  const rateChart = baseId ? mergeDaily(rateSeries, baseId) : [];

  res.json({
    indicators,
    rateChart: {
      series: RATE_CHART_IDS.filter((id) => rateSeries[id]).map((id) => ({
        id,
        label: MACRO_INDICATORS.find((m) => m.id === id).label,
      })),
      data: rateChart,
    },
  });
});

export default router;
