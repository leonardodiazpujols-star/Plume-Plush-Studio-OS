import Link from "next/link";
import { requireProfile } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { hasFlag, levelFor } from "@/lib/permissions";
import { latestFromGBP } from "@/lib/fx";
import { loadAlerts } from "@/lib/alerts";
import { loadDocs } from "@/lib/reporting";
import { entityLabels } from "@/lib/clients";
import { Badge, Card, Empty, LinkButton, PageHeader, Stat } from "@/components/ui";
import { MonthBars } from "@/components/Bars";
import { cashByAccount, receivedOn } from "@/lib/cash";
import { loadUrgent } from "@/lib/urgent";
import type { ArtistPayment, BankAccount } from "@/lib/types";
import { CURRENCIES, addDays, money, today } from "@/lib/format";
import { CashFlow } from "./CashFlow";
import { UrgentTasks } from "./UrgentTasks";

// Shown in their own lists, so left out of "Also needs attention": overdue invoices, missing artists, invoices to create
const LISTED = ["i-", "a-", "inv-"];

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ cash?: string }> }) {
  const sp = await searchParams;
  const me = await requireProfile();
  const supabase = await createClient();
  const seeDocs = levelFor(me, "docs") !== "none";
  const seePlan = levelFor(me, "planning") !== "none";
  const seePay = levelFor(me, "payments") !== "none";
  const t = today();
  const year = t.slice(0, 4);
  const month = t.slice(0, 7);

  const [rates, allAlerts, docs, ents, { data: vat }, upcoming, { data: banks }, { data: pays }] = await Promise.all([
    latestFromGBP(CURRENCIES.filter((c) => c !== "GBP" && c !== "CHF")),
    loadAlerts(supabase, me),
    seeDocs ? loadDocs(supabase) : Promise.resolve([]),
    entityLabels(supabase),
    seeDocs ? supabase.from("vat_watch").select("*").maybeSingle() : Promise.resolve({ data: null }),
    seePlan ? supabase.from("bookings").select("id,job_id,starts_at,venue,artist_id, jobs(title,billing_entity_id)").gte("starts_at", t).lte("starts_at", `${addDays(t, 30)}T23:59:59`).order("starts_at").limit(8) : Promise.resolve({ data: [] }),
    seeDocs ? supabase.from("bank_accounts").select("*") : Promise.resolve({ data: [] }),
    seePay ? supabase.from("artist_payments").select("amount,currency,paid_on") : Promise.resolve({ data: [] }),
  ]);
  const urgent = await loadUrgent(supabase, me, docs, ents.label, t);
  const alerts = allAlerts.filter((a) => !LISTED.some((k) => a.key.startsWith(k)));

  // Cash in, for a year (the current one unless another is picked) or all time
  const payments = (pays ?? []) as Pick<ArtistPayment, "amount" | "currency" | "paid_on">[];
  const cashYears = [...new Set([year, ...docs.filter((d) => d.doc_type === "invoice").map((d) => receivedOn(d).slice(0, 4)), ...payments.flatMap((p) => (p.paid_on ? [p.paid_on.slice(0, 4)] : []))])].filter((y) => y <= year).sort().reverse();
  const period = sp.cash === "all" ? "" : cashYears.includes(sp.cash ?? "") ? sp.cash! : year;
  const perGBP = Object.fromEntries(rates.map((r) => [r.quote, Number(r.rate)]));
  const cash = cashByAccount(docs, payments, (banks ?? []) as BankAccount[], perGBP, period, t);

  const quotesAccepted = docs.filter((d) => d.doc_type === "quote" && d.status === "accepted");
  const bookedYear = quotesAccepted.filter((d) => d.issue_date.startsWith(year)).reduce((s, d) => s + Number(d.t.subtotal_gbp), 0);
  const confirmedMonth = quotesAccepted.filter((d) => d.issue_date.startsWith(month));
  const pending = docs.filter((d) => d.doc_type === "invoice" && ["sent", "overdue", "part_paid"].includes(d.status));
  const invoiced = docs.filter((d) => d.doc_type !== "quote" && d.status !== "draft" && d.issue_date.startsWith(year));
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
  const chart = months.map((m) => ({ month: m, value: invoiced.filter((d) => d.issue_date.startsWith(m)).reduce((s, d) => s + d.sign * Number(d.t.subtotal_gbp), 0), highlight: m === month }));
  const vatPct = vat ? Number(vat.rolling_12m_gbp) / Number(vat.threshold_gbp) : 0;
  const hour = Number(new Date().toLocaleString("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Dubai" }));
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  // First name from the profile; if none is set yet, use the start of the email (leonardo@… → Leonardo)
  const raw = (me.full_name || "").trim().split(/\s+/)[0] || me.email.split("@")[0].split(/[._-]/)[0];
  const first = raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : "";

  return (
    <>
      <PageHeader eyebrow={new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} title={`${greet}${first ? `, ${first}` : ""}`}>
        {levelFor(me, "docs") === "edit" && <LinkButton href="/documents/new?type=quote">+ New quote</LinkButton>}
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2.5 text-xs">
        <span className="font-semibold uppercase tracking-[.12em] text-stone">£1 today</span>
        {rates.length === 0 ? <span className="text-stone">Rates unavailable right now</span> : rates.map((r) => (
          <span key={r.quote} className="rounded-full border border-line bg-white px-3 py-1.5">{r.quote} {Number(r.rate).toFixed(4)}</span>
        ))}
        <span className="text-stone">Frankfurter · {rates[0]?.date ?? ""}</span>
      </div>

      <UrgentTasks lists={urgent} />

      {seeDocs && <CashFlow cash={cash} period={period} years={cashYears} seePay={seePay} />}

      {seeDocs && (
        <section aria-label="Key figures" className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
          <Stat label={`Booked ${year}`} value={money(bookedYear, "GBP", { compact: true })} sub={`${new Set(quotesAccepted.filter((d) => d.issue_date.startsWith(year)).map((d) => d.brand)).size} brands · accepted quotes`} />
          <Stat label={`Confirmed quotes · ${new Date().toLocaleDateString("en-GB", { month: "short" })}`} value={confirmedMonth.length} sub={money(confirmedMonth.reduce((s, d) => s + Number(d.t.subtotal_gbp), 0), "GBP")} />
          <Stat dark label="Pending invoices" value={money(cash.total.due, "GBP", { compact: true })} sub={`${pending.length} invoice${pending.length === 1 ? "" : "s"} · ${money(cash.total.overdue, "GBP", { compact: true })} overdue`} />
        </section>
      )}

      <section className="flex flex-wrap gap-4">
        {seeDocs && (
          <Card title="Invoiced by month" className="flex-[2_1_520px]" aside={<Link href="/reports" className="text-sm">Reports →</Link>}>
            <MonthBars data={chart} label={`Invoiced revenue by month in ${year}`} />
          </Card>
        )}
        {seePlan && (
          <Card title="Coming up" className="flex-[1_1_300px]" aside={<Link href="/planning" className="text-sm">Planning →</Link>}>
            {(upcoming.data ?? []).length === 0 ? <Empty>Nothing in the next 30 days.</Empty> : (
              <ul className="flex flex-col gap-3.5">
                {((upcoming.data ?? []) as unknown as { id: string; job_id: string; starts_at: string; venue: string | null; artist_id: string | null; jobs: { title: string; billing_entity_id: string | null } | null }[]).map((b) => (
                  <li key={b.id} className="flex items-start gap-3.5">
                    <div className="w-11 flex-none rounded-[10px] bg-cream py-1.5 text-center">
                      <div className="text-[10px] tracking-[.1em] text-onyx-dark">{new Date(b.starts_at).toLocaleDateString("en-GB", { month: "short" }).toUpperCase()}</div>
                      <div className="font-display text-lg leading-none">{new Date(b.starts_at).getDate()}</div>
                    </div>
                    <Link href={`/pipeline/${b.job_id}`} className="flex flex-col text-charcoal">
                      <span className="text-sm font-semibold">{b.jobs?.billing_entity_id ? ents.label[b.jobs.billing_entity_id] : b.jobs?.title}</span>
                      <span className="text-xs text-stone">{b.jobs?.title}{b.venue ? ` · ${b.venue}` : ""}{b.artist_id ? "" : " · artist to book"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </section>

      <section className="flex flex-wrap gap-4">
        <Card title="Also needs attention" className="flex-[2_1_520px]">
          {alerts.length === 0 ? <Empty>Nothing needs you right now.</Empty> : (
            <ul className="flex flex-col divide-y divide-[#F1E9E2]">
              {alerts.slice(0, 20).map((a) => (
                <li key={a.key} className="flex items-center gap-3 py-2.5 text-sm">
                  <Badge tone={a.tone}>{a.tone === "bad" ? "Urgent" : "Soon"}</Badge>
                  <Link href={a.href} className="flex-1 text-charcoal">{a.text}</Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {seeDocs && vat && (
          <Card title="UK VAT watch" className="flex-[1_1_300px]">
            <p className="font-display text-3xl">{money(vat.rolling_12m_gbp, "GBP", { compact: true })} <span className="text-base text-stone">of {money(vat.threshold_gbp, "GBP", { compact: true })}</span></p>
            <div className="h-3 rounded-full bg-cream"><div className={`h-3 rounded-full ${Number(vat.rolling_12m_gbp) >= Number(vat.warning_gbp) ? "bg-[#B3261E]" : "bg-onyx"}`} style={{ width: `${Math.min(100, vatPct * 100)}%` }} /></div>
            <p className="text-xs text-stone">UK-taxable invoices, rolling 12 months.{Number(vat.rolling_12m_gbp) >= Number(vat.warning_gbp) ? " You're close to the limit: talk to your accountant." : ""}</p>
            {hasFlag(me, "margin") && <Link href="/reports?tab=margins" className="text-sm">See margins →</Link>}
          </Card>
        )}
      </section>
    </>
  );
}
