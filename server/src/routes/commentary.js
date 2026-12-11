import { Router } from "express";
import { readFile } from "node:fs/promises";

const router = Router();

// 사람 또는 Claude가 쓴 글을 보여주는 두 주소. 파일이 있을 때만 응답합니다(없으면 화면에서 숨김).
//  /api/commentary  → 시사점 탭 맨 위 해설       (server/data/commentary.json,  COMMENTARY_FILE로 변경 가능)
//    { writtenAt, author, headline, sections: [{ title, body }] }
//  /api/action-plan → 투자 포인트 탭의 오늘의 액션 (server/data/action-plan.json, ACTION_PLAN_FILE로 변경 가능)
//    { writtenAt, author, headline, actions: [{ when, text, why }], watch: [문장], notes }
//  /api/token-digest → 자산토큰화 뉴스 탭의 한국어 요약 (server/data/token-digest.json)
//    { writtenAt, author, headline, points: [{ title, body }] }
const FILES = {
  commentary: { env: "COMMENTARY_FILE", file: "commentary.json", valid: (j) => j.headline && Array.isArray(j.sections), name: "해설" },
  "token-digest": { env: "TOKEN_DIGEST_FILE", file: "token-digest.json", valid: (j) => j.headline && Array.isArray(j.points), name: "토큰화 뉴스 요약" },
  "action-plan": { env: "ACTION_PLAN_FILE", file: "action-plan.json", valid: (j) => j.headline && Array.isArray(j.actions), name: "액션 플랜" },
};

for (const [path, cfg] of Object.entries(FILES)) {
  router.get(`/${path}`, async (req, res) => {
    try {
      const text = await readFile(process.env[cfg.env] || new URL(`../../data/${cfg.file}`, import.meta.url), "utf8");
      const json = JSON.parse(text);
      if (!cfg.valid(json)) throw new Error("형식이 올바르지 않습니다");
      res.json(json);
    } catch (err) {
      res.status(404).json({ error: err.code === "ENOENT" ? `${cfg.name}이 아직 없습니다` : `${cfg.name} 파일 오류: ${err.message}` });
    }
  });
}

export default router;
