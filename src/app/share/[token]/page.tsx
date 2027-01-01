import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/server";
import { loadNotifySettings } from "@/lib/notify/config";
import { venueDate, venueHours } from "@/lib/tz";
import { timeUnset } from "@/lib/notify/templates";
import { openShare } from "./access";
import { Feedback, Uploader, WhatsAppConsent } from "./ShareForms";

export const metadata: Metadata = { title: "Your event · Plume & Plush", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

const card = "flex flex-col gap-4 rounded-[18px] bg-white p-6";
const h2 = "font-display text-[22px] font-medium";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[640px] flex-col gap-5 px-4 py-8">
      <p className="text-center font-display text-2xl tracking-[.04em]">Plume &amp; Plush</p>
      {children}
    </main>
  );
}

/** An artist's own page for one booking: details and brief before the event, feedback and photos after it. */
export default async function SharePage({ params }: { params: Promise<{ token: string }> }) {
  const s = await openShare((await params).token);
  if (!s) return <Shell><section className={card}><h1 className={h2}>This link no longer works</h1><p className="text-sm">Please reply to our last email and we&apos;ll send you a new one.</p></section></Shell>;
  const token = (await params).token;
  const db = createAdminClient();
  const [{ data: fb }, { count }, cfg] = await Promise.all([
    db.from("booking_feedback").select("rating,went_well,to_improve").eq("booking_id", s.id).eq("artist_id", s.artistId).maybeSingle(),
    db.from("event_photos").select("id", { count: "exact", head: true }).eq("booking_id", s.id).eq("artist_id", s.artistId),
    loadNotifySettings(db),
  ]);
  const b = s.info, tz = b.timezone || "Europe/London";
  const facts = ([["Client", b.client], ["Craft", b.craft], ["Venue", [b.venue, b.city].filter(Boolean).join(", ")],
    ["Date", b.starts_at ? venueDate(b.starts_at, tz) : "To be confirmed"], ["Time", b.starts_at && b.timezone && !timeUnset(b) ? `${venueHours(b.starts_at, b.ends_at, tz)} (local time)` : "To be confirmed"],
    ["Contact on the day", b.poc_name ?? ""]] as [string, string][]).filter(([, v]) => v);
  return (
    <Shell>
      <section className={card}>
        <div><p className="text-sm text-stone">{s.artist?.name}</p><h1 className="font-display text-[28px] font-medium leading-tight">{b.project}</h1></div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2.5 text-sm">
          {facts.map(([k, v]) => <div key={k} className="contents"><dt className="text-stone">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
          {b.poc_phone && <div className="contents"><dt className="text-stone">Their phone</dt><dd><a className="font-semibold underline" href={`tel:${b.poc_phone.replace(/[^\d+]/g, "")}`}>{b.poc_phone}</a></dd></div>}
        </dl>
      </section>
      {s.started && <>
        <section className={card}><h2 className={h2}>Photos and videos</h2><Uploader token={token} already={count ?? 0} /></section>
        <section className={card}><h2 className={h2}>How did it go?</h2><Feedback token={token} initial={fb} /></section>
      </>}
      {b.brief.trim() && <section className={card}><h2 className={h2}>Brief</h2><p className="whitespace-pre-wrap text-sm leading-relaxed">{b.brief}</p></section>}
      {!s.started && <p className="text-center text-sm text-stone">After the event, come back to this page to add your photos and feedback.</p>}
      {cfg.whatsapp && s.artist && !s.artist.whatsapp_ok && <section className={card}><h2 className={h2}>Prefer WhatsApp?</h2><WhatsAppConsent token={token} /></section>}
    </Shell>
  );
}
