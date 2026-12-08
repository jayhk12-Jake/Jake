import { useEffect, useState } from "react";
import { loadSnapshot } from "../api.js";
import { formatKst } from "../format.js";

// 미리보기(스냅샷) 페이지 맨 위에 붙는 안내. 언제 받은 데이터인지, 무엇이 빠졌는지 알려줍니다.
export default function SnapshotBanner() {
  const [takenAt, setTakenAt] = useState(null);
  useEffect(() => {
    loadSnapshot()
      .then((s) => setTakenAt(s.takenAt))
      .catch(() => {});
  }, []);
  return (
    <div className="snapshot-banner" role="note">
      <strong>미리보기</strong> · {takenAt ? `${formatKst(takenAt)}에 받은 실제 데이터` : "저장된 데이터"}로 만든
      화면이라 자동으로 바뀌지 않습니다. 경제지표·유동성·국내 거래량은 API 키가 있어야 나오며, 맥북에서 키를 넣고
      실행하면 모두 실시간으로 보입니다.
    </div>
  );
}
