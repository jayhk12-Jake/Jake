import fetch from "node-fetch";
import { withCache } from "./cache.js";

const FRED_BASE = "https://api.stlouisfed.org/fred/series/observations";
const TTL_MS = 6 * 60 * 60 * 1000; // 6시간 캐시 (FRED 데이터는 일/주/월 단위 갱신)

export class FredError extends Error {}

const RETRIES = 3;
const RETRY_DELAY_MS = 800;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * FRED 시리즈의 관측치를 가져옵니다.
 * @param {string} seriesId
 * @param {{limit?: number}} opts
 * @returns {Promise<{date: string, value: number}[]>}
 */
export async function fetchSeries(seriesId, { limit = 260 } = {}) {
  const apiKey = process.env.FRED_API_KEY;
  if (!apiKey) {
    throw new FredError("FRED_API_KEY가 설정되지 않았습니다. server/.env를 확인하세요.");
  }

  const { value } = await withCache(`fred:${seriesId}:${limit}`, TTL_MS, async () => {
    const url = new URL(FRED_BASE);
    url.searchParams.set("series_id", seriesId);
    url.searchParams.set("api_key", apiKey);
    url.searchParams.set("file_type", "json");
    url.searchParams.set("sort_order", "desc");
    url.searchParams.set("limit", String(limit));

    // FRED는 가끔 잠깐 500/502/503 오류를 냅니다. 그런 일시 오류는 잠시 쉬었다가 최대 3번까지 다시 시도합니다.
    let res;
    for (let attempt = 1; ; attempt++) {
      try {
        res = await fetch(url, { timeout: 15000 });
      } catch (err) {
        if (attempt < RETRIES) {
          await sleep(RETRY_DELAY_MS * attempt);
          continue;
        }
        // node-fetch 오류 메시지에는 요청 주소(=API 키 포함)가 들어 있어 화면에 노출되지 않게 바꿉니다.
        throw new FredError(`FRED 접속 실패 (${seriesId}): ${err.code || err.type || "network_error"}`);
      }
      if (res.status >= 500 && attempt < RETRIES) {
        await sleep(RETRY_DELAY_MS * attempt);
        continue;
      }
      break;
    }
    if (!res.ok) {
      throw new FredError(`FRED API 오류 (${seriesId}): HTTP ${res.status}`);
    }
    const json = await res.json();
    if (!json.observations) {
      throw new FredError(`FRED API 응답에 observations가 없습니다 (${seriesId})`);
    }
    return json.observations
      .filter((o) => o.value !== ".")
      .map((o) => ({ date: o.date, value: Number(o.value) }))
      .reverse(); // 오래된 -> 최신 순으로 정렬
  });

  return value;
}

export function latestOf(observations) {
  if (!observations || observations.length === 0) return null;
  return observations[observations.length - 1];
}

export function previousOf(observations) {
  if (!observations || observations.length < 2) return null;
  return observations[observations.length - 2];
}

/** 연결 점검용: 캐시를 거치지 않고 10년물 금리 1건만 요청합니다. */
export async function pingFred() {
  const apiKey = process.env.FRED_API_KEY;
  if (!apiKey) throw new FredError("FRED_API_KEY가 설정되지 않았습니다");
  const url = new URL(FRED_BASE);
  url.searchParams.set("series_id", "DGS10");
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("file_type", "json");
  url.searchParams.set("sort_order", "desc");
  url.searchParams.set("limit", "1");
  let res;
  try {
    res = await fetch(url, { timeout: 15000 });
  } catch (err) {
    throw new FredError(`접속 실패: ${err.code || err.type || "network_error"}`);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    // FRED는 키가 틀리면 400과 함께 error_message를 돌려줍니다.
    throw new FredError(json.error_message || `HTTP ${res.status}`);
  }
  const o = json.observations?.[0];
  return o ? `미 국채 10년 ${o.value}% (${o.date})` : "응답 확인";
}
