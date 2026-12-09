import { api, VOLATILITY_DEFAULTS } from "./api.js";
import { buildInsights } from "./insights.js";

// 시사점·투자 포인트 탭이 함께 쓰는 데이터 묶음. 하나가 실패해도 나머지로 계산합니다.
const SOURCES = [
  { key: "macro", name: "경제지표", load: () => api.macro() },
  { key: "netLiquidity", name: "Fed 순유동성", load: () => api.netLiquidity() },
  { key: "m2", name: "통화량", load: () => api.globalM2() },
  { key: "dxy", name: "달러·환율", load: () => api.dxyFx() },
  { key: "volatility", name: "변동성", load: () => api.volatility(VOLATILITY_DEFAULTS) },
  { key: "kr", name: "국내 거래량", load: () => api.topVolumeKr() },
  { key: "us", name: "미국 거래량", load: () => api.topVolumeUs() },
  { key: "commentary", name: "해설", load: () => api.commentary(), optional: true },
  { key: "actionPlan", name: "액션 플랜", load: () => api.actionPlan(), optional: true },
];

export async function loadMarketData() {
  const settled = await Promise.allSettled(SOURCES.map((s) => s.load()));
  const data = {};
  const failed = [];
  settled.forEach((r, i) => {
    const src = SOURCES[i];
    if (r.status === "fulfilled") data[src.key] = r.value;
    else if (!src.optional) failed.push(src.name);
  });
  if (failed.length === SOURCES.filter((s) => !s.optional).length) {
    throw new Error("시사점을 만들 데이터를 하나도 받지 못했습니다.");
  }
  return { data, failed, result: buildInsights(data) };
}
