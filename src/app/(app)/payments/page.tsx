import Link from "next/link";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { allArtistNames } from "@/lib/artists";
import { Card, Empty, PageHeader, Stat, Table, Tabs } from "@/components/ui";
import { RecordForm } from "@/components/RecordForm";
import { CURRENCIES, fmtMonth, money, today } from "@/lib/format";
import type { ArtistPayment } from "@/lib/types";
import { PaymentRow } from "./PaymentRow";

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { canEdit } = await requireArea("payments");
  const { show = "open" } = await searchParams;
  const supabase = await createClient();
  let q = supabase.from("artist_payments").select("*, bookings(job_id, jobs(title))").order("payment_month", { ascending: true });
  if (show === "open") q = q.is("paid_on", null);
  if (show === "paid") q = q.not("paid_on", "is", null);
  const [{ data }, { data: artists }] = await Promise.all([q, allArtistNames(supabase).then((data) => ({ data }))]);
  const rows = (data ?? []) as (ArtistPayment & { bookings: { job_id: string; jobs: { title: string } | null } | null })[];
  const name = Object.fromEntries((artists ?? []).map((a) => [a.id, a.name]));
  const thisMonth = today().slice(0, 7);
  const dueNow = rows.filter((r) => !r.paid_on && (r.payment_month ?? "") <= `${thisMonth}-31`);
  const byMonth: Record<string, typeof rows> = {};
  for (const r of rows) (byMonth[r.payment_month?.slice(0, 7) ?? "none"] ??= []).push(r);
  const sumBy = (rs: typeof rows) => Object.entries(rs.reduce<Record<string, number>>((a, r) => ({ ...a, [r.currency]: (a[r.currency] ?? 0) + Number(r.amount) }), {})).map(([c, v]) => money(v, c)).join(" + ") || "—";

  return (
    <>
      <PageHeader eyebrow="Finance" title="Artist Payments" />
      <section className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
        <Stat dark label="Due this month or earlier" value={dueNow.length} sub={sumBy(dueNow)} />
        <Stat label="Problems flagged" value={rows.filter((r) => r.problem && !r.paid_on).length} />
      </section>
      <Tabs current={show} items={[{ key: "open", label: "To pay", href: "/payments" }, { key: "paid", label: "Paid", href: "/payments?show=paid" }, { key: "all", label: "All", href: "/payments?show=all" }]} />
      <p className="text-xs text-stone">Payments are created automatically when a booking has an artist and a fee, due the month after the event. Edit the fee on the booking.</p>
      {rows.length === 0 && <Card><Empty>Nothing here.</Empty></Card>}
      {Object.entries(byMonth).map(([m, rs]) => (
        <Card key={m} title={m === "none" ? "No month" : `Pay in ${fmtMonth(`${m}-01`)}`} aside={<span className="text-sm text-stone">{sumBy(rs)}</span>}>
          <Table head={["Artist", "Job", "Amount", "Their invoice", "Status", ""]}>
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
