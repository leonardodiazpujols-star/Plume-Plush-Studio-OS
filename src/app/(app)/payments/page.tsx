import Link from "next/link";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { allArtistNames } from "@/lib/artists";
import { Card, Empty, PageHeader, Stat, Table, Tabs } from "@/components/ui";
import { RecordForm } from "@/components/RecordForm";
import { CURRENCIES, fmtMonth, money, today } from "@/lib/format";
import type { ArtistPayment } from "@/lib/types";
import { ArchiveYear } from "./ArchiveYear";
import { PaymentRow } from "./PaymentRow";

/** A payment belongs to the year it is due in (or was paid in, if it has no month). */
const yearOf = (p: Pick<ArtistPayment, "payment_month" | "paid_on">) => Number((p.payment_month ?? p.paid_on ?? today()).slice(0, 4));

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ show?: string; year?: string }> }) {
  const { canEdit } = await requireArea("payments");
  const sp = await searchParams;
  const show = ["open", "paid", "all"].includes(sp.show ?? "") ? sp.show! : "open";
  const supabase = await createClient();
  const q = supabase.from("artist_payments").select("*, bookings(job_id, jobs(title))").order("payment_month", { ascending: true });
  const [{ data }, { data: artists }, { data: arch }] = await Promise.all([q, allArtistNames(supabase).then((data) => ({ data })), supabase.from("payment_archive_years").select("year")]);
  const every = (data ?? []) as (ArtistPayment & { bookings: { job_id: string; jobs: { title: string } | null } | null })[];
  const name = Object.fromEntries((artists ?? []).map((a) => [a.id, a.name]));
  const archived = new Set((arch ?? []).map((a) => Number(a.year)));
  const years = [...new Set([...every.map(yearOf), Number(today().slice(0, 4))])].sort((a, b) => b - a);
  const active = years.filter((y) => !archived.has(y));
  const year = years.includes(Number(sp.year)) ? Number(sp.year) : null; // null = every year that isn't archived
  const scope = every.filter((r) => (year ? yearOf(r) === year : !archived.has(yearOf(r))));
  const rows = scope.filter((r) => show === "all" || (show === "paid") === !!r.paid_on);
  const hiddenUnpaid = year ? [] : every.filter((r) => archived.has(yearOf(r)) && !r.paid_on);
  const link = (s: string, y: number | null) => { const p = new URLSearchParams(); if (s !== "open") p.set("show", s); if (y) p.set("year", String(y)); return `/payments${p.size ? `?${p}` : ""}`; };
  const chip = (on: boolean) => `inline-flex h-9 items-center rounded-full border px-3.5 text-xs ${on ? "border-charcoal bg-charcoal text-cream" : "border-line bg-white text-charcoal"}`;
  const thisMonth = today().slice(0, 7);
  const dueNow = scope.filter((r) => !r.paid_on && (r.payment_month ?? "") <= `${thisMonth}-31`);
  const byMonth: Record<string, typeof rows> = {};
  for (const r of rows) (byMonth[r.payment_month?.slice(0, 7) ?? "none"] ??= []).push(r);
  const sumBy = (rs: typeof rows) => Object.entries(rs.reduce<Record<string, number>>((a, r) => ({ ...a, [r.currency]: (a[r.currency] ?? 0) + Number(r.amount) }), {})).map(([c, v]) => money(v, c)).join(" + ") || "—";

  return (
    <>
      <PageHeader eyebrow="Finance" title="Artist Payments" />
      <section className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
        <Stat dark label="Due this month or earlier" value={dueNow.length} sub={sumBy(dueNow)} />
        <Stat label="Problems flagged" value={scope.filter((r) => r.problem && !r.paid_on).length} />
      </section>
      <div className="flex flex-wrap items-center gap-2">
        {active.length !== 1 && <Link href={link(show, null)} aria-current={!year ? "true" : undefined} className={chip(!year)}>{archived.size ? "Current years" : "All years"}</Link>}
        {active.map((y) => <Link key={y} href={link(show, y)} aria-current={year === y || (active.length === 1 && !year) ? "true" : undefined} className={chip(year === y || (active.length === 1 && !year))}>{y}</Link>)}
        {years.filter((y) => archived.has(y)).map((y) => <Link key={y} href={link("all", y)} aria-current={year === y ? "true" : undefined} className={chip(year === y)}>{y} (archived)</Link>)}
        {canEdit && year && (archived.has(year) || year < Number(today().slice(0, 4))) && <ArchiveYear key={year} year={year} archived={archived.has(year)} />}
        {canEdit && !year && active.filter((y) => y < Number(today().slice(0, 4))).map((y) => <ArchiveYear key={y} year={y} archived={false} />)}
      </div>
      {hiddenUnpaid.length > 0 && (
        <p className="rounded-xl bg-[#F6E9C8] px-4 py-3 text-sm text-[#6B4E00]">
          {hiddenUnpaid.length} unpaid payment{hiddenUnpaid.length > 1 ? "s" : ""} ({sumBy(hiddenUnpaid)}) {hiddenUnpaid.length > 1 ? "are" : "is"} in archived years.{" "}
          {[...new Set(hiddenUnpaid.map(yearOf))].map((y) => <Link key={y} href={link("open", y)} className="font-semibold underline">See {y}</Link>)}
        </p>
      )}
      <Tabs current={show} items={[{ key: "open", label: "To pay", href: link("open", year) }, { key: "paid", label: "Paid", href: link("paid", year) }, { key: "all", label: "All", href: link("all", year) }]} />
      <p className="text-xs text-stone">Payments are created automatically when a booking has an artist and a fee, due the month after the event. Edit the fee on the booking. Set the payment date before you click Mark paid, or correct it afterwards.</p>
      {rows.length === 0 && <Card><Empty>Nothing here.</Empty></Card>}
      {Object.entries(byMonth).map(([m, rs]) => (
        <Card key={m} title={m === "none" ? "No month" : `Pay in ${fmtMonth(`${m}-01`)}`} aside={<span className="text-sm text-stone">{sumBy(rs)}</span>}>
          <Table head={["Artist", "Job", "Amount", "Their invoice", "Status", "Payment date", ""]} minWidth={920}>
            {rs.map((p) => (
              <PaymentRow key={p.id} p={p} canEdit={canEdit} artist={name[p.artist_id] ?? "Artist"}
                job={p.bookings?.jobs?.title ?? (p.notes || "Manual payment")} />
            ))}
          </Table>
        </Card>
      ))}
      {canEdit && (
        <Card title="Add a manual payment">
          <RecordForm table="artist_payments" submitLabel="Add payment" initial={{ currency: "GBP" }} fixed={{ auto: false }} fields={[
            { name: "artist_id", label: "Artist", type: "select", required: true, options: (artists ?? []).map((a) => ({ value: a.id, label: a.name })) },
            { name: "amount", label: "Amount", type: "number", required: true },
            { name: "currency", label: "Currency", type: "select", options: CURRENCIES.map((c) => ({ value: c, label: c })) },
            { name: "payment_month", label: "Pay in month", type: "month" },
            { name: "notes", label: "What for", wide: true },
          ]} />
          <p className="text-xs text-stone">For expenses or extras not linked to a booking. <Link href="/planning">Bookings</Link> create their own payments.</p>
        </Card>
      )}
    </>
  );
}
