import { Router } from "express";
import { fetchDomesticTopVolume } from "../services/krx.js";
import { fetchGlobalTopVolume } from "../services/yahoo.js";
import { fetchSicInfo, classifySic } from "../services/sec.js";

const router = Router();

export const DOMESTIC_LIMIT = 30;
export const GLOBAL_LIMIT = 100;

export const CATEGORY_LABELS = {
  tech: "기술주",
  defensive: "경기방어주",
  other: "기타 업종",
  unknown: "분류 불가 (ETF·해외 등)",
};

/** 미국 거래량 상위 종목에 SEC 업종 분류를 붙입니다. SEC 연결이 안 되면 분류 없이 돌려줍니다. */
async function withSectors(rows) {
  let warning = null;
  const infos = await Promise.all(
    rows.map((row) =>
      fetchSicInfo(row.symbol).catch((err) => {
        warning = warning || `업종 분류를 하지 못했습니다: ${err.message}`;
        return null;
      })
    )
  );
  const out = rows.map((row, i) => {
    const info = infos[i];
    const category = classifySic(info?.sic ?? null);
    return {
      ...row,
      sic: info?.sic ?? null,
      industry: info?.sicDescription ?? null,
      category,
      categoryLabel: CATEGORY_LABELS[category],
    };
  });
  const counts = Object.fromEntries(Object.keys(CATEGORY_LABELS).map((k) => [k, 0]));
  out.forEach((r) => counts[r.category]++);
  return { rows: out, counts, warning };
}

// 국내 거래량 상위 30 (공공데이터포털)
router.get("/stocks/top-volume/kr", async (req, res) => {
  try {
    const value = await fetchDomesticTopVolume(DOMESTIC_LIMIT);
    res.json({ ok: true, source: "공공데이터포털 (금융위원회 주식시세정보)", ...value });
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message });
  }
});

// 미국 거래량 상위 100 (Yahoo) + SEC 업종 분류
router.get("/stocks/top-volume/us", async (req, res) => {
  try {
    const value = await fetchGlobalTopVolume(GLOBAL_LIMIT).then(withSectors);
    res.json({ ok: true, categories: CATEGORY_LABELS, source: "Yahoo Finance (비공식) + SEC 업종코드", ...value });
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message });
  }
});

export default router;
