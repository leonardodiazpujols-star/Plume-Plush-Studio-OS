import Link from "next/link";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { entityLabels } from "@/lib/clients";
import { Badge, Card, Empty, PageHeader, Tabs } from "@/components/ui";
import { fmtMonth, today } from "@/lib/format";
import type { Booking, Job } from "@/lib/types";
import { CheckToggles } from "./CheckToggles";

type Row = Booking & { jobs: Pick<Job, "id" | "title" | "billing_entity_id"> | null };

export default async function PlanningPage({ searchParams }: { searchParams: Promise<{ view?: string; m?: string; past?: string }> }) {
  const { canEdit } = await requireArea("planning");
  const sp = await searchParams;
  const view = sp.view === "calendar" ? "calendar" : "list";
  const month = sp.m ?? today().slice(0, 7);
  const supabase = await createClient();

  let q = supabase.from("bookings").select("*, jobs(id,title,billing_entity_id)").order("starts_at", { ascending: true, nullsFirst: false });
  if (view === "calendar") {
    const end = new Date(`${month}-01T00:00:00Z`); end.setUTCMonth(end.getUTCMonth() + 1);
    q = q.gte("starts_at", `${month}-01`).lt("starts_at", end.toISOString().slice(0, 10));
  } else if (!sp.past) q = q.or(`starts_at.gte.${today()},starts_at.is.null`);
  const [{ data }, { label }, { data: artists }] = await Promise.all([q, entityLabels(supabase), supabase.from("artists").select("id,name")]);
  const rows = (data ?? []) as Row[];
  const artistName = Object.fromEntries((artists ?? []).map((a) => [a.id, a.name]));
  const client = (r: Row) => (r.jobs?.billing_entity_id ? label[r.jobs.billing_entity_id] : null) ?? "No client";
  const time = (s: string | null) => (s ? new Date(s).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "");

  const tabs = [
    { key: "list", label: "List", href: "/planning" },
    { key: "calendar", label: "Calendar", href: `/planning?view=calendar&m=${month}` },
  ];

  if (view === "calendar") {
    const first = new Date(`${month}-01T12:00:00`);
    const startPad = (first.getDay() + 6) % 7; // Monday first
    const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const cells = [...Array(startPad).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
    const prev = new Date(first); prev.setMonth(prev.getMonth() - 1);
    const next = new Date(first); next.setMonth(next.getMonth() + 1);
    const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return (
      <>
        <PageHeader eyebrow="Bookings" title="Planning" />
        <Tabs current="calendar" items={tabs} />
        <Card title={fmtMonth(`${month}-01`)} aside={<div className="flex gap-2"><Link className="text-sm" href={`/planning?view=calendar&m=${ym(prev)}`}>← Previous</Link><Link className="text-sm" href={`/planning?view=calendar&m=${ym(next)}`}>Next →</Link></div>}>
          <div className="overflow-x-auto">
            <div className="grid min-w-[760px] grid-cols-7 gap-px overflow-hidden rounded-xl border border-line bg-line text-xs">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="bg-cream px-2 py-1.5 font-semibold uppercase tracking-[.08em] text-stone">{d}</div>)}
              {cells.map((d, i) => {
                const key = d ? `${month}-${String(d).padStart(2, "0")}` : `pad-${i}`;
                const items = d ? rows.filter((r) => r.starts_at && new Date(r.starts_at).toISOString().slice(0, 10) === key) : [];
                return (
                  <div key={key} className={`flex min-h-[110px] flex-col gap-1 p-1.5 ${d ? "bg-white" : "bg-cream/50"} ${key === today() ? "ring-2 ring-inset ring-onyx" : ""}`}>
                    {d && <span className="text-stone">{d}</span>}
                    {items.map((r) => (
                      <Link key={r.id} href={`/pipeline/${r.job_id}`} className={`rounded-md px-1.5 py-1 leading-snug ${r.artist_id ? "bg-onyx-soft text-charcoal" : "bg-[#F6E9C8] text-[#6B4E00]"}`}>
                        <span className="font-semibold">{time(r.starts_at)}</span> {client(r)}
                        <span className="block text-[11px]">{r.artist_id ? artistName[r.artist_id] : "Artist to book"}</span>
                      </Link>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      </>
    );
  }

  const groups: Record<string, Row[]> = {};
  for (const r of rows) (groups[r.starts_at ? r.starts_at.slice(0, 7) : "none"] ??= []).push(r);

  return (
    <>
      <PageHeader eyebrow="Bookings" title="Planning" />
      <Tabs current="list" items={tabs} />
      <div className="text-sm">{sp.past ? <Link href="/planning">Hide past bookings</Link> : <Link href="/planning?past=1">Show past bookings</Link>}</div>
      {rows.length === 0 && <Card><Empty>No bookings. Add them from a job in the Pipeline.</Empty></Card>}
      {Object.entries(groups).map(([m, items]) => (
        <Card key={m} title={m === "none" ? "No date yet" : fmtMonth(`${m}-01`)} aside={<span className="text-xs text-stone">{items.length} booking{items.length > 1 ? "s" : ""}</span>}>
          <ul className="flex flex-col divide-y divide-[#F1E9E2]">
            {items.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm">
                <span className="w-28 font-semibold">{r.starts_at ? new Date(r.starts_at).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : "tbc"} <span className="font-normal text-stone">{time(r.starts_at)}</span></span>
                <span className="flex min-w-[220px] flex-1 flex-col">
                  <Link href={`/pipeline/${r.job_id}`} className="font-semibold text-charcoal">{client(r)}</Link>
                  <span className="text-xs text-stone">{r.jobs?.title}{r.venue ? ` · ${r.venue}` : ""}{r.city ? `, ${r.city}` : ""}</span>
                </span>
                <span className="w-40">{r.artist_id ? <Link href={`/artists/${r.artist_id}`}>{artistName[r.artist_id]}</Link> : <Badge tone="warn">Artist to book</Badge>}</span>
                <CheckToggles id={r.id} canEdit={canEdit} initial={{ chk_pl_ra: r.chk_pl_ra, chk_pat: r.chk_pat, chk_poc_sent: r.chk_poc_sent, chk_guidelines_sent: r.chk_guidelines_sent, chk_test: r.chk_test }} />
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </>
  );
}
