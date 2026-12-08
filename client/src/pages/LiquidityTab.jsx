import { useApiData } from "../useApiData.js";
import { api } from "../api.js";
import Section from "../components/Section.jsx";
import AsyncBoundary from "../components/AsyncBoundary.jsx";
import StatTile from "../components/StatTile.jsx";
import Term from "../components/Term.jsx";
import NetLiquidityChart from "../components/NetLiquidityChart.jsx";
import StackedAreaChart from "../components/StackedAreaChart.jsx";
import DxyFxPanel from "../components/DxyFxPanel.jsx";
import MultiLineChart from "../components/MultiLineChart.jsx";
import { mergeByDate } from "../mergeSeries.js";
import { formatUsdFromMillions } from "../format.js";

function computeDeltaPct(series, key) {
  const clean = series.filter((d) => d[key] != null);
  if (clean.length < 2) return null;
  const last = clean[clean.length - 1][key];
  const prev = clean[clean.length - 2][key];
  return ((last - prev) / prev) * 100;
}

// 글로벌 유동성(시장에 풀린 돈의 양) 모니터링. 원래 대시보드의 화면을 탭 하나로 옮긴 것입니다.
export default function LiquidityTab() {
  const netLiquidity = useApiData(api.netLiquidity, []);
  const centralBanks = useApiData(api.centralBanks, []);
  const globalM2 = useApiData(api.globalM2, []);
  const dxyFx = useApiData(api.dxyFx, []);

  return (
    <>
      <Section
        title={
          <>
            Fed <Term k="netLiquidity">순유동성</Term>
          </>
        }
        desc="Fed 총자산 − 재무부 일반계정(TGA) − 익일 역레포(ON RRP). 위험자산 유동성 환경의 대표 지표입니다."
      >
        <AsyncBoundary state={netLiquidity}>
          {(data) => (
            <>
              <div className="grid tiles-grid" style={{ marginBottom: 16 }}>
                <StatTile
                  label={<Term k="netLiquidity">Fed 순유동성</Term>}
                  value={formatUsdFromMillions(data.latest?.netLiquidity)}
                  deltaPct={computeDeltaPct(data.series, "netLiquidity")}
                  asOf={data.latest?.date}
                />
                <StatTile
                  label={<Term k="walcl">Fed 총자산 (WALCL)</Term>}
                  value={formatUsdFromMillions(data.latest?.fedAssets)}
                  asOf={data.latest?.date}
                />
                <StatTile
                  label={<Term k="tga">재무부 일반계정 (TGA)</Term>}
                  value={formatUsdFromMillions(data.latest?.tga)}
                  asOf={data.latest?.date}
                />
                <StatTile
                  label={<Term k="rrp">익일 역레포 (ON RRP)</Term>}
                  value={formatUsdFromMillions(data.latest?.rrp)}
                  asOf={data.latest?.date}
                />
              </div>
              <NetLiquidityChart series={data.series} />
            </>
          )}
        </AsyncBoundary>
      </Section>

      <Section
        title={<Term k="balanceSheet">주요국 중앙은행 대차대조표</Term>}
        desc="미국(Fed) / 유럽(ECB) / 일본(BOJ) 중앙은행 총자산을 USD로 환산해 합산했습니다. 중국(PBOC)은 FRED가 데이터 제공을 중단해 빠졌습니다."
      >
        <AsyncBoundary state={centralBanks}>
          {(data) => (
            <>
              <div className="grid tiles-grid" style={{ marginBottom: 16 }}>
                <StatTile
                  label={`${data.banks.length}개 중앙은행 합계`}
                  value={formatUsdFromMillions(data.latestTotalUsdMillions)}
                />
                {data.banks.map((bank) => (
                  <StatTile
                    key={bank.id}
                    label={bank.label}
                    value={formatUsdFromMillions(bank.series[bank.series.length - 1]?.usdMillions)}
                    asOf={bank.series[bank.series.length - 1]?.date}
                  />
                ))}
              </div>
              <StackedAreaChart
                data={data.chart ?? mergeByDate(data.banks)}
                groups={data.banks.map((b) => ({ id: b.id, label: b.label }))}
              />
              {data.missing?.length > 0 && (
                <div className="warn-box small" style={{ marginTop: 8 }}>
                  받지 못한 데이터: {data.missing.map((m) => `${m.label} (${m.error})`).join(", ")}
                </div>
              )}
            </>
          )}
        </AsyncBoundary>
      </Section>

      <Section
        title={
          <>
            주요국 <Term k="m2">통화량</Term> 증가율
          </>
        }
        desc="시중에 풀린 돈이 1년 전보다 몇 % 늘었는지입니다. 높아지면 돈이 많이 풀리는 중, 마이너스면 줄어드는 중이라는 뜻입니다. (중국은 FRED가 데이터 제공을 중단해 빠졌습니다.)"
      >
        <AsyncBoundary state={globalM2}>
          {(data) => (
            <>
              <div className="grid tiles-grid" style={{ marginBottom: 16 }}>
                {data.countries.map((c) => (
                  <StatTile
                    key={c.id}
                    label={c.label}
                    value={c.latest ? `${c.latest.value > 0 ? "+" : ""}${c.latest.value.toFixed(1)}%` : "—"}
                    deltaPct={c.latest && c.previous ? c.latest.value - c.previous.value : null}
                    deltaUnit="%p"
                    tone="neutral"
                    deltaLabel="전월 대비"
                    asOf={c.latest?.date?.slice(0, 7)}
                  />
                ))}
              </div>
              <div className="card">
                <MultiLineChart
                  data={data.chart}
                  lines={data.countries.map((c) => ({ id: c.id, label: c.label }))}
                  formatValue={(v) => `${v.toFixed(0)}%`}
                  zeroLine
                />
                <div className="data-source-note">
                  전년 같은 달 대비 증가율 · 출처: <Term k="fred">FRED</Term> (미국 M2, OECD 유로존·일본 M3) · 나라마다
                  발표가 늦어 최신 달이 다를 수 있습니다
                </div>
              </div>
              {data.missing?.length > 0 && (
                <div className="warn-box small" style={{ marginTop: 8 }}>
                  받지 못한 데이터: {data.missing.map((m) => `${m.label} (${m.error})`).join(", ")}
                </div>
              )}
            </>
          )}
        </AsyncBoundary>
      </Section>

      <Section
        title={
          <>
            <Term k="dxy">달러 인덱스 (DXY)</Term> & 주요 환율
          </>
        }
      >
        <AsyncBoundary state={dxyFx}>{(data) => <DxyFxPanel dxy={data.dxy} fx={data.fx} />}</AsyncBoundary>
      </Section>
    </>
  );
}
