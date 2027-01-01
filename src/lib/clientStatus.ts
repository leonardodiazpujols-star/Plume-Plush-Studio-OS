import type { Tone } from "@/components/ui";
import type { BillingEntity, Brand } from "@/lib/types";
import { fmtDate, fmtMonth } from "@/lib/format";

export type ClientStatus = "active" | "slow" | "dormant" | "lost" | "prospect";

export const STATUSES: { key: ClientStatus; label: string; tone: Tone }[] = [
  { key: "active", label: "Active", tone: "good" },
  { key: "slow", label: "Slow", tone: "warn" },
  { key: "dormant", label: "Dormant", tone: "pink" },
  { key: "lost", label: "Lost", tone: "bad" },
  { key: "prospect", label: "Prospect", tone: "neutral" },
];
export const statusOf = (k: string) => STATUSES.find((s) => s.key === k) ?? STATUSES[4];

/** One row of the database function client_activity(). Money is null without access to Quotes & Invoices. */
export type Activity = {
  billing_entity_id: string; status: ClientStatus; auto_status: ClientStatus;
  last_work: string | null; next_work: string | null; jobs_won: number; jobs_12m: number; jobs_prev_12m: number;
  open_requests: number; last_quote: string | null; open_quotes: number; quotes_accepted: number; quotes_rejected: number;
  invoiced_12m: number | null; invoiced_prev_12m: number | null; invoiced_total: number | null;
};

export type StatusRules = { active_months: number; slow_months: number; dormant_months: number };
export const DEFAULT_RULES: StatusRules = { active_months: 3, slow_months: 12, dormant_months: 24 };

export function ruleText(r: StatusRules): Record<ClientStatus, string> {
  return {
    active: `Confirmed work in the last ${r.active_months} months, or coming up`,
    slow: `Last work ${r.active_months} to ${r.slow_months} months ago`,
    dormant: `Last work ${r.slow_months} to ${r.dormant_months} months ago`,
    lost: `No work for over ${r.dormant_months} months`,
    prospect: "No confirmed work yet",
  };
}

/** Why the account has the status the rules give it. */
export function autoReason(a: Activity): string {
  if (a.next_work) return `Next job is in ${fmtMonth(a.next_work)}.`;
  if (a.last_work) return `Last confirmed work: ${fmtDate(a.last_work)}.`;
  return a.last_quote ? `No confirmed work yet. Last quote: ${fmtDate(a.last_quote)}.` : "No confirmed work or quotes yet.";
}

/** The account's own group wins over the brand's usual group (e.g. one brand run by another group in one country). */
export function groupIdOf(e: Pick<BillingEntity, "group_id">, b?: Pick<Brand, "group_id"> | null): string | null {
  return e.group_id ?? b?.group_id ?? null;
}

const regions = new Intl.DisplayNames(["en-GB"], { type: "region" });
export function countryName(code: string | null | undefined): string {
  if (!code) return "No country";
  try { return regions.of(code.trim().toUpperCase()) ?? code; } catch { return code; }
}
