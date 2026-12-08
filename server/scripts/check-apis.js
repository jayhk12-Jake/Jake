// 터미널에서 모든 데이터 출처의 연결 상태를 점검합니다.
//   cd server
//   npm run check
// 모두 연결되면 종료 코드 0, 하나라도 문제가 있으면 1을 돌려줍니다(자동 점검에 쓸 수 있게).
import "dotenv/config";
import { runChecks } from "../src/routes/status.js";

const ICON = { ok: "✅ 연결됨  ", error: "❌ 연결 실패", not_configured: "⚠️  설정 필요" };

const { sources } = await runChecks();
console.log("\n데이터 출처 연결 점검\n");
for (const s of sources) {
  const ms = s.ms != null ? ` (${s.ms}ms)` : "";
  console.log(`${ICON[s.status]}  ${s.name}${ms}`);
  console.log(`              ${s.detail}`);
  if (s.status !== "ok" && s.howToGet) console.log(`              → ${s.howToGet}`);
}
const ok = sources.filter((s) => s.status === "ok").length;
console.log(`\n${sources.length}개 중 ${ok}개 연결됨\n`);
process.exit(ok === sources.length ? 0 : 1);
