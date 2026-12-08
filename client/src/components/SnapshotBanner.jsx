import { useEffect, useState } from "react";
import { loadSnapshot } from "../api.js";
import { formatKst } from "../format.js";

// 미리보기에서 빠질 수 있는 데이터와 그 이름. 저장된 응답이 오류면 안내에 넣습니다.
const CHECKS = [
  { name: "경제지표", failed: (r) => r["/api/macro"]?.status >= 400 },
  { name: "유동성", failed: (r) => r["/api/net-liquidity"]?.status >= 400 },
  { name: "미국 거래량", failed: (r) => r["/api/stocks/top-volume"]?.body?.global?.ok === false },
  { name: "국내 거래량", failed: (r) => r["/api/stocks/top-volume"]?.body?.domestic?.ok === false },
];

// 미리보기(스냅샷) 페이지 맨 위에 붙는 안내. 언제 받은 데이터인지, 무엇이 빠졌는지 알려줍니다.
export default function SnapshotBanner() {
  const [info, setInfo] = useState(null);
  useEffect(() => {
    loadSnapshot()
      .then((s) => setInfo({ takenAt: s.takenAt, missing: CHECKS.filter((c) => c.failed(s.responses)).map((c) => c.name) }))
      .catch(() => {});
  }, []);
  return (
    <div className="snapshot-banner" role="note">
      <strong>미리보기</strong> · {info ? `${formatKst(info.takenAt)}에 받은 실제 데이터` : "저장된 데이터"}로 만든
      화면이라 자동으로 바뀌지 않습니다.
      {info?.missing.length > 0 && (
        <> {info.missing.join("·")}는 API 키가 없어 빠졌습니다.</>
      )}{" "}
      맥북에서 실행하면 모두 실시간으로 보입니다.
    </div>
  );
}
