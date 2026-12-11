import { useEffect, useState } from "react";
import { IS_SNAPSHOT, loadSnapshot } from "../api.js";
import { formatKstLabel } from "../format.js";

// 대시보드 맨 위의 기준 시각: "12월 11일 (금) KST 09:00 기준"
//  - 파일/미리보기(스냅샷): 데이터를 받은 시각
//  - 실시간(서버 실행): 이 화면을 연(새로고침한) 시각
export default function AsOfBadge() {
  const [iso, setIso] = useState(IS_SNAPSHOT ? null : new Date().toISOString());

  useEffect(() => {
    if (IS_SNAPSHOT) loadSnapshot().then((s) => setIso(s.takenAt)).catch(() => {});
  }, []);

  return (
    <div className="as-of-badge" title={IS_SNAPSHOT ? "이 시각에 받은 데이터로 만든 화면입니다" : "실시간 화면 — 이 시각에 연(새로고침한) 화면입니다"}>
      📅 <strong>{iso ? formatKstLabel(iso) : "…"}</strong> 기준{IS_SNAPSHOT ? "" : " · 실시간"}
    </div>
  );
}
