import { Router } from "express";
import { fetchTokenizationNews } from "../services/news.js";

const router = Router();

// 자산 토큰화 뉴스 (Yahoo Finance 관련 회사 뉴스에서 골라냄)
router.get("/news/tokenization", async (req, res) => {
  try {
    res.json({ source: "Yahoo Finance (비공식) 종목 뉴스", ...(await fetchTokenizationNews()) });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

export default router;
