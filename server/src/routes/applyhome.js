import { Router } from "express";
import { fetchApplyhomeNotices, fetchApplyhomeDetail } from "../services/applyhome.js";

const router = Router();

// 청약홈 최근 모집공고 (APT·무순위·오피스텔 등 전체)
router.get("/applyhome", async (req, res) => {
  try {
    res.json({ source: "한국부동산원 청약홈 분양정보 조회 서비스 (공공데이터포털)", ...(await fetchApplyhomeNotices()) });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

// 공고 하나의 주택형별 분양가·경쟁률
router.get("/applyhome/:kind/:houseManageNo/:pblancNo", async (req, res) => {
  const { kind, houseManageNo, pblancNo } = req.params;
  if (!/^[A-Za-z]{1,20}$/.test(kind) || !/^\d{1,20}$/.test(houseManageNo) || !/^\d{1,20}$/.test(pblancNo)) {
    return res.status(400).json({ error: "공고 번호 형식이 올바르지 않습니다" });
  }
  try {
    res.json(await fetchApplyhomeDetail(kind, houseManageNo, pblancNo));
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

export default router;
