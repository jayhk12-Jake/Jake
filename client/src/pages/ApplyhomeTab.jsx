import { useMemo, useState } from "react";
import { api } from "../api.js";
import { useApiData } from "../useApiData.js";
import Section from "../components/Section.jsx";
import AsyncBoundary from "../components/AsyncBoundary.jsx";
import Term from "../components/Term.jsx";
import { formatKstLabel } from "../format.js";

// 상태 버튼. 접수 중·예정을 먼저 봅니다.
const STATUS_FILTERS = [
  { id: "active", label: "접수 중·예정", match: (s) => s === "open" || s === "upcoming" },
  { id: "open", label: "접수 중", match: (s) => s === "open" },
  { id: "upcoming", label: "접수 예정", match: (s) => s === "upcoming" },
  { id: "done", label: "마감·발표", match: (s) => s === "closed" || s === "announced" },
  { id: "all", label: "전체", match: () => true },
];
const STATUS_CLASS = { open: "tag-up", upcoming: "tag-tech", closed: "tag-other", announced: "tag-def", unknown: "tag-other" };

const FLAG_LABELS = [
  ["speculation", "투기과열지구", "speculationZone"],
  ["adjusted", "조정대상지역", "adjustedZone"],
  ["priceCap", "분양가상한제", "priceCap"],
  ["publicLand", "공공주택지구", null],
  ["redevelopment", "정비사업", null],
  ["largeSite", "대규모 택지", null],
];

// "2026-12-15" → "12.15(화)"
const DOW = ["일", "월", "화", "수", "목", "금", "토"];
function md(d) {
  if (!d) return "";
  const [y, m, day] = d.split("-").map(Number);
  return `${m}.${day}(${DOW[new Date(Date.UTC(y, m - 1, day)).getUTCDay()]})`;
}
function range(a, b) {
  if (!a && !b) return "-";
  if (!b || a === b) return md(a || b);
  return `${md(a)} ~ ${md(b)}`;
}
function dday(target, today) {
  if (!target || !today) return null;
  const diff = Math.round((Date.parse(target) - Date.parse(today)) / 86400000);
  return diff === 0 ? "D-day" : diff > 0 ? `D-${diff}` : null;
}
// 만원 → "8억 5,000만원"
function manwon(v) {
  if (v == null) return "-";
  const eok = Math.floor(v / 10000);
  const rest = v % 10000;
  if (!eok) return `${rest.toLocaleString("ko-KR")}만원`;
  return rest ? `${eok}억 ${rest.toLocaleString("ko-KR")}만원` : `${eok}억원`;
}

export default function ApplyhomeTab() {
  const state = useApiData(api.applyhome, []);
  return (
    <Section
      title={
        <>
          <Term k="subscription">청약</Term> 일정 (청약홈)
        </>
      }
      desc="청약홈에 올라온 최근 모집공고입니다. APT 분양, 무순위·잔여세대, 오피스텔·도시형·민간임대, 공공지원 민간임대, 임의공급을 모두 모았습니다. 공고를 누르면 주택형별 분양가와 (APT는) 경쟁률이 나옵니다."
      actions={
        <button type="button" className="btn btn-ghost" onClick={state.reload} disabled={state.status === "loading"}>
          {state.status === "loading" ? "갱신 중…" : "새로고침"}
        </button>
      }
    >
      <AsyncBoundary state={state} loadingText="청약홈 모집공고를 불러오는 중…">
        {(data) => <NoticeList data={data} />}
      </AsyncBoundary>
    </Section>
  );
}

function NoticeList({ data }) {
  const [status, setStatus] = useState("active");
  const [kind, setKind] = useState("all");
  const [region, setRegion] = useState("all");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState(null);

  const regions = useMemo(() => {
    const counts = new Map();
    for (const it of data.items) counts.set(it.region, (counts.get(it.region) || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [data.items]);

  const statusFilter = STATUS_FILTERS.find((f) => f.id === status);
  const base = data.items.filter(
    (it) =>
      (kind === "all" || it.kind === kind) &&
      (region === "all" || it.region === region) &&
      (!query.trim() || `${it.name} ${it.address} ${it.builder || ""}`.includes(query.trim()))
  );
  const items = base.filter((it) => statusFilter.match(it.status));
  const countOf = (f) => base.filter((it) => f.match(it.status)).length;

  const open = data.items.filter((it) => it.status === "open").length;
  const upcoming = data.items.filter((it) => it.status === "upcoming").length;
  const thisWeekWinners = data.items.filter((it) => {
    const d = dday(it.schedule.winnerDate, data.today);
    return d && (d === "D-day" || Number(d.slice(2)) <= 7);
  }).length;

  return (
    <>
      <div className="grid tiles-grid" style={{ marginBottom: 16 }}>
        <div className="card stat-tile">
          <div className="label">접수 중</div>
          <div className="value">{open}건</div>
        </div>
        <div className="card stat-tile">
          <div className="label">접수 예정</div>
          <div className="value">{upcoming}건</div>
        </div>
        <div className="card stat-tile">
          <div className="label">7일 안 당첨 발표</div>
          <div className="value">{thisWeekWinners}건</div>
        </div>
        <div className="card stat-tile">
          <div className="label">최근 {data.daysBack}일 공고</div>
          <div className="value">{data.items.length}건</div>
        </div>
      </div>

      {data.kinds.some((k) => k.error) && (
        <div className="warn-box small">
          일부 공고 종류를 받지 못했습니다:{" "}
          {data.kinds
            .filter((k) => k.error)
            .map((k) => `${k.label} (${k.error})`)
            .join(" · ")}
        </div>
      )}

      <div className="card table-card">
        <div className="toolbar">
          <div className="seg" role="group" aria-label="청약 상태">
            {STATUS_FILTERS.map((f) => (
              <button key={f.id} type="button" className={status === f.id ? "active" : ""} aria-pressed={status === f.id} onClick={() => setStatus(f.id)}>
                {f.label} <span className="count">{countOf(f)}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="add-form">
          <label className="sr-only" htmlFor="ah-kind">
            공고 종류
          </label>
          <select id="ah-kind" className="select" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="all">모든 종류</option>
            {data.kinds.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label} ({k.count})
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="ah-region">
            지역
          </label>
          <select id="ah-region" className="select" value={region} onChange={(e) => setRegion(e.target.value)}>
            <option value="all">전국</option>
            {regions.map(([r, n]) => (
              <option key={r} value={r}>
                {r} ({n})
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="ah-q">
            단지명·주소 검색
          </label>
          <input id="ah-q" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="단지명·주소·건설사 검색" autoComplete="off" />
        </div>

        <ul className="news-list">
          {items.map((it) => (
            <Notice key={it.id} it={it} today={data.today} open={openId === it.id} onToggle={() => setOpenId(openId === it.id ? null : it.id)} />
          ))}
          {items.length === 0 && <li className="muted news-item">조건에 맞는 공고가 없습니다.</li>}
        </ul>
        <div className="data-source-note">
          출처: {data.source} · {formatKstLabel(data.fetchedAt)} 기준 · 모집공고일 {data.since} 이후 · 신청은 반드시 청약홈(applyhome.co.kr)
          원문 공고를 확인하세요.
        </div>
      </div>
    </>
  );
}

function Notice({ it, today, open, onToggle }) {
  const s = it.schedule;
  const dd = it.status === "upcoming" ? dday(s.receiptStart, today) : it.status === "open" ? dday(s.receiptEnd, today) : null;
  const flags = FLAG_LABELS.filter(([k]) => it.flags[k]);
  return (
    <li className="news-item">
      <div className="news-meta small muted">
        <span className={`tag ${STATUS_CLASS[it.status]}`}>{it.statusLabel}</span>
        {dd && <strong>{it.status === "open" ? `마감 ${dd}` : dd}</strong>}
        <span className="tag tag-other">{it.kindLabel}</span>
        <span>
          {it.region}
          {it.type ? ` · ${it.type}` : ""}
          {it.households ? ` · ${it.households.toLocaleString("ko-KR")}세대` : ""}
        </span>
      </div>
      <button type="button" className="news-title linklike" onClick={onToggle} aria-expanded={open}>
        {it.name} <span className="muted small">{open ? "▲" : "▼"}</span>
      </button>
      <div className="small muted">{it.address}</div>
      <div className="small" style={{ marginTop: 4 }}>
        <Term k="subscriptionReceipt">청약 접수</Term> {range(s.receiptStart, s.receiptEnd)} · <Term k="winnerAnnounce">당첨 발표</Term>{" "}
        {md(s.winnerDate) || "-"}
        {s.moveIn && ` · 입주 ${s.moveIn.replace("-", ".")}`}
      </div>
      {flags.length > 0 && (
        <div className="news-meta small" style={{ marginTop: 4 }}>
          {flags.map(([k, label, term]) => (
            <span key={k} className="tag tag-down">
              {term ? <Term k={term}>{label}</Term> : label}
            </span>
          ))}
        </div>
      )}
      {open && <NoticeDetail it={it} />}
    </li>
  );
}

function NoticeDetail({ it }) {
  const state = useApiData(() => api.applyhomeDetail(it.kind, it.houseManageNo, it.pblancNo), [it.id]);
  const s = it.schedule;
  const rows = [
    ["모집공고일", md(s.noticeDate)],
    ["특별공급", range(s.specialStart, s.specialEnd)],
    ["1순위 해당지역", md(s.rank1Local)],
    ["1순위 기타지역", md(s.rank1Etc)],
    ["2순위 해당지역", md(s.rank2Local)],
    ["2순위 기타지역", md(s.rank2Etc)],
    ["청약 접수", it.kind === "apt" ? null : range(s.generalStart, s.generalEnd)],
    ["당첨자 발표", md(s.winnerDate)],
    ["계약", range(s.contractStart, s.contractEnd)],
    ["입주 예정", s.moveIn ? s.moveIn.replace("-", "년 ") + "월" : ""],
  ].filter(([, v]) => v && v !== "-");

  return (
    <div className="card" style={{ marginTop: 10 }}>
      <div className="grid grid-2">
        <div>
          <div className="card-title">일정</div>
          <table className="small">
            <tbody>
              {rows.map(([k, v]) => (
                <tr key={k}>
                  <td className="muted">{k}</td>
                  <td>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <div className="card-title">단지 정보</div>
          <table className="small">
            <tbody>
              {it.rentType && (
                <tr>
                  <td className="muted">분양·임대</td>
                  <td>{it.rentType}</td>
                </tr>
              )}
              {it.developer && (
                <tr>
                  <td className="muted">시행사</td>
                  <td>{it.developer}</td>
                </tr>
              )}
              {it.builder && (
                <tr>
                  <td className="muted">시공사</td>
                  <td>{it.builder}</td>
                </tr>
              )}
              {it.phone && (
                <tr>
                  <td className="muted">문의</td>
                  <td>
                    <a href={`tel:${it.phone}`}>{it.phone}</a>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <div className="small" style={{ marginTop: 8, display: "flex", gap: 12, flexWrap: "wrap" }}>
            {it.noticeUrl && (
              <a href={it.noticeUrl} target="_blank" rel="noopener noreferrer">
                청약홈 공고 보기 ↗
              </a>
            )}
            {it.homepage && (
              <a href={/^https?:/.test(it.homepage) ? it.homepage : `http://${it.homepage}`} target="_blank" rel="noopener noreferrer">
                분양 홈페이지 ↗
              </a>
            )}
          </div>
        </div>
      </div>

      <AsyncBoundary state={state} loadingText="주택형별 분양가를 불러오는 중…">
        {(d) => (
          <>
            <div className="card-title" style={{ marginTop: 14 }}>
              주택형별 공급·<Term k="salePrice">분양가</Term>
            </div>
            <div className="table-scroll">
              <table className="small">
                <thead>
                  <tr>
                    <th>주택형</th>
                    <th className="num-right">면적(㎡)</th>
                    <th className="num-right">공급 세대</th>
                    <th className="num-right">
                      <Term k="specialSupply">특별공급</Term>
                    </th>
                    <th className="num-right">최고 분양가</th>
                  </tr>
                </thead>
                <tbody>
                  {d.models.map((m, i) => (
                    <tr key={`${m.modelNo}-${m.type}-${i}`}>
                      <td>{m.type}</td>
                      <td className="num-right">{m.area ?? "-"}</td>
                      <td className="num-right">{m.households ?? "-"}</td>
                      <td className="num-right">{m.special ?? "-"}</td>
                      <td className="num-right strong">{manwon(m.priceManwon)}</td>
                    </tr>
                  ))}
                  {d.models.length === 0 && (
                    <tr>
                      <td colSpan={5} className="muted">
                        주택형 정보가 없습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {d.competition && <Competition c={d.competition} />}
          </>
        )}
      </AsyncBoundary>
    </div>
  );
}

function Competition({ c }) {
  return (
    <>
      <div className="card-title" style={{ marginTop: 14 }}>
        <Term k="competitionRate">경쟁률</Term>
      </div>
      {c.error ? (
        <div className="small muted">{c.error}</div>
      ) : c.rows.length === 0 ? (
        <div className="small muted">아직 경쟁률이 나오지 않았습니다(보통 1순위 접수 다음 날 공개).</div>
      ) : (
        <div className="table-scroll">
          <table className="small">
            <thead>
              <tr>
                <th>주택형</th>
                <th>순위</th>
                <th>지역</th>
                <th className="num-right">공급</th>
                <th className="num-right">접수</th>
                <th className="num-right">경쟁률</th>
              </tr>
            </thead>
            <tbody>
              {c.rows.map((r, i) => (
                <tr key={i}>
                  <td>{r.type}</td>
                  <td>{r.rank || "-"}</td>
                  <td>{r.area || "-"}</td>
                  <td className="num-right">{r.households ?? "-"}</td>
                  <td className="num-right">{r.applicants?.toLocaleString("ko-KR") ?? "-"}</td>
                  <td className="num-right strong">{r.rate || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
