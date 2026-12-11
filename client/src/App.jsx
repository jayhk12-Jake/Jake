import { useEffect, useState } from "react";
import WatchlistTab from "./pages/WatchlistTab.jsx";
import MacroTab from "./pages/MacroTab.jsx";
import { KrVolumeTab, UsVolumeTab } from "./pages/VolumeTabs.jsx";
import VolatilityTab from "./pages/VolatilityTab.jsx";
import InsightsTab from "./pages/InsightsTab.jsx";
import PointsTab from "./pages/PointsTab.jsx";
import TokenNewsTab from "./pages/TokenNewsTab.jsx";
import ApplyhomeTab from "./pages/ApplyhomeTab.jsx";
import LiquidityTab from "./pages/LiquidityTab.jsx";
import StatusTab from "./pages/StatusTab.jsx";
import GlossaryTab from "./pages/GlossaryTab.jsx";
import SnapshotBanner from "./components/SnapshotBanner.jsx";
import AsOfBadge from "./components/AsOfBadge.jsx";
import { IS_SNAPSHOT } from "./api.js";

// 탭 목록. 주소 끝의 #watchlist 같은 표시로 어느 탭인지 기억하므로,
// 새로고침하거나 즐겨찾기해도 같은 탭이 열립니다.
const TABS = [
  { id: "insights", label: "시사점", Component: InsightsTab },
  { id: "points", label: "투자 포인트", Component: PointsTab },
  { id: "watchlist", label: "관심 종목", Component: WatchlistTab },
  { id: "macro", label: "경제지표", Component: MacroTab },
  { id: "kr-volume", label: "국내 거래량", Component: KrVolumeTab },
  { id: "us-volume", label: "미국 거래량", Component: UsVolumeTab },
  { id: "volatility", label: "변동성", Component: VolatilityTab },
  { id: "token-news", label: "자산토큰화 뉴스", Component: TokenNewsTab },
  { id: "applyhome", label: "청약", Component: ApplyhomeTab },
  { id: "liquidity", label: "유동성", Component: LiquidityTab },
  { id: "status", label: "연결 상태", Component: StatusTab },
  { id: "glossary", label: "용어 사전", Component: GlossaryTab },
];

// 예전 주소(#volume)로 즐겨찾기한 경우를 위한 연결
const OLD_IDS = { volume: "kr-volume" };

function tabFromHash() {
  const raw = window.location.hash.replace("#", "");
  const id = OLD_IDS[raw] || raw;
  return TABS.some((t) => t.id === id) ? id : TABS[0].id;
}

export default function App() {
  const [tab, setTab] = useState(tabFromHash);

  useEffect(() => {
    const onHash = () => {
      setTab(tabFromHash());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const Active = TABS.find((t) => t.id === tab).Component;

  return (
    <div className="app">
      <header className="app-header">
        <h1>투자 대시보드</h1>
        <AsOfBadge />
        <span className="subtitle">시사점 · 관심 종목 · 경제지표 · 거래량 · 변동성 · 청약 · 유동성 — ⓘ를 누르면 용어 설명이 나옵니다</span>
      </header>

      {IS_SNAPSHOT && <SnapshotBanner />}

      <nav className="tabs" aria-label="대시보드 탭">
        {TABS.map((t) => (
          <a
            key={t.id}
            href={`#${t.id}`}
            className={`tab ${tab === t.id ? "active" : ""}`}
            aria-current={tab === t.id ? "page" : undefined}
          >
            {t.label}
          </a>
        ))}
      </nav>

      {/* 탭을 열 때만 그 탭의 데이터를 불러옵니다(필요 없는 요청을 줄이기 위해). */}
      <main key={tab}>
        <Active />
      </main>

      <footer className="app-footer">
        이 대시보드는 정보 제공용이며 투자 권유가 아닙니다. 데이터는 지연되거나 틀릴 수 있으니 중요한 결정 전에는 원문을
        확인하세요.
      </footer>
    </div>
  );
}
