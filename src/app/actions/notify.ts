"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/session";
import { hasFlag, levelFor } from "@/lib/permissions";
import { DOC_LABEL, money } from "@/lib/format";
import { renderDocument } from "@/lib/document-pdf";
import { setDocumentStatus } from "@/app/actions/documents";
import { EMAIL_RE, loadNotifySettings, parseEmails, type NotifySettings } from "@/lib/notify/config";
import { bookingMessage, documentMessage, missingFor, plainEmail, toEmail, type ArtistKind } from "@/lib/notify/templates";
import { loadBooking, runNotifications, type Notification } from "@/lib/notify/run";
import { emailReady, sendEmail, whatsappReady } from "@/lib/notify/transport";

type R = { error?: string; note?: string };
type BookingKind = Exclude<ArtistKind, "artist_paid">;
const BOOKING_KINDS: BookingKind[] = ["artist_confirmed", "artist_reminder", "artist_followup"];

export async function saveBrief(jobId: string, body: string): Promise<R> {
  await requireProfile();
  const supabase = await createClient();
  const { error } = await supabase.from("job_briefs").upsert({ job_id: jobId, body, updated_at: new Date().toISOString() });
  if (error) return { error: error.message.includes("row-level") ? "You don't have permission to change this." : error.message };
  revalidatePath(`/pipeline/${jobId}`);
  return {};
}

export async function previewArtistMessage(bookingId: string, kind: BookingKind): Promise<{ error?: string; subject?: string; html?: string; to?: string; missing?: string[] }> {
  const me = await requireProfile();
  if (levelFor(me, "planning") === "none" || !BOOKING_KINDS.includes(kind)) return { error: "You don't have access to this." };
  const b = await loadBooking(await createClient(), bookingId);
  if (!b) return { error: "Booking not found" };
  const m = bookingMessage(kind, b.info);
  return { subject: m.subject, html: toEmail(m).html, to: b.artist?.email ?? undefined, missing: missingFor(kind, b.info) };
}

/** Sends one artist message now, whether or not it went before. */
export async function sendArtistMessage(bookingId: string, kind: BookingKind): Promise<R> {
  const me = await requireProfile();
  if (levelFor(me, "planning") !== "edit" || !BOOKING_KINDS.includes(kind)) return { error: "You don't have permission to message artists." };
  const supabase = await createClient();
  const cfg = await loadNotifySettings(supabase);
  if (cfg.mode === "off") return { error: "Messages are switched off. Turn them on in Settings › Messages." };
  if (!emailReady()) return { error: "The email account isn't connected yet." };
  const b = await loadBooking(supabase, bookingId);
  if (!b?.artist) return { error: "Book an artist first." };
  const missing = missingFor(kind, b.info);
  if (missing.length) return { error: `Fill in first: ${missing.join(", ")}.` };
  if (cfg.mode === "live" && !EMAIL_RE.test(b.artist.email ?? "")) return { error: `${b.artist.name} has no email address. Add it on their profile.` };

  const db = createAdminClient();
  const test = cfg.mode === "test";
  // Replaces the automatic one if it is still waiting, so the artist doesn't get two
  const { data: waiting } = await db.from("notifications").update({ scheduled_for: new Date().toISOString(), attempts: 0 })
    .eq("booking_id", bookingId).eq("artist_id", b.artist.id).eq("kind", kind).eq("is_test", test).eq("status", "queued").select("id");
  let ids = (waiting ?? []).map((x) => x.id as string);
  if (!ids.length) {
    const channels = ["email", ...(cfg.whatsapp && b.artist.whatsapp_ok && b.artist.phone ? ["whatsapp"] : [])];
    const base = { kind, is_test: test, booking_id: bookingId, artist_id: b.artist.id, created_by: me.id };
    const key = `${test ? "test:" : ""}${kind}:${bookingId}:${b.artist.id}`;
    // The first one takes the automatic message's key; a repeat has none. An early reminder doesn't replace the automatic one.
    const early = kind === "artist_reminder" && !!b.starts_at && Date.parse(b.starts_at) - Date.now() > cfg.reminder_hours * 3600000;
    const { data: first } = early ? { data: [] } : await db.from("notifications").upsert(channels.map((channel) => ({ ...base, channel, dedupe_key: `${key}:${channel}` })), { onConflict: "dedupe_key", ignoreDuplicates: true }).select("id,channel");
    const done = new Set((first ?? []).map((x) => x.channel));
    const rest = channels.filter((c) => !done.has(c));
    const { data: again, error } = rest.length ? await db.from("notifications").insert(rest.map((channel) => ({ ...base, channel }))).select("id") : { data: [], error: null };
    if (error) return { error: error.message };
    ids = [...(first ?? []), ...(again ?? [])].map((x) => x.id as string);
  }
  await runNotifications(db, ids);
  const { data: res } = await db.from("notifications").select("status,error,waiting_for,channel").in("id", ids);
  revalidatePath("/", "layout");
  const bad = (res ?? []).find((x) => x.status !== "sent");
  if (bad) return { error: `${bad.channel === "email" ? "Email" : "WhatsApp"} not sent: ${bad.error ?? (bad.waiting_for ? `waiting for ${bad.waiting_for}` : "try again in a moment")}` };
  return { note: test ? `Test sent to ${cfg.test_email}, not to the artist.` : `Sent to ${b.artist.name}.` };
}

/** Stops a message that is still waiting to go. */
export async function cancelNotification(id: string): Promise<R> {
  const me = await requireProfile();
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("id,kind").eq("id", id).maybeSingle();
  const n = data as Pick<Notification, "id" | "kind"> | null;
  if (!n || levelFor(me, n.kind === "artist_paid" ? "payments" : "planning") !== "edit") return { error: "You don't have permission to change this." };
  const { data: hit } = await createAdminClient().from("notifications").update({ status: "skipped", waiting_for: null, error: "Cancelled by a person" }).eq("id", id).eq("status", "queued").select("id");
  revalidatePath("/", "layout");
  return hit?.length ? {} : { error: "It has already gone." };
}

export type DocDraft = { to: string; cc: string; subject: string; body: string; mode: NotifySettings["mode"]; testEmail: string; ready: boolean; from: string; contacts: { name: string; email: string }[]; lastSent: string | null };

export async function draftDocumentEmail(id: string): Promise<{ error?: string; draft?: DocDraft }> {
  const me = await requireProfile();
  if (levelFor(me, "docs") !== "edit" || !hasFlag(me, "send")) return { error: "You don't have permission to send documents." };
  const supabase = await createClient();
  const { data: d } = await supabase.from("documents").select("*").eq("id", id).maybeSingle();
  if (!d) return { error: "Not found" };
  const [{ data: t }, { data: contacts }, cfg, { data: last }] = await Promise.all([
    supabase.from("document_totals").select("total").eq("document_id", id).maybeSingle(),
    d.billing_entity_id ? supabase.from("contacts").select("name,email,is_billing").eq("billing_entity_id", d.billing_entity_id).eq("active", true).order("is_billing", { ascending: false }) : Promise.resolve({ data: [] }),
    loadNotifySettings(supabase),
    supabase.from("notifications").select("sent_at,sent_to").eq("document_id", id).eq("status", "sent").eq("is_test", false).order("sent_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const people = ((contacts ?? []) as { name: string; email: string | null; is_billing: boolean }[]).filter((c) => c.email);
  const billing = people.filter((c) => c.is_billing);
  const m = documentMessage({ kind: DOC_LABEL[d.doc_type], number: d.number ?? "", title: d.title, total: money(t?.total, d.currency), payBy: d.doc_type === "invoice" ? d.pay_by : null, validUntil: d.doc_type === "quote" ? d.valid_until : null, contact: d.attention || (billing.length === 1 ? billing[0].name : "") });
  return { draft: {
    ...m, to: billing.map((c) => c.email).join(", "), cc: cfg.cc_documents, mode: cfg.mode, testEmail: cfg.test_email, ready: emailReady(), from: process.env.SMTP_FROM || process.env.SMTP_USER || "",
    contacts: people.map((c) => ({ name: c.name, email: c.email! })), lastSent: last ? `${last.sent_to} on ${new Date(last.sent_at).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}` : null,
  } };
}

export async function emailDocument(id: string, input: { to: string; cc: string; subject: string; body: string }): Promise<R> {
  const me = await requireProfile();
  if (levelFor(me, "docs") !== "edit" || !hasFlag(me, "send")) return { error: "You don't have permission to send documents." };
  const supabase = await createClient();
  const cfg = await loadNotifySettings(supabase);
  if (cfg.mode === "off") return { error: "Messages are switched off. Turn them on in Settings › Messages." };
  const to = parseEmails(input.to), cc = parseEmails(input.cc);
  if (!to?.length) return { error: "Enter a valid email address in To." };
  if (!cc) return { error: "One of the CC addresses looks wrong." };
  if (!input.subject.trim() || !input.body.trim()) return { error: "Add a subject and a message." };
  const test = cfg.mode === "test";
  if (test && !EMAIL_RE.test(cfg.test_email)) return { error: "Add a test address in Settings › Messages." };
  const r = await renderDocument(supabase, id);
  if (!r) return { error: "Not found" };
  if (r.doc.status === "void") return { error: "This document is void." };
  if (!r.doc.billing_entity_id) return { error: "Choose the client first." };

  const { html, text } = plainEmail(input.body);
  const db = createAdminClient();
  const row = { kind: "document", channel: "email", is_test: test, document_id: id, created_by: me.id, sent_to: test ? cfg.test_email : to.join(", "), cc: test ? null : cc.join(", "), subject: input.subject, body: text };
  try {
    const sentId = await sendEmail({
      to: test ? [cfg.test_email] : to, cc: test ? undefined : cc, replyTo: cfg.reply_to, subject: (test ? "[TEST] " : "") + input.subject, html, text,
      attachments: [{ filename: r.fileName, content: r.pdf, contentType: "application/pdf" }],
    });
    await db.from("notifications").insert({ ...row, status: "sent", sent_at: new Date().toISOString(), provider_id: sentId });
  } catch (e) {
    await db.from("notifications").insert({ ...row, status: "failed", error: (e as Error).message.slice(0, 500) });
    return { error: `Not sent: ${(e as Error).message}` };
  }
  if (test) { revalidatePath(`/documents/${id}`); return { note: `Test sent to ${cfg.test_email}, not to the client. The document is still ${r.doc.status === "draft" ? "a draft" : "unchanged"}.` }; }
  if (r.doc.status === "draft") {
    const s = await setDocumentStatus(id, "sent");
    if (s.error) return { note: `Sent, but it couldn't be marked as sent: ${s.error}` };
  }
  revalidatePath(`/documents/${id}`);
  return { note: `Sent to ${to.join(", ")}${cc.length ? `, CC ${cc.join(", ")}` : ""}.` };
}

export async function saveNotifySettings(v: NotifySettings): Promise<R> {
  const me = await requireProfile();
  if (!me.is_super_admin) return { error: "Only a super admin can change message settings." };
  for (const [k, label] of [["test_email", "Test email"], ["reply_to", "Replies go to"]] as const)
    if (v[k] && !EMAIL_RE.test(v[k])) return { error: `${label}: that address looks wrong.` };
  if (!parseEmails(v.cc_documents)) return { error: "One of the CC addresses looks wrong." };
  if (v.mode === "test" && !v.test_email) return { error: "Add a test email address first." };
  if (v.mode !== "off" && !emailReady()) return { error: "Connect the email account before switching messages on." };
  if (v.whatsapp && !whatsappReady()) return { error: "WhatsApp isn't connected yet." };
  if (!(v.reminder_hours >= 1 && v.reminder_hours <= 336) || !(v.followup_hours >= 0 && v.followup_hours <= 120)) return { error: "Check the hours." };
  const supabase = await createClient();
  const { error } = await supabase.from("app_settings").upsert({ key: "notifications", value: v });
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return {};
}

export async function sendTestEmail(): Promise<R> {
  const me = await requireProfile();
  if (!me.is_super_admin) return { error: "Only a super admin can do this." };
  try {
    await sendEmail({ to: [me.email], subject: "Studio OS: email is connected", ...plainEmail("This is a test from Studio OS.\n\nIf you can read it, the email account is connected and ready.") });
    return { note: `Sent to ${me.email}.` };
  } catch (e) { return { error: (e as Error).message }; }
}

export async function photoLinks(paths: string[], download?: string): Promise<Record<string, string>> {
  await requireProfile();
  const supabase = await createClient();
  const { data } = await supabase.storage.from("event-photos").createSignedUrls(paths.slice(0, 200), 3600, download ? { download } : undefined);
  return Object.fromEntries((data ?? []).filter((x) => x.signedUrl).map((x) => [x.path!, x.signedUrl as string]));
}

export async function deletePhoto(id: string): Promise<R> {
  const me = await requireProfile();
  if (levelFor(me, "planning") !== "edit" || !hasFlag(me, "del")) return { error: "You don't have permission to delete photos." };
  const supabase = await createClient();
  const { data: p } = await supabase.from("event_photos").delete().eq("id", id).select("path,thumb_path").maybeSingle();
  if (!p) return { error: "Not found" };
  await supabase.storage.from("event-photos").remove([p.path, p.thumb_path].filter(Boolean) as string[]);
  revalidatePath("/photos");
  return {};
}
