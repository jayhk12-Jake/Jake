import { useApiData } from "../useApiData.js";
import { api } from "../api.js";
import Section from "../components/Section.jsx";
import AsyncBoundary from "../components/AsyncBoundary.jsx";
import StatTile from "../components/StatTile.jsx";
import Term from "../components/Term.jsx";
import NetLiquidityChart from "../components/NetLiquidityChart.jsx";
import StackedAreaChart from "../components/StackedAreaChart.jsx";
import DxyFxPanel from "../components/DxyFxPanel.jsx";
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
        desc="Fed / ECB / BOJ / PBOC 총자산을 USD로 환산해 합산했습니다."
      >
        <AsyncBoundary state={centralBanks}>
          {(data) => (
            <>
              <div className="grid tiles-grid" style={{ marginBottom: 16 }}>
                <StatTile label="4대 중앙은행 합계" value={formatUsdFromMillions(data.latestTotalUsdMillions)} />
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
                data={mergeByDate(data.banks)}
                groups={data.banks.map((b) => ({ id: b.id, label: b.label }))}
              />
            </>
          )}
        </AsyncBoundary>
      </Section>

      <Section
        title={
          <>
            글로벌 <Term k="m2">M2 통화량</Term>
          </>
        }
        desc="미국 / 유로존 / 중국 / 일본 M2를 USD로 환산해 합산했습니다."
      >
        <AsyncBoundary state={globalM2}>
          {(data) => (
            <>
              <div className="grid tiles-grid" style={{ marginBottom: 16 }}>
                <StatTile label="글로벌 M2 합계" value={formatUsdFromMillions(data.latestTotalUsdMillions)} />
                {data.countries.map((c) => (
                  <StatTile
                    key={c.id}
                    label={c.label}
                    value={formatUsdFromMillions(c.series[c.series.length - 1]?.usdMillions)}
                    asOf={c.series[c.series.length - 1]?.date}
                  />
                ))}
              </div>
              <StackedAreaChart
                data={mergeByDate(data.countries)}
                groups={data.countries.map((c) => ({ id: c.id, label: c.label }))}
              />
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
