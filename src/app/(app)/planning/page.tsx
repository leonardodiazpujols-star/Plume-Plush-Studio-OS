import Link from "next/link";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { entityLabels } from "@/lib/clients";
import { Badge, Card, Empty, PageHeader, Tabs, type Tone } from "@/components/ui";
import { BOOKING_STAGE, CONTACT_STATUS, STAGES, searchWords } from "@/lib/artists";
import { fmtMonth, today } from "@/lib/format";
import type { ArtistContact, Booking, BookingStage, Job } from "@/lib/types";
import { AddDate } from "./AddDate";
import { CheckToggles } from "./CheckToggles";
import { DateEdit } from "./DateEdit";

type Row = Booking & {
  jobs: Pick<Job, "id" | "title" | "billing_entity_id"> | null;
  artists: { name: string } | null;
  artist_contacts: (Pick<ArtistContact, "id" | "artist_id" | "status"> & { artists: { name: string } | null })[];
};
const CELL: Record<Tone, string> = {
  good: "bg-[#E3EEDF] text-[#2F5A2A]", warn: "bg-[#F6E9C8] text-[#6B4E00]", bad: "bg-[#F4D9D9] text-[#8A2B2B]",
  neutral: "bg-cream text-charcoal", dark: "bg-charcoal text-gold", pink: "bg-onyx-soft text-charcoal",
};

export default async function PlanningPage({ searchParams }: { searchParams: Promise<{ view?: string; m?: string; past?: string; stage?: string; q?: string }> }) {
  const { canEdit } = await requireArea("planning");
  const sp = await searchParams;
  const view = sp.view === "calendar" || sp.view === "month" ? sp.view : "project";
  const month = sp.m ?? today().slice(0, 7);
  const supabase = await createClient();

  let q = supabase.from("bookings").select("*, jobs(id,title,billing_entity_id), artists(name), artist_contacts(id,artist_id,status,artists(name))").order("starts_at", { ascending: true, nullsFirst: false });
  if (view === "calendar") {
    const end = new Date(`${month}-01T00:00:00Z`); end.setUTCMonth(end.getUTCMonth() + 1);
    q = q.gte("starts_at", `${month}-01`).lt("starts_at", end.toISOString().slice(0, 10));
  } else if (!sp.past) q = q.eq("archived", false).or(`starts_at.gte.${today()},starts_at.is.null`);
  const [{ data }, { label }] = await Promise.all([q, entityLabels(supabase)]);
  const rows = (data ?? []) as Row[];
  const client = (r: Row) => (r.jobs?.billing_entity_id ? label[r.jobs.billing_entity_id] : null) ?? "No client";
  const time = (s: string | null) => (s ? new Date(s).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "");

  const tabs = [
    { key: "project", label: "By project", href: "/planning" },
    { key: "month", label: "By month", href: "/planning?view=month" },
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
                      <Link key={r.id} href={`/pipeline/${r.job_id}`} className={`rounded-md px-1.5 py-1 leading-snug ${CELL[BOOKING_STAGE[r.artist_status].tone]}`}>
                        <span className="font-semibold">{time(r.starts_at)}</span> {client(r)}
                        <span className="block text-[11px]">{r.artists?.name ?? BOOKING_STAGE[r.artist_status].label}</span>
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

  const words = searchWords(sp.q ?? "").map((w) => w.toLowerCase());
  const found = rows.filter((r) => {
    const text = [client(r), r.jobs?.title, r.venue, r.city, ...r.artist_contacts.map((c) => c.artists?.name)].join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const stage = STAGES.find((x) => x === sp.stage);
  const shown = stage ? found.filter((r) => r.artist_status === stage) : found;
  const href = (c: { stage?: string; past?: string }) => {
    const p = new URLSearchParams(Object.entries({ view: view === "month" ? view : "", q: sp.q, stage: sp.stage, past: sp.past, ...c }).filter(([, v]) => v) as [string, string][]);
    return `/planning${p.size ? `?${p}` : ""}`;
  };

  const groups: Record<string, Row[]> = {};
  for (const r of shown) (groups[view === "month" ? (r.starts_at ? r.starts_at.slice(0, 7) : "none") : r.job_id] ??= []).push(r);
  const confirmed = (l: Row[]) => l.filter((r) => r.artist_status === "confirmed").length;

  const line = (r: Row) => {
    const others = r.artist_contacts.filter((c) => c.status !== "confirmed" && c.status !== "released");
    const st = BOOKING_STAGE[r.artist_status];
    return (
      <li key={r.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-3 text-sm">
        <DateEdit key={r.starts_at} id={r.id} startsAt={r.starts_at} endsAt={r.ends_at} canEdit={canEdit} />
        <span className="flex min-w-[180px] flex-1 flex-col">
          <span className="font-semibold">{r.venue ?? "Venue tbc"}{r.city ? `, ${r.city}` : ""}</span>
          {view === "month" && <Link href={`/pipeline/${r.job_id}`} className="text-xs text-stone">{client(r)} · {r.jobs?.title}</Link>}
          {r.hours ? <span className="text-xs text-stone">{r.hours} hours</span> : null}
        </span>
        <span className="flex w-64 flex-col items-start gap-1.5">
          <Badge tone={st.tone}>{st.label}</Badge>
          {r.artist_id && <Link href={`/artists/${r.artist_id}`} className="font-semibold text-charcoal">{r.artists?.name}</Link>}
          {others.map((c) => <span key={c.id} className="text-xs text-stone"><Link href={`/artists/${c.artist_id}`}>{c.artists?.name}</Link>: {CONTACT_STATUS[c.status].label.toLowerCase()}</span>)}
          {canEdit && !r.artist_id && <Link href={`/artists?job=${r.job_id}&booking=${r.id}`} className="text-xs font-semibold text-onyx-dark">Find artists</Link>}
        </span>
        <CheckToggles id={r.id} canEdit={canEdit} initial={{ chk_pl_ra: r.chk_pl_ra, chk_pat: r.chk_pat, chk_poc_sent: r.chk_poc_sent, chk_guidelines_sent: r.chk_guidelines_sent, chk_test: r.chk_test }} />
      </li>
    );
  };

  return (
    <>
      <PageHeader eyebrow="Bookings" title="Planning" />
      <Tabs current={view} items={tabs} />
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {([undefined, ...STAGES] as (BookingStage | undefined)[]).map((k) => (
          <Link key={k ?? "all"} href={href({ stage: k ?? "" })} aria-current={stage === k ? "true" : undefined}
            className={`rounded-full border px-3.5 py-2 font-semibold ${stage === k ? "border-charcoal bg-charcoal text-cream" : "border-line bg-white text-charcoal"}`}>
            {k ? BOOKING_STAGE[k].label : "All"} {k ? found.filter((r) => r.artist_status === k).length : found.length}
          </Link>
        ))}
      </div>
      <form className="flex flex-wrap items-center gap-3 text-sm">
        {view === "month" && <input type="hidden" name="view" value="month" />}
        {stage && <input type="hidden" name="stage" value={stage} />}
        {sp.past && <input type="hidden" name="past" value="1" />}
        <input name="q" defaultValue={sp.q} aria-label="Search planning" placeholder="Search client, project, venue, artist" className="h-11 w-full max-w-sm rounded-full border border-line bg-white px-4" />
        <Link href={href({ past: sp.past ? "" : "1" })}>{sp.past ? "Hide past and completed" : "Show past and completed"}</Link>
      </form>
      {shown.length === 0 && <Card><Empty>{rows.length ? "Nothing matches." : "No upcoming dates. Add them from a job in the Pipeline."}</Empty></Card>}
      {Object.entries(groups).map(([k, items]) => (
        <Card key={k} title={view === "month" ? (k === "none" ? "No date yet" : fmtMonth(`${k}-01`)) : client(items[0])}
          aside={<span className="text-xs text-stone">{confirmed(items)} of {items.length} confirmed</span>}>
          {view === "project" && <Link href={`/pipeline/${k}`} className="-mt-3 text-sm text-stone">{items[0].jobs?.title}</Link>}
          <ul className="flex flex-col divide-y divide-[#F1E9E2]">{items.map(line)}</ul>
          {view === "project" && canEdit && <div><AddDate jobId={k} /></div>}
        </Card>
      ))}
    </>
  );
}
