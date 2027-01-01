export const CURRENCIES = ["GBP", "EUR", "USD", "AED", "SAR", "KWD", "QAR", "BHD", "OMR", "CHF"] as const;

export function money(amount: number | null | undefined, currency = "GBP", opts: { compact?: boolean } = {}) {
  const n = Number(amount ?? 0);
  if (opts.compact && Math.abs(n) >= 1000) {
    const sym = currency === "GBP" ? "£" : currency === "EUR" ? "€" : currency === "USD" ? "$" : `${currency} `;
    return `${n < 0 ? "-" : ""}${sym}${(Math.abs(n) / 1000).toFixed(1)}k`;
  }
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency, maximumFractionDigits: currency === "KWD" || currency === "BHD" || currency === "OMR" ? 3 : 2 }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
}

export function fmtDate(d: string | null | undefined, style: "short" | "long" = "short") {
  if (!d) return "—";
  const date = new Date(d.length === 10 ? `${d}T12:00:00` : d);
  return date.toLocaleDateString("en-GB", style === "long" ? { day: "numeric", month: "long", year: "numeric" } : { day: "numeric", month: "short", year: "numeric" });
}

export function fmtMonth(d: string | null | undefined) {
  if (!d) return "No date";
  return new Date(`${d.slice(0, 7)}-15T12:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

export function today() {
  return new Date().toISOString().slice(0, 10);
}

export function addDays(date: string, days: number) {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string) {
  return Math.round((new Date(b.slice(0, 10)).getTime() - new Date(a.slice(0, 10)).getTime()) / 86400000);
}

export const DOC_LABEL: Record<string, string> = { quote: "Quote", invoice: "Invoice", credit_note: "Credit note" };
export const STATUS_LABEL: Record<string, string> = {
  draft: "Draft", sent: "Sent", accepted: "Accepted", rejected: "Rejected", expired: "Expired",
  paid: "Paid", part_paid: "Part paid", overdue: "Overdue", void: "Void",
};

/** False while an account still holds the "[Add account details…]" placeholder, which must never reach a client. */
export function bankReady(b: { details: string } | null | undefined) {
  const d = b?.details.trim() ?? "";
  return d !== "" && !d.startsWith("[");
}

export function csvEscape(v: unknown) {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
