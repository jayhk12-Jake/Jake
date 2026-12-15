import { Router } from "express";
import { pingFred } from "../services/fred.js";
import { pingSec } from "../services/sec.js";
import { pingYahooChart, pingYahooScreener } from "../services/yahoo.js";
import { pingDataGoKr } from "../services/krx.js";
import { pingApplyhome } from "../services/applyhome.js";
import { withCache } from "../services/cache.js";

const router = Router();

// 대시보드가 사용하는 외부 데이터 출처. "연결 상태" 탭에서 이 순서대로 보여줍니다.
// official: 공식 API 여부. 비공식(false)은 사이트가 구조를 바꾸면 갑자기 끊길 수 있습니다.
const SOURCES = [
  {
    id: "fred",
    name: "FRED (미국 연준 경제 데이터)",
    usedFor: "경제지표 탭, 유동성 탭",
    official: true,
    envVar: "FRED_API_KEY",
    howToGet: "https://fred.stlouisfed.org/docs/api/api_key.html 에서 무료 발급",
    ping: pingFred,
  },
  {
    id: "sec",
    name: "SEC EDGAR (미국 증권거래위원회 공시)",
    usedFor: "종목별 공시, 미국 종목 업종 분류",
    official: true,
    envVar: "SEC_USER_AGENT",
    howToGet: "발급 절차 없음. 'MyDashboard 본인이메일' 형식으로 입력",
    ping: pingSec,
  },
  {
    id: "yahooChart",
    name: "Yahoo Finance 시세",
    usedFor: "관심 종목 시세·차트",
    official: false,
    envVar: null,
    ping: pingYahooChart,
  },
  {
    id: "yahooScreener",
    name: "Yahoo Finance 거래량 순위",
    usedFor: "미국 거래량 상위 100",
    official: false,
    envVar: null,
    ping: pingYahooScreener,
  },
  {
    id: "dataGoKr",
    name: "공공데이터포털 (금융위원회 주식시세)",
    usedFor: "국내 거래량 상위 30",
    official: true,
    envVar: "DATA_GO_KR_API_KEY",
    howToGet: "https://www.data.go.kr/data/15094808/openapi.do 에서 활용신청(무료)",
    ping: pingDataGoKr,
  },
  {
    id: "applyhome",
    name: "청약홈 분양정보 (한국부동산원, 공공데이터포털)",
    usedFor: "청약 탭",
    official: true,
    envVar: "APPLYHOME_API_KEY",
    envFallback: "DATA_GO_KR_API_KEY",
    howToGet: "공공데이터포털에서 '청약홈 분양정보 조회 서비스' 활용신청(무료). 받은 키를 APPLYHOME_API_KEY에 넣으세요(없으면 DATA_GO_KR_API_KEY를 씁니다)",
    ping: pingApplyhome,
  },
];

async function check(source) {
  const base = {
    id: source.id,
    name: source.name,
    usedFor: source.usedFor,
    official: source.official,
    envVar: source.envVar,
    howToGet: source.howToGet || null,
  };
  if (source.envVar && !process.env[source.envVar] && !(source.envFallback && process.env[source.envFallback])) {
    return { ...base, status: "not_configured", detail: `${source.envVar} 설정이 필요합니다`, ms: null };
  }
  const started = Date.now();
  try {
    const detail = await source.ping();
    return { ...base, status: "ok", detail, ms: Date.now() - started };
  } catch (err) {
    return { ...base, status: "error", detail: err.message, ms: Date.now() - started };
  }
}

export async function runChecks() {
  return {
    checkedAt: new Date().toISOString(),
    sources: await Promise.all(SOURCES.map(check)),
  };
}

// 30초 캐시. ?fresh=1 이면 캐시를 건너뛰고 바로 다시 점검합니다("다시 점검" 버튼).
router.get("/status", async (req, res) => {
  if (req.query.fresh) return res.json(await runChecks());
  const { value } = await withCache("status", 30 * 1000, runChecks);
  res.json(value);
});

export default router;
