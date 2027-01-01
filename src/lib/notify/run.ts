import type { SupabaseClient } from "@supabase/supabase-js";
import { entityLabels } from "@/lib/clients";
import { loadNotifySettings, waNumber, EMAIL_RE } from "./config";
import { bookingMessage, missingFor, paidMessage, toEmail, type ArtistKind, type BookingInfo, type Message } from "./templates";
import { SendError, emailReady, sendEmail, sendWhatsApp, whatsappReady } from "./transport";

export type Notification = {
  id: string; kind: ArtistKind | "document"; channel: "email" | "whatsapp"; is_test: boolean; booking_id: string | null;
  payment_id: string | null; document_id: string | null; artist_id: string | null; status: string; scheduled_for: string; waiting_for: string | null;
  attempts: number; sent_to: string | null; cc: string | null; subject: string | null; error: string | null; sent_at: string | null; created_at: string;
};

export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || "https://plume-plush-studio-os.vercel.app").replace(/\/$/, "");

type Artist = { id: string; name: string; email: string | null; phone: string | null; whatsapp_ok: boolean };
export type LoadedBooking = { info: BookingInfo; artist: Artist | null; starts_at: string | null };

/** Everything a message about a booking shows, read fresh so late changes are included. */
export async function loadBooking(db: SupabaseClient, id: string): Promise<LoadedBooking | null> {
  const { data: b } = await db.from("bookings").select("*").eq("id", id).maybeSingle();
  if (!b) return null;
  const [{ data: job }, { data: brief }, { data: artist }, { data: skill }, { label }] = await Promise.all([
    db.from("jobs").select("title,billing_entity_id").eq("id", b.job_id).single(),
    db.from("job_briefs").select("body").eq("job_id", b.job_id).maybeSingle(),
    b.artist_id ? db.from("artists").select("id,name,email,phone,whatsapp_ok").eq("id", b.artist_id).single() : Promise.resolve({ data: null }),
    b.skill_id ? db.from("skills").select("name").eq("id", b.skill_id).single() : Promise.resolve({ data: null }),
    entityLabels(db),
  ]);
  return {
    artist: artist as Artist | null, starts_at: b.starts_at,
    info: {
      artistName: artist?.name ?? "", project: job?.title ?? "", client: job?.billing_entity_id ? label[job.billing_entity_id] ?? "" : "", craft: skill?.name ?? "",
      venue: b.venue, city: b.city, starts_at: b.starts_at, ends_at: b.ends_at, timezone: b.timezone, poc_name: b.poc_name, poc_phone: b.poc_phone,
      brief: brief?.body ?? "", link: `${siteUrl()}/share/${b.share_token}`,
    },
  };
}

type Built = { message: Message; artist: Artist } | { wait: string } | { skip: string };

async function build(db: SupabaseClient, n: Notification): Promise<Built> {
  if (n.kind === "artist_paid") {
    const { data: p } = await db.from("artist_payments").select("amount,currency,paid_on,notes,artist_id, bookings(jobs(title)), artists(id,name,email,phone,whatsapp_ok)").eq("id", n.payment_id ?? "").maybeSingle();
    const pay = p as unknown as { amount: number; currency: string; paid_on: string | null; notes: string; artist_id: string; bookings: { jobs: { title: string } | null } | null; artists: Artist } | null;
    if (!pay?.paid_on || pay.artist_id !== n.artist_id) return { skip: "Payment was no longer marked as paid" };
    return { artist: pay.artists, message: paidMessage({ artistName: pay.artists.name, amount: Number(pay.amount), currency: pay.currency, paid_on: pay.paid_on, what: pay.bookings?.jobs?.title || pay.notes || "Your work with us" }) };
  }
  if (n.kind === "document") return { skip: "Documents are sent from their own page" };
  const b = n.booking_id ? await loadBooking(db, n.booking_id) : null;
  if (!b) return { skip: "The booking was deleted" };
  if (!b.artist || b.artist.id !== n.artist_id) return { skip: "The artist on this booking changed" };
  if (n.kind !== "artist_followup" && b.starts_at && new Date(b.starts_at) < new Date()) return { skip: "The event had already started" };
  const missing = missingFor(n.kind, b.info);
  if (missing.length) return { wait: missing.join(", ") };
  return { artist: b.artist, message: bookingMessage(n.kind, b.info) };
}

/** Sends what is due. Takes the service-role client: only call it from the server after checking who is asking. */
export async function runNotifications(db: SupabaseClient, ids?: string[]) {
  const cfg = await loadNotifySettings(db);
  const out = { sent: 0, waiting: 0, skipped: 0, failed: 0 };
  if (cfg.mode === "off" || (!emailReady() && !whatsappReady())) return out;
  const { data, error } = await db.rpc("claim_notifications", { p_limit: 15, p_ids: ids ?? null });
  if (error) throw new Error(error.message);
  for (const n of (data ?? []) as Notification[]) {
    const set = (v: Record<string, unknown>) => db.from("notifications").update(v).eq("id", n.id);
    try {
      if (n.channel === "email" ? !emailReady() : !whatsappReady()) { await set({ status: "queued", waiting_for: n.channel === "email" ? "the email account to be connected" : "WhatsApp to be connected" }); out.waiting++; continue; }
      const r = await build(db, n);
      if ("skip" in r) { await set({ status: "skipped", error: r.skip, waiting_for: null, dedupe_key: null }); out.skipped++; continue; }
      if ("wait" in r) { await set({ status: "queued", waiting_for: r.wait }); out.waiting++; continue; }
      const { html, text } = toEmail(r.message);
      let to: string | null, sentId: string;
      if (n.channel === "email") {
        to = n.is_test ? cfg.test_email : (r.artist.email ?? "").trim();
        if (!EMAIL_RE.test(to)) { await set({ status: "queued", waiting_for: n.is_test ? "test email address in Settings" : "artist's email address" }); out.waiting++; continue; }
        sentId = await sendEmail({ to: [to], replyTo: cfg.reply_to, subject: (n.is_test ? "[TEST] " : "") + r.message.subject, html, text });
      } else {
        if (!n.is_test && !r.artist.whatsapp_ok) { await set({ status: "skipped", error: "The artist hasn't agreed to WhatsApp messages", dedupe_key: null }); out.skipped++; continue; }
        to = waNumber(n.is_test ? cfg.test_phone : r.artist.phone);
        if (!to) { await set({ status: "queued", waiting_for: n.is_test ? "test phone number in Settings" : "artist's phone with country code" }); out.waiting++; continue; }
        sentId = await sendWhatsApp(to, r.message.waTemplate, r.message.waParams);
      }
      await set({ status: "sent", sent_at: new Date().toISOString(), sent_to: to, subject: r.message.subject, body: text, provider_id: sentId, waiting_for: null, error: null });
      out.sent++;
    } catch (e) {
      const retry = e instanceof SendError && e.retry && n.attempts < 5;
      await set({ status: retry ? "queued" : "failed", attempts: n.attempts + 1, error: (e as Error).message.slice(0, 500), ...(retry ? { scheduled_for: new Date(Date.now() + 15 * 60000 * (n.attempts + 1)).toISOString() } : {}) });
      out.failed++;
    }
  }
  return out;
}
