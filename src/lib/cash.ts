import type { DocRow } from "@/lib/reporting";
import type { ArtistPayment, BankAccount } from "@/lib/types";

/** Order accounts are shown in: Revolut (GBP, EUR) first, then the Mashreq GCC accounts. */
const ORDER = ["GBP", "EUR", "AED", "SAR", "KWD", "QAR", "BHD", "OMR"];

export type CashRow = {
  key: string; label: string; bank: string; currency: string;
  gross: number; vat: number; artists: number; net: number; due: number; overdue: number;
  grossGBP: number; vatGBP: number; artistsGBP: number; netGBP: number; dueGBP: number; overdueGBP: number;
};
type Measure = "gross" | "vat" | "artists" | "due" | "overdue";

/** Day the money arrived. Older paid invoices have no payment date, so those fall back to the invoice date. */
export const receivedOn = (d: Pick<DocRow, "paid_at" | "issue_date">) => d.paid_at?.slice(0, 10) ?? d.issue_date;

export const outstanding = (d: DocRow) =>
  d.doc_type === "invoice" && ["sent", "overdue", "part_paid"].includes(d.status) ? Math.max(0, Number(d.t.total) - Number(d.amount_paid)) : 0;

/**
 * Cash per account for a period ("2027", "2027-01" or "" for all time).
 * gross = received from clients, vat = the VAT inside it, artists = paid out to artists,
 * net = gross - vat - artists. due/overdue = still to come in, whatever the period.
 * `perGBP` = units of each currency for £1, used when a payment has no locked rate of its own.
 */
export function cashByAccount(docs: DocRow[], payments: Pick<ArtistPayment, "amount" | "currency" | "paid_on">[], banks: BankAccount[], perGBP: Record<string, number>, period: string, today: string) {
  const live = banks.filter((b) => !b.archived);
  const rows = new Map<string, CashRow>();
  const blank = (key: string, label: string, bank: string, currency: string): CashRow =>
    ({ key, label, bank, currency, gross: 0, vat: 0, artists: 0, net: 0, due: 0, overdue: 0, grossGBP: 0, vatGBP: 0, artistsGBP: 0, netGBP: 0, dueGBP: 0, overdueGBP: 0 });
  for (const b of live) rows.set(b.id, blank(b.id, b.label, b.bank_name, b.currency));
  // If today's rates can't be fetched, use the one locked on the newest document in that currency
  const locked: Record<string, number> = {};
  for (const d of [...docs].sort((a, b) => a.issue_date.localeCompare(b.issue_date))) if (d.fx_rate_to_base != null) locked[d.currency] = Number(d.fx_rate_to_base);
  const rate = (c: string) => (c === "GBP" ? 1 : perGBP[c] ? 1 / perGBP[c] : locked[c] ?? null);
  const noRate = new Set<string>();

  // The chosen account when it holds the same currency, otherwise the account that does
  const accountFor = (currency: string, chosen?: string | null): CashRow => {
    const pick = live.find((b) => b.id === chosen && b.currency === currency) ?? live.find((b) => b.currency === currency && b.is_default) ?? live.find((b) => b.currency === currency);
    const key = pick?.id ?? `other-${currency}`;
    if (!rows.has(key)) rows.set(key, blank(key, `${currency}, no account yet`, "Other", currency));
    return rows.get(key)!;
  };
  const add = (r: CashRow, m: Measure, amount: number, toGBP: number | null) => {
    r[m] += amount;
    if (toGBP == null) noRate.add(r.currency);
    r[`${m}GBP`] += amount * (toGBP ?? 0);
  };

  let undated = 0;
  for (const d of docs) {
    if (d.doc_type !== "invoice" || d.status === "draft" || d.status === "void") continue;
    const r = accountFor(d.currency, d.bank_account_id);
    const fx = d.fx_rate_to_base == null ? rate(d.currency) : Number(d.fx_rate_to_base);
    const paid = Number(d.amount_paid);
    if (paid > 0 && receivedOn(d).startsWith(period)) {
      const total = Number(d.t.total);
      add(r, "gross", paid, fx);
      add(r, "vat", total ? (paid * Number(d.t.vat)) / total : 0, fx);
      if (!d.paid_at) undated++;
    }
    const due = outstanding(d);
    if (due) {
      add(r, "due", due, fx);
      if (d.pay_by && d.pay_by < today) add(r, "overdue", due, fx);
    }
  }
  for (const p of payments) {
    if (p.paid_on?.startsWith(period)) add(accountFor(p.currency), "artists", Number(p.amount), rate(p.currency));
  }

  const pos = (c: string) => (ORDER.includes(c) ? ORDER.indexOf(c) : 99);
  const list = [...rows.values()].sort((a, b) => pos(a.currency) - pos(b.currency) || a.label.localeCompare(b.label));
  for (const r of list) { r.net = r.gross - r.vat - r.artists; r.netGBP = r.grossGBP - r.vatGBP - r.artistsGBP; }
  const total = (k: "grossGBP" | "vatGBP" | "artistsGBP" | "netGBP" | "dueGBP" | "overdueGBP") => list.reduce((s, r) => s + r[k], 0);
  return { rows: list, undated, noRate: [...noRate], total: { gross: total("grossGBP"), vat: total("vatGBP"), artists: total("artistsGBP"), net: total("netGBP"), due: total("dueGBP"), overdue: total("overdueGBP") } };
}
