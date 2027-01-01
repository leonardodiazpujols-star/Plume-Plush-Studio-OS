import Link from "next/link";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { hasFlag } from "@/lib/permissions";
import { entityLabels } from "@/lib/clients";
import { Badge, Card, Empty, PageHeader, btn } from "@/components/ui";
import { inputCls, labelCls } from "@/components/RecordForm";
import { fmtDate } from "@/lib/format";
import { venueDate } from "@/lib/tz";
import { PhotoGrid, type Photo } from "./PhotoGrid";

const RATING = ["", "Difficult", "Not great", "Fine", "Good", "Excellent"];
type Row = {
  id: string; job_id: string; venue: string | null; city: string | null; starts_at: string | null; timezone: string | null; artist_id: string | null;
  jobs: { title: string; billing_entity_id: string | null } | null; artists: { name: string } | null;
  event_photos: (Photo & { artist_id: string | null })[]; booking_feedback: { artist_id: string; rating: number | null; went_well: string; to_improve: string }[];
};

/** Photos and feedback from artists, grouped by event so the event, venue, date and artist are always known. */
export default async function PhotosPage({ searchParams }: { searchParams: Promise<{ q?: string; from?: string; to?: string; n?: string }> }) {
  const { profile, canEdit } = await requireArea("planning");
  const { q = "", from = "", to = "", n = "20" } = await searchParams;
  const supabase = await createClient();
  let query = supabase.from("bookings").select("id,job_id,venue,city,starts_at,timezone,artist_id, jobs(title,billing_entity_id), artists(name), event_photos(id,path,thumb_path,file_name,mime,artist_id), booking_feedback(artist_id,rating,went_well,to_improve)")
    .or("event_photos.not.is.null,booking_feedback.not.is.null").order("starts_at", { ascending: false }).limit(1000);
  if (from) query = query.gte("starts_at", from);
  if (to) query = query.lte("starts_at", `${to}T23:59:59`);
  const [{ data, error }, { label }, { data: artists }] = await Promise.all([query, entityLabels(supabase), supabase.from("artists").select("id,name")]);
  const name = Object.fromEntries((artists ?? []).map((a) => [a.id, a.name as string]));
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const all = ((data ?? []) as unknown as Row[]).map((b) => {
    // The artist who was there, even if the booking was changed later
    const who = [...new Set([...b.event_photos.map((p) => p.artist_id), ...b.booking_feedback.map((f) => f.artist_id)].map((x) => (x ? name[x] : null)).filter(Boolean))].join(", ") || b.artists?.name || "";
    return { ...b, who, client: b.jobs?.billing_entity_id ? label[b.jobs.billing_entity_id] ?? "" : "" };
  }).filter((b) => { const hay = `${b.jobs?.title} ${b.client} ${b.venue} ${b.city} ${b.who}`.toLowerCase(); return words.every((w) => hay.includes(w)); });
  const shown = all.slice(0, Number(n) || 20);

  const thumbs = shown.flatMap((b) => b.event_photos.map((p) => p.thumb_path ?? (p.mime.startsWith("image/") ? p.path : null))).filter(Boolean) as string[];
  const { data: signed } = thumbs.length ? await supabase.storage.from("event-photos").createSignedUrls(thumbs, 3600) : { data: [] };
  const url = Object.fromEntries((signed ?? []).filter((s) => s.signedUrl).map((s) => [s.path!, s.signedUrl as string]));

  return (
    <>
      <PageHeader eyebrow="From the artists" title="Event Photos" />
      <form className="flex flex-wrap items-end gap-3 rounded-[18px] bg-white p-4">
        <div className="flex flex-[1_1_260px] flex-col gap-2"><label htmlFor="q" className={labelCls}>Search</label><input id="q" name="q" defaultValue={q} placeholder="Event, client, venue or artist" className={inputCls} /></div>
        <div className="flex flex-col gap-2"><label htmlFor="from" className={labelCls}>From</label><input id="from" name="from" type="date" defaultValue={from} className={inputCls} /></div>
        <div className="flex flex-col gap-2"><label htmlFor="to" className={labelCls}>To</label><input id="to" name="to" type="date" defaultValue={to} className={inputCls} /></div>
        <button className={btn.primary}>Show</button>
      </form>
      {error && <p role="alert" className="text-sm text-onyx-dark">The photos couldn&apos;t be loaded: {error.message}</p>}
      {!error && shown.length === 0 && <Card><Empty>{q || from || to ? "No events match." : "No photos yet. Artists get a link to add them after each event."}</Empty></Card>}
      {shown.map((b) => (
        <Card key={b.id}>
          <div className="flex flex-wrap items-start gap-x-6 gap-y-2">
            <div className="flex-auto"><h2 className="font-display text-[22px] font-medium"><Link href={`/pipeline/${b.job_id}`}>{b.jobs?.title ?? "Event"}</Link></h2>
              <p className="text-sm text-stone">{[b.client, [b.venue, b.city].filter(Boolean).join(", "), b.starts_at ? (b.timezone ? venueDate(b.starts_at, b.timezone) : fmtDate(b.starts_at, "long")) : "", b.who].filter(Boolean).join(" · ")}</p></div>
            <Badge>{b.event_photos.length} file{b.event_photos.length === 1 ? "" : "s"}</Badge>
          </div>
          {b.event_photos.length > 0 && <PhotoGrid photos={b.event_photos} urls={url} canDelete={canEdit && hasFlag(profile, "del")} caption={`${b.jobs?.title ?? "Event"}, ${b.venue ?? "venue"}, ${b.who}`} />}
          {b.booking_feedback.map((f) => (
            <div key={f.artist_id} className="flex flex-col gap-1.5 rounded-xl bg-cream p-4 text-sm">
              <p className="font-semibold">{name[f.artist_id] ?? "Artist"}: {RATING[f.rating ?? 0]}</p>
              {f.went_well && <p className="whitespace-pre-wrap"><span className="text-stone">Went well:</span> {f.went_well}</p>}
              {f.to_improve && <p className="whitespace-pre-wrap"><span className="text-stone">To do better:</span> {f.to_improve}</p>}
            </div>
          ))}
        </Card>
      ))}
      {all.length > shown.length && <Link className={`${btn.ghost} self-center`} href={`/photos?${new URLSearchParams({ q, from, to, n: String(shown.length + 20) })}`}>Show more events</Link>}
    </>
  );
}
