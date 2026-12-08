import fetch from "node-fetch";
import { withCache, cacheGet } from "./cache.js";

// SEC EDGAR 공식 무료 API (https://www.sec.gov/search-filings/edgar-application-programming-interfaces)
// SEC는 모든 요청에 "프로그램 이름 + 연락처 이메일" 형태의 User-Agent를 요구하고,
// 초당 10건을 넘으면 접속을 차단합니다. 여기서는 종목을 선택할 때만 호출하고 결과를 캐시합니다.
const TICKERS_URL = "https://www.sec.gov/files/company_tickers.json";
const SUBMISSIONS_URL = "https://data.sec.gov/submissions/CIK";
const TICKERS_TTL_MS = 24 * 60 * 60 * 1000; // 티커→CIK 표: 하루 캐시
const FILINGS_TTL_MS = 30 * 60 * 1000; // 공시 목록: 30분 캐시

// 투자자가 주로 보는 공시만 추립니다.
export const FORM_LABELS = {
  "10-K": "연간 보고서",
  "10-K/A": "연간 보고서(정정)",
  "10-Q": "분기 보고서",
  "10-Q/A": "분기 보고서(정정)",
  "8-K": "주요 사항 보고",
  "20-F": "연간 보고서(해외기업)",
  "6-K": "수시 보고(해외기업)",
  "DEF 14A": "주주총회 안건",
  "S-1": "상장 신고서",
  "SC 13D": "5% 이상 지분 취득",
  "SC 13G": "5% 이상 지분 보유",
};

export class SecError extends Error {}

function secHeaders() {
  const ua = process.env.SEC_USER_AGENT;
  if (!ua) {
    throw new SecError(
      "SEC_USER_AGENT가 설정되지 않았습니다. server/.env에 'SEC_USER_AGENT=MyDashboard 본인이메일' 형식으로 넣어주세요."
    );
  }
  return { "User-Agent": ua, Accept: "application/json" };
}

// SEC 접속 제한(초당 10건)을 넘지 않도록 모든 요청 시작 간격을 125ms 이상으로 벌립니다(초당 최대 8건).
let nextSlot = 0;
async function throttle() {
  const now = Date.now();
  const wait = Math.max(0, nextSlot - now);
  nextSlot = Math.max(now, nextSlot) + 125;
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}

async function getJson(url) {
  const headers = secHeaders();
  await throttle();
  let res;
  try {
    res = await fetch(url, { timeout: 15000, headers });
  } catch (err) {
    throw new SecError(`SEC 접속 실패: ${err.code || err.type || "network_error"}`);
  }
  if (res.status === 403) {
    throw new SecError("SEC가 요청을 거부했습니다(403). SEC_USER_AGENT에 이메일이 들어 있는지 확인하세요.");
  }
  if (!res.ok) throw new SecError(`SEC 요청 실패: HTTP ${res.status}`);
  return res.json();
}

async function loadTickerMap() {
  const { value } = await withCache("sec:tickers", TICKERS_TTL_MS, async () => {
    const json = await getJson(TICKERS_URL);
    const map = {};
    for (const row of Object.values(json)) {
      map[String(row.ticker).toUpperCase()] = { cik: row.cik_str, name: row.title };
    }
    return map;
  });
  return value;
}

export async function lookupCik(symbol) {
  const map = await loadTickerMap();
  // SEC 표기는 BRK-B, Yahoo 표기는 BRK-B / BF.B 등이 섞여 있어 둘 다 시도합니다.
  return map[symbol] || map[symbol.replace(".", "-")] || null;
}

export function filingUrl(cik, accessionNumber, primaryDocument) {
  const folder = accessionNumber.replace(/-/g, "");
  return `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${folder}/${primaryDocument}`;
}

export function parseRecentFilings(cik, submissions, limit = 15) {
  const recent = submissions?.filings?.recent;
  if (!recent?.form) return [];
  const rows = [];
  for (let i = 0; i < recent.form.length && rows.length < limit; i++) {
    const form = recent.form[i];
    if (!FORM_LABELS[form]) continue;
    rows.push({
      form,
      formLabel: FORM_LABELS[form],
      filingDate: recent.filingDate[i],
      reportDate: recent.reportDate?.[i] || null,
      description: recent.primaryDocDescription?.[i] || null,
      url: filingUrl(cik, recent.accessionNumber[i], recent.primaryDocument[i]),
    });
  }
  return rows;
}

/**
 * 종목의 최근 주요 공시 목록.
 * ETF·지수·한국 종목은 SEC 기업 공시 대상이 아니어서 found:false로 돌려줍니다.
 */
export async function fetchRecentFilings(symbol, limit = 15) {
  const entry = await lookupCik(symbol);
  if (!entry) return { found: false, symbol, filings: [] };

  const cik10 = String(entry.cik).padStart(10, "0");
  const { value } = await withCache(`sec:filings:${cik10}`, FILINGS_TTL_MS, () =>
    getJson(`${SUBMISSIONS_URL}${cik10}.json`)
  );
  return {
    found: true,
    symbol,
    cik: cik10,
    name: value.name || entry.name,
    edgarUrl: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik10}`,
    filings: parseRecentFilings(entry.cik, value, limit),
  };
}

// ---------------------------------------------------------------------------
// 업종 분류: SEC에 등록된 표준산업분류코드(SIC)로 기술주 / 경기방어주 / 기타를 나눕니다.
// SIC는 미국 정부가 쓰는 4자리 업종 번호입니다(예: 3674 반도체, 7372 소프트웨어, 2834 의약품).
// ---------------------------------------------------------------------------
const SIC_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 업종은 거의 바뀌지 않으므로 일주일 캐시

const inRange = (sic, a, b) => sic >= a && sic <= b;

// 기술주: 컴퓨터·반도체·통신장비·소프트웨어·인터넷 서비스
export function isTechSic(sic) {
  return (
    inRange(sic, 3570, 3579) || // 컴퓨터·주변기기 (애플 3571 등)
    inRange(sic, 3661, 3679) || // 통신장비·반도체(3674)·전자부품
    sic === 3827 || // 광학·반도체 검사장비
    inRange(sic, 7370, 7379) // 소프트웨어·인터넷·데이터 처리 (MS 7372, 구글 7370 등)
  );
}

// 경기방어주: 경기가 나빠도 수요가 꾸준한 업종
//  필수소비재(음식료·담배·생활용품·식료품 유통), 헬스케어(제약·의료기기·의료서비스·건강보험),
//  유틸리티(전기·가스·수도), 통신서비스
export function isDefensiveSic(sic) {
  return (
    inRange(sic, 2000, 2199) || // 음식료·음료·담배
    inRange(sic, 2670, 2679) || // 생활용 종이제품 (휴지·기저귀 등)
    inRange(sic, 2830, 2836) || // 의약품·바이오 의약품
    inRange(sic, 2840, 2844) || // 세제·화장품·생활용품
    inRange(sic, 3841, 3851) || // 의료기기
    inRange(sic, 4812, 4813) || // 통신서비스
    inRange(sic, 4900, 4991) || // 전기·가스·수도 (유틸리티)
    sic === 5141 || // 식료품 도매
    inRange(sic, 5311, 5399) || // 대형마트·할인점 (월마트·코스트코 등)
    inRange(sic, 5400, 5499) || // 식료품점
    sic === 5912 || // 약국
    sic === 6324 || // 건강보험
    inRange(sic, 8000, 8099) // 병원·의료서비스
  );
}

export function classifySic(sic) {
  if (sic == null) return "unknown";
  if (isTechSic(sic)) return "tech";
  if (isDefensiveSic(sic)) return "defensive";
  return "other";
}

/** 종목의 SIC 업종 코드와 이름. SEC에 없는 종목(ETF 등)은 null. */
export async function fetchSicInfo(symbol) {
  const entry = await lookupCik(symbol);
  if (!entry) return null;
  const cik10 = String(entry.cik).padStart(10, "0");
  const { value } = await withCache(`sec:sic:${cik10}`, SIC_TTL_MS, async () => {
    // 같은 회사의 공시 목록이 이미 캐시돼 있으면 재사용합니다.
    const cached = cacheGet(`sec:filings:${cik10}`);
    const json = cached || (await getJson(`${SUBMISSIONS_URL}${cik10}.json`));
    const sic = Number(json.sic);
    return {
      sic: Number.isFinite(sic) && sic > 0 ? sic : null,
      sicDescription: json.sicDescription || null,
    };
  });
  return value;
}

/** 연결 점검용: 애플(CIK 320193)의 회사 정보를 요청합니다. */
export async function pingSec() {
  const json = await getJson(`${SUBMISSIONS_URL}0000320193.json`);
  return `${json.name} 공시 ${json.filings?.recent?.form?.length ?? 0}건 응답 확인`;
}
