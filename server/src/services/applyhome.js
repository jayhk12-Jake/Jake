import fetch from "node-fetch";
import { withCache } from "./cache.js";

// 청약홈 분양 정보: 한국부동산원 "청약홈 분양정보 조회 서비스" 공식 API (공공데이터포털 제공).
//  - 무료. 공공데이터포털에서 "청약홈 분양정보 조회 서비스"를 활용신청하면, 국내 거래량에 쓰는
//    DATA_GO_KR_API_KEY 그대로 쓸 수 있습니다(포털 키는 계정당 하나, 서비스마다 활용신청만 따로).
//  - 청약홈(applyhome.co.kr) 화면을 직접 읽지 않습니다. 청약홈은 자동 수집을 허용하지 않고,
//    같은 정보를 이 API로 공개합니다.
//  - 경쟁률은 별도 서비스("청약홈 청약 신청·당첨자 정보 조회 서비스")라 따로 활용신청해야 보입니다.
// APPLYHOME_API_BASE는 테스트용(가짜 서버)으로만 씁니다. 평소에는 비워 두세요.
const BASE = process.env.APPLYHOME_API_BASE || "https://api.odcloud.kr/api";
const INFO = `${BASE}/ApplyhomeInfoDetailSvc/v1`;
const CMPET = `${BASE}/ApplyhomeInfoCmpetRtSvc/v1`;

const TTL_MS = 30 * 60 * 1000; // 30분 캐시 (공고는 하루 몇 번 바뀌는 정도)
const DAYS_BACK = 120; // 최근 몇 일 안에 나온 모집공고를 보여줄지
const PER_PAGE = 1000;

// 청약홈의 공고 종류. detail: 공고 목록, model: 주택형별 정보(분양가·세대수)
export const KINDS = [
  { id: "apt", label: "APT 분양", detail: "getAPTLttotPblancDetail", model: "getAPTLttotPblancMdl" },
  { id: "remndr", label: "무순위·잔여세대", detail: "getRemndrLttotPblancDetail", model: "getRemndrLttotPblancMdl" },
  { id: "urbty", label: "오피스텔·도시형·민간임대", detail: "getUrbtyOfctlLttotPblancDetail", model: "getUrbtyOfctlLttotPblancMdl" },
  { id: "pblPvtRent", label: "공공지원 민간임대", detail: "getPblPvtRentLttotPblancDetail", model: "getPblPvtRentLttotPblancMdl" },
  { id: "opt", label: "임의공급", detail: "getOPTLttotPblancDetail", model: "getOPTLttotPblancMdl" },
];

export class ApplyhomeError extends Error {}


// 청약 전용 키(APPLYHOME_API_KEY)가 있으면 그것을, 없으면 공공데이터포털 공통 키를 씁니다.
function serviceKey() {
  const key = process.env.APPLYHOME_API_KEY || process.env.DATA_GO_KR_API_KEY;
  if (!key) {
    throw new ApplyhomeError(
      "청약 인증키가 없습니다. server/.env에 APPLYHOME_API_KEY(또는 DATA_GO_KR_API_KEY)를 넣고 '청약홈 분양정보 조회 서비스'를 활용신청하세요."
    );
  }
  // Encoding/Decoding 키 어느 쪽이든 되도록 한 번 풀어서 씁니다(주소에 넣을 때 다시 인코딩됨).
  return key.includes("%") ? decodeURIComponent(key) : key;
}

// odcloud 오류 응답: { code: -4, msg: "등록되지 않은 인증키 입니다." } 같은 형태
export function explainOdcloudError(status, body, serviceName = "청약홈 분양정보 조회 서비스") {
  const code = body?.code;
  const msg = body?.msg || body?.message || "";
  if (status === 401 || code === -4 || /인증키|serviceKey/i.test(msg)) {
    return `인증키가 등록되지 않았습니다. 공공데이터포털에서 '${serviceName}'를 활용신청했는지 확인하세요. data.go.kr에서 '청약홈'으로 검색하면 나옵니다(승인 후 반영까지 1~2시간 걸릴 수 있음).`;
  }
  if (status === 429 || /트래픽|한도|exceed/i.test(msg)) return "하루 요청 한도를 넘었습니다. 내일 다시 시도하세요.";
  return `청약홈 API 오류: ${msg || `HTTP ${status}`}`;
}

async function request(url, params, { timeout = 30000, serviceName } = {}) {
  const u = new URL(url);
  u.searchParams.set("serviceKey", serviceKey());
  u.searchParams.set("returnType", "JSON");
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
  let res;
  try {
    res = await fetch(u, { timeout });
  } catch (err) {
    // 오류 메시지에 키가 들어간 주소가 노출되지 않도록 원인만 남깁니다.
    throw new ApplyhomeError(`청약홈 API 접속 실패: ${err.code || err.type || "network_error"}`);
  }
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    throw new ApplyhomeError(explainOdcloudError(res.status, { msg: text.slice(0, 120) }, serviceName));
  }
  if (!res.ok || !Array.isArray(json?.data)) throw new ApplyhomeError(explainOdcloudError(res.status, json, serviceName));
  return json;
}

// ── 날짜 도우미 ───────────────────────────────────────────
export function kstToday(now = new Date()) {
  return new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// "2026-12-15", "20261215" → "2026-12-15". 비어 있으면 null
export function toDate(v) {
  const s = String(v ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}`;
  return null;
}

// "202905" → "2029-05"
function toMonth(v) {
  const s = String(v ?? "").replace(/\D/g, "");
  return s.length >= 6 ? `${s.slice(0, 4)}-${s.slice(4, 6)}` : null;
}

const first = (...vals) => vals.find((v) => v !== undefined && v !== null && String(v).trim() !== "") ?? null;
const minDate = (...ds) => ds.filter(Boolean).sort()[0] || null;
const maxDate = (...ds) => ds.filter(Boolean).sort().at(-1) || null;
const yes = (v) => String(v ?? "").toUpperCase() === "Y";
const num = (v) => {
  const n = Number(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) && String(v ?? "").trim() !== "" ? n : null;
};

// 주소 맨 앞 시·도를 짧게: "서울특별시 강남구 …" → "서울"
const SIDO = [
  ["서울", "서울"], ["부산", "부산"], ["대구", "대구"], ["인천", "인천"], ["광주", "광주"], ["대전", "대전"],
  ["울산", "울산"], ["세종", "세종"], ["경기", "경기"], ["강원", "강원"], ["충청북", "충북"], ["충북", "충북"],
  ["충청남", "충남"], ["충남", "충남"], ["전라북", "전북"], ["전북", "전북"], ["전라남", "전남"], ["전남", "전남"],
  ["경상북", "경북"], ["경북", "경북"], ["경상남", "경남"], ["경남", "경남"], ["제주", "제주"],
];
export function regionOf(areaName, address) {
  const src = String(first(areaName, address) || "").trim();
  const hit = SIDO.find(([k]) => src.startsWith(k));
  return hit ? hit[1] : src.split(/\s+/)[0] || "기타";
}

/**
 * 청약 일정으로 지금 상태를 정합니다.
 *   upcoming(접수 예정) → open(접수 중) → closed(접수 마감, 발표 전) → announced(당첨 발표 이후)
 */
export function statusOf({ receiptStart, receiptEnd, winnerDate }, today) {
  if (receiptStart && today < receiptStart) return "upcoming";
  if (receiptStart && receiptEnd && today <= receiptEnd) return "open";
  if (!receiptStart && receiptEnd && today <= receiptEnd) return "open";
  if (winnerDate && today >= winnerDate) return "announced";
  if (!receiptStart && !receiptEnd) return "unknown";
  return "closed";
}

export const STATUS_LABELS = {
  open: "접수 중",
  upcoming: "접수 예정",
  closed: "접수 마감",
  announced: "당첨 발표",
  unknown: "일정 미정",
};

/** API 원본 한 줄을 화면용으로 정리합니다(공고 종류마다 필드 이름이 조금씩 달라 여러 이름을 봅니다). */
export function normalizeNotice(raw, kind, today) {
  const specialStart = toDate(raw.SPSPLY_RCEPT_BGNDE);
  const specialEnd = toDate(raw.SPSPLY_RCEPT_ENDDE);
  const generalStart = toDate(first(raw.RCEPT_BGNDE, raw.SUBSCRPT_RCEPT_BGNDE, raw.GNRL_RCEPT_BGNDE));
  const generalEnd = toDate(first(raw.RCEPT_ENDDE, raw.SUBSCRPT_RCEPT_ENDDE, raw.GNRL_RCEPT_ENDDE));
  const schedule = {
    noticeDate: toDate(raw.RCRIT_PBLANC_DE),
    specialStart,
    specialEnd,
    rank1Local: toDate(raw.GNRL_RNK1_CRSPAREA_RCPTDE),
    rank1Etc: toDate(first(raw.GNRL_RNK1_ETC_AREA_RCPTDE, raw.GNRL_RNK1_ETC_GG_RCPTDE)),
    rank2Local: toDate(raw.GNRL_RNK2_CRSPAREA_RCPTDE),
    rank2Etc: toDate(first(raw.GNRL_RNK2_ETC_AREA_RCPTDE, raw.GNRL_RNK2_ETC_GG_RCPTDE)),
    generalStart,
    generalEnd,
    receiptStart: minDate(specialStart, generalStart),
    receiptEnd: maxDate(specialEnd, generalEnd),
    winnerDate: toDate(raw.PRZWNER_PRESNATN_DE),
    contractStart: toDate(raw.CNTRCT_CNCLS_BGNDE),
    contractEnd: toDate(raw.CNTRCT_CNCLS_ENDDE),
    moveIn: toMonth(raw.MVN_PREARNGE_YM),
  };
  const status = statusOf(schedule, today);
  const address = first(raw.HSSPLY_ADRES) || "";
  return {
    id: `${kind.id}-${raw.HOUSE_MANAGE_NO}-${raw.PBLANC_NO}`,
    kind: kind.id,
    kindLabel: kind.label,
    houseManageNo: String(raw.HOUSE_MANAGE_NO ?? ""),
    pblancNo: String(raw.PBLANC_NO ?? ""),
    name: first(raw.HOUSE_NM) || "(이름 없음)",
    type: first(raw.HOUSE_DTL_SECD_NM, raw.HOUSE_SECD_NM, raw.SEARCH_HOUSE_SECD_NM),
    rentType: first(raw.RENT_SECD_NM),
    region: regionOf(raw.SUBSCRPT_AREA_CODE_NM, address),
    address,
    households: num(raw.TOT_SUPLY_HSHLDCO),
    schedule,
    status,
    statusLabel: STATUS_LABELS[status],
    developer: first(raw.BSNS_MBY_NM),
    builder: first(raw.CNSTRCT_ENTRPS_NM),
    phone: first(raw.MDHS_TELNO),
    homepage: first(raw.HMPG_ADRES),
    noticeUrl: first(raw.PBLANC_URL),
    flags: {
      speculation: yes(raw.SPECLT_RDN_EARTH_AT), // 투기과열지구
      adjusted: yes(raw.MDAT_TRGET_AREA_SECD), // 조정대상지역
      priceCap: yes(raw.PARCPRC_ULS_AT), // 분양가상한제
      publicLand: yes(raw.PUBLIC_HOUSE_EARTH_AT), // 공공주택지구
      redevelopment: yes(raw.IMPRMN_BSNS_AT), // 정비사업
      largeSite: yes(raw.LRSCL_BLDLND_AT), // 대규모 택지개발지구
    },
  };
}

// 진행 중인 공고가 먼저, 같은 상태 안에서는 접수일이 가까운 순서
const STATUS_ORDER = { open: 0, upcoming: 1, closed: 2, announced: 3, unknown: 4 };
export function sortNotices(items) {
  return [...items].sort((a, b) => {
    const s = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    if (s) return s;
    const ka = a.status === "upcoming" ? a.schedule.receiptStart : a.schedule.noticeDate;
    const kb = b.status === "upcoming" ? b.schedule.receiptStart : b.schedule.noticeDate;
    // 예정은 빠른 날짜 먼저, 나머지는 최근 공고 먼저
    return a.status === "upcoming" ? String(ka).localeCompare(String(kb)) : String(kb).localeCompare(String(ka));
  });
}

async function fetchKind(kind, since) {
  const url = `${INFO}/${kind.detail}`;
  try {
    const json = await request(url, { page: 1, perPage: PER_PAGE, "cond[RCRIT_PBLANC_DE::GTE]": since });
    return json.data;
  } catch (err) {
    // 날짜 조건을 받지 않는 공고 종류가 있으면, 전체 개수를 보고 마지막 페이지(최신 공고)를 받습니다.
    if (/인증키|한도/.test(err.message)) throw err;
    const head = await request(url, { page: 1, perPage: 1 });
    const lastPage = Math.max(1, Math.ceil((head.totalCount || 0) / PER_PAGE));
    const pages = lastPage > 1 ? [lastPage - 1, lastPage] : [1];
    const all = (await Promise.all(pages.map((p) => request(url, { page: p, perPage: PER_PAGE })))).flatMap((j) => j.data);
    return all.filter((r) => (toDate(r.RCRIT_PBLANC_DE) || "") >= since);
  }
}

/** 최근 모집공고 전체(종류별). 한 종류가 실패해도 나머지는 보여줍니다. */
export async function fetchApplyhomeNotices() {
  const { value } = await withCache("applyhome:notices", TTL_MS, async () => {
    const today = kstToday();
    const since = kstToday(new Date(Date.now() - DAYS_BACK * 24 * 60 * 60 * 1000));
    const results = await Promise.allSettled(KINDS.map((k) => fetchKind(k, since)));
    const kinds = KINDS.map((k, i) => ({
      id: k.id,
      label: k.label,
      count: results[i].status === "fulfilled" ? results[i].value.length : 0,
      error: results[i].status === "rejected" ? results[i].reason?.message : null,
    }));
    if (kinds.every((k) => k.error)) throw new ApplyhomeError(kinds[0].error);
    const items = sortNotices(
      results.flatMap((r, i) => (r.status === "fulfilled" ? r.value.map((raw) => normalizeNotice(raw, KINDS[i], today)) : []))
    );
    return { fetchedAt: new Date().toISOString(), today, since, daysBack: DAYS_BACK, kinds, items };
  });
  return value;
}

/** 주택형(타입)별 공급 세대수·분양가 */
export function normalizeModel(raw) {
  return {
    modelNo: first(raw.MODEL_NO),
    type: first(raw.HOUSE_TY, raw.TP, raw.HOUSE_TY_NM) || "-",
    area: num(first(raw.SUPLY_AR, raw.EXCLUSE_AR)), // ㎡
    households: num(first(raw.SUPLY_HSHLDCO, raw.SUPLY_HSHLDCO_SUM)),
    special: num(raw.SPSPLY_HSHLDCO),
    general: num(first(raw.GNRL_SUPLY_HSHLDCO, raw.GNSPLY_HSHLDCO)),
    priceManwon: num(first(raw.LTTOT_TOP_AMOUNT, raw.SUPLY_AMOUNT)), // 최고 분양가(만원)
  };
}

/** 경쟁률(주택형·순위·지역별) */
export function normalizeCompetition(raw) {
  return {
    modelNo: first(raw.MODEL_NO),
    type: first(raw.HOUSE_TY) || "-",
    rank: first(raw.SUBSCRPT_RANK_CODE) ? `${raw.SUBSCRPT_RANK_CODE}순위` : null,
    area: first(raw.RESIDE_SENM, raw.RESIDE_SECD_NM),
    households: num(raw.SUPLY_HSHLDCO),
    applicants: num(raw.REQ_CNT),
    rate: first(raw.CMPET_RATE),
  };
}

/** 공고 하나의 상세: 주택형별 분양가, (가능하면) 경쟁률 */
export async function fetchApplyhomeDetail(kindId, houseManageNo, pblancNo) {
  const kind = KINDS.find((k) => k.id === kindId);
  if (!kind) throw new ApplyhomeError("알 수 없는 공고 종류입니다");
  const key = `applyhome:detail:${kindId}:${houseManageNo}:${pblancNo}`;
  const { value } = await withCache(key, TTL_MS, async () => {
    const cond = { "cond[HOUSE_MANAGE_NO::EQ]": houseManageNo, "cond[PBLANC_NO::EQ]": pblancNo };
    const [models, cmpet] = await Promise.allSettled([
      request(`${INFO}/${kind.model}`, { page: 1, perPage: 200, ...cond }),
      // 경쟁률은 APT 분양만 제공됩니다.
      kind.id === "apt"
        ? request(`${CMPET}/getAPTLttotPblancCmpet`, { page: 1, perPage: 500, ...cond }, { serviceName: "청약홈 청약 신청·당첨자 정보 조회 서비스" })
        : Promise.resolve(null),
    ]);
    if (models.status === "rejected") throw models.reason;
    return {
      models: models.value.data.map(normalizeModel),
      competition:
        cmpet.status === "fulfilled"
          ? cmpet.value
            ? { rows: cmpet.value.data.map(normalizeCompetition), error: null }
            : null
          : { rows: [], error: cmpet.reason?.message },
    };
  });
  return value;
}

/** 연결 점검용 */
export async function pingApplyhome() {
  const json = await request(`${INFO}/${KINDS[0].detail}`, { page: 1, perPage: 1, "cond[RCRIT_PBLANC_DE::GTE]": kstToday(new Date(Date.now() - 30 * 864e5)) }, { timeout: 15000 });
  const it = json.data[0];
  return it ? `최근 공고: ${it.HOUSE_NM} (${toDate(it.RCRIT_PBLANC_DE)})` : "응답 확인 (최근 30일 공고 없음)";
}
