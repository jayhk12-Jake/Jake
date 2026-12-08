import fetch from "node-fetch";
import { withCache } from "./cache.js";

// 국내 주식 시세: 공공데이터포털(data.go.kr) "금융위원회_주식시세정보" 공식 API.
//  - 무료. https://www.data.go.kr/data/15094808/openapi.do 에서 활용신청 후 키 발급
//  - KOSPI·KOSDAQ 전 종목의 종가·등락률·거래량을 제공
//  - 전날 장 마감 기준 데이터(보통 다음 영업일 오후에 갱신). 실시간이 아닙니다.
// (예전에는 네이버 금융 거래량 페이지를 읽었지만, 네이버가 그 페이지를 새 사이트로 옮겨 더는 동작하지 않습니다.)
// 지금 활용신청은 V2 주소로 승인됩니다. 예전 주소(/service/…/getStockPriceInfo)로 부르면
// "등록되지 않은 서비스키" 또는 "서비스가 없거나 폐기됨" 오류가 납니다.
const URL_BASE =
  "https://apis.data.go.kr/1160100/GetStockSecuritiesInfoService_V2/getStockPriceInfo_V2";
const TTL_MS = 60 * 60 * 1000; // 1시간 캐시 (하루 한 번 갱신되는 데이터)
const MAX_DAYS_BACK = 10; // 주말·공휴일을 건너뛰며 최근 거래일을 찾는 최대 일수

export class DataGoKrError extends Error {}

function serviceKey() {
  const key = process.env.DATA_GO_KR_API_KEY;
  if (!key) {
    throw new DataGoKrError(
      "DATA_GO_KR_API_KEY가 설정되지 않았습니다. 공공데이터포털에서 '금융위원회_주식시세정보' 키를 받아 server/.env에 넣어주세요."
    );
  }
  // 포털에는 Encoding/Decoding 두 가지 키가 있습니다. 어느 쪽을 넣어도 되도록 한 번 풀어서 씁니다.
  return key.includes("%") ? decodeURIComponent(key) : key;
}

function ymd(date) {
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000); // 한국 시간 기준 날짜
  return kst.toISOString().slice(0, 10).replace(/-/g, "");
}

// 자주 보는 인증 오류를 이해하기 쉬운 안내로 바꿉니다.
const AUTH_HINTS = {
  SERVICE_KEY_IS_NOT_REGISTERED_ERROR:
    "등록되지 않은 서비스키입니다. 발급 직후라면 1~2시간 뒤 다시 시도하세요(길게는 하루). 계속 같으면 '금융위원회_주식시세정보'에 활용신청한 키인지 확인하세요.",
  SERVICE_ACCESS_DENIED_ERROR: "이 API에 대한 사용 권한이 없습니다. 공공데이터포털에서 '금융위원회_주식시세정보' 활용신청 상태를 확인하세요.",
  NO_OPENAPI_SERVICE_ERROR: "요청한 API 주소가 없거나 폐기되었습니다. 공공데이터포털에서 이 API의 최신 요청 주소(V2)를 확인하세요.",
  LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR: "하루 요청 한도를 넘었습니다. 내일 다시 시도하세요.",
};

/**
 * 공공데이터포털 응답을 해석합니다. 오류는 세 가지 형태로 올 수 있어 모두 처리합니다.
 *  - XML: <returnAuthMsg>...</returnAuthMsg>
 *  - JSON: { OpenAPI_ServiceResponse: { cmmMsgHeader: { errMsg, returnAuthMsg } } }
 *  - JSON: { response: { header: { resultCode != "00", resultMsg } } }
 */
export function parseDataGoKr(text, httpStatus) {
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    const code = text.match(/<errMsg>([^<]+)/)?.[1];
    const msg = text.match(/<returnAuthMsg>([^<]+)/)?.[1];
    throw new DataGoKrError(AUTH_HINTS[msg] || AUTH_HINTS[code] || `공공데이터포털 오류: ${msg || code || `HTTP ${httpStatus}`}`);
  }
  const auth = json?.OpenAPI_ServiceResponse?.cmmMsgHeader;
  if (auth) {
    throw new DataGoKrError(
      AUTH_HINTS[auth.errMsg] || AUTH_HINTS[auth.returnAuthMsg] || `공공데이터포털 오류: ${auth.returnAuthMsg || auth.errMsg}`
    );
  }
  const header = json?.response?.header;
  if (!header) throw new DataGoKrError(`공공데이터포털 응답 형식이 예상과 다릅니다 (HTTP ${httpStatus})`);
  if (header.resultCode !== "00") throw new DataGoKrError(`공공데이터포털 오류: ${header.resultMsg}`);
  const items = json?.response?.body?.items?.item;
  return Array.isArray(items) ? items : items ? [items] : [];
}

async function request(params, timeout = 40000) {
  const url = new URL(URL_BASE);
  url.searchParams.set("serviceKey", serviceKey());
  url.searchParams.set("resultType", "json");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  let res;
  try {
    res = await fetch(url, { timeout });
  } catch (err) {
    // 오류 메시지에 키가 들어간 주소가 노출되지 않도록 원인만 남깁니다.
    throw new DataGoKrError(`공공데이터포털 접속 실패: ${err.code || err.type || "network_error"}`);
  }
  return parseDataGoKr(await res.text(), res.status);
}

function fetchDay(basDt) {
  return request({ numOfRows: "5000", pageNo: "1", basDt });
}

export function rankByVolume(items, limit) {
  const num = (v) => {
    const n = Number(String(v ?? "").replace(/,/g, ""));
    return Number.isFinite(n) ? n : null;
  };
  return items
    .filter((it) => it.mrktCtg === "KOSPI" || it.mrktCtg === "KOSDAQ")
    .map((it) => ({
      code: it.srtnCd,
      name: it.itmsNm,
      market: it.mrktCtg,
      price: num(it.clpr),
      changePct: num(it.fltRt),
      volume: num(it.trqu),
      tradeValue: num(it.trPrc), // 거래대금(원)
    }))
    .sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0))
    .slice(0, limit)
    .map((row, i) => ({ rank: i + 1, ...row }));
}

/** 최근 거래일 기준 국내(KOSPI+KOSDAQ) 거래량 상위 종목 */
export async function fetchDomesticTopVolume(limit = 30) {
  const { value } = await withCache(`datagokr:top-volume:${limit}`, TTL_MS, async () => {
    const now = Date.now();
    for (let back = 0; back <= MAX_DAYS_BACK; back++) {
      const basDt = ymd(new Date(now - back * 24 * 60 * 60 * 1000));
      const items = await fetchDay(basDt);
      if (items.length > 0) {
        const d = `${basDt.slice(0, 4)}-${basDt.slice(4, 6)}-${basDt.slice(6)}`;
        return { asOf: d, rows: rankByVolume(items, limit) };
      }
    }
    throw new DataGoKrError(`최근 ${MAX_DAYS_BACK}일 동안의 시세 데이터를 찾지 못했습니다`);
  });
  return value;
}

/** 연결 점검용: 키가 유효하고 응답이 오는지만 가볍게 확인 */
export async function pingDataGoKr() {
  const items = await request({ numOfRows: "1", pageNo: "1", likeSrtnCd: "005930" }, 15000); // 삼성전자
  const it = items[0];
  return it ? `${it.itmsNm} 종가 ${Number(it.clpr).toLocaleString("ko-KR")}원 (${it.basDt})` : "응답 확인 (데이터 없음)";
}
