// 서버는 대부분의 화폐 시계열을 "백만 USD(USD millions)" 단위로 내려줍니다.
export function formatUsdFromMillions(millions) {
  if (millions == null || Number.isNaN(millions)) return "—";
  const trillions = millions / 1_000_000;
  if (Math.abs(trillions) >= 1) {
    return `$${trillions.toFixed(2)}T`;
  }
  const billions = millions / 1000;
  return `$${billions.toFixed(1)}B`;
}

export function formatIndex(value, digits = 2) {
  if (value == null || Number.isNaN(value)) return "—";
  return value.toFixed(digits);
}

export function formatPct(value, digits = 2) {
  if (value == null || Number.isNaN(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(digits)}%`;
}

export function formatNumber(value) {
  if (value == null || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("ko-KR").format(Math.round(value));
}

export function formatDate(dateStr) {
  if (!dateStr) return "—";
  return dateStr;
}

// 통화에 맞춰 가격을 보여줍니다. 미국 주식은 $349.46, 한국 주식은 52,300원.
export function formatPrice(value, currency = "USD") {
  if (value == null || Number.isNaN(value)) return "—";
  if (currency === "KRW") return `${new Intl.NumberFormat("ko-KR").format(Math.round(value))}원`;
  const digits = Math.abs(value) >= 1000 ? 0 : 2;
  const n = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
  return currency === "USD" ? `$${n}` : `${n} ${currency || ""}`.trim();
}

// 시가총액 같은 큰 달러 금액: $3.21T(조 달러) / $45.6B(십억 달러) / $789M(백만 달러)
export function formatCompactUsd(value) {
  if (value == null || Number.isNaN(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `$${(value / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `$${(value / 1e6).toFixed(0)}M`;
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

// 한국식 큰 수 단위: 1.23조, 9,100억, 1.5억, 4,567만
export function formatKoreanUnit(value, suffix = "") {
  if (value == null || Number.isNaN(value)) return "—";
  const nf = new Intl.NumberFormat("ko-KR");
  const abs = Math.abs(value);
  if (abs >= 1e12) return `${(value / 1e12).toFixed(2)}조${suffix}`;
  if (abs >= 1e8) {
    const eok = value / 1e8;
    // 100억 이상은 소수점 없이(9,100억), 그 미만은 소수점 한 자리(1.5억)
    return Math.abs(eok) >= 100 ? `${nf.format(Math.round(eok))}억${suffix}` : `${eok.toFixed(1)}억${suffix}`;
  }
  if (abs >= 1e4) return `${nf.format(Math.round(value / 1e4))}만${suffix}`;
  return `${nf.format(Math.round(value))}${suffix}`;
}

// ISO 시각을 한국 시간으로: 2026. 12. 8. 오후 3:04
export function formatKst(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
}

// "12월 11일 (목) KST 11:30" 형식. 대시보드 맨 위 기준 시각 표시에 씁니다.
export function formatKstLabel(iso) {
  if (!iso) return "—";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul",
      month: "numeric",
      day: "numeric",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(iso))
      .map((p) => [p.type, p.value])
  );
  return `${parts.month}월 ${parts.day}일 (${parts.weekday}) KST ${parts.hour}:${parts.minute}`;
}
