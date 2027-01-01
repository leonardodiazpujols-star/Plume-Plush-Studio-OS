import { fmtDate, money } from "@/lib/format";
import { venueDate, venueHours } from "@/lib/tz";

export type ArtistKind = "artist_confirmed" | "artist_reminder" | "artist_followup" | "artist_paid";
export const KIND_LABEL: Record<string, string> = {
  artist_confirmed: "Booking confirmation", artist_reminder: "Reminder before the event",
  artist_followup: "Feedback and photos", artist_paid: "Payment sent", document: "Quote or invoice",
};

export type BookingInfo = {
  artistName: string; project: string; client: string; craft: string; venue: string | null; city: string | null;
  starts_at: string | null; ends_at: string | null; timezone: string | null;
  poc_name: string | null; poc_phone: string | null; brief: string; link: string;
};
export type PaymentInfo = { artistName: string; amount: number; currency: string; paid_on: string; what: string };

export type Message = { subject: string; lines: string[]; facts: [string, string][]; button?: { label: string; url: string }; after: string[]; waTemplate: string; waParams: string[] };

const first = (n: string) => n.trim().split(/\s+/)[0] || n;
const place = (b: BookingInfo) => [b.venue, b.city].filter(Boolean).join(", ");
/** WhatsApp variables can't contain line breaks, tabs or long runs of spaces. */
const flat = (s: string) => s.replace(/\s+/g, " ").trim();

/** Dates added without a time are stored as 12:00 UTC with no end. That isn't a real start time, so never tell an artist it is. */
export const timeUnset = (b: Pick<BookingInfo, "starts_at" | "ends_at">) => !b.ends_at && !!b.starts_at && new Date(b.starts_at).toISOString().slice(11, 16) === "12:00";

/** What still has to be filled in before a booking message makes sense to the artist. */
export function missingFor(kind: ArtistKind, b: Pick<BookingInfo, "venue" | "starts_at" | "ends_at" | "timezone" | "poc_name" | "poc_phone" | "brief">): string[] {
  const m: string[] = [];
  if (!b.venue) m.push("venue");
  if (!b.starts_at) m.push("date and time");
  else if (kind !== "artist_followup" && timeUnset(b)) m.push("start and end time");
  if (!b.timezone) m.push("venue time zone");
  if (kind === "artist_confirmed" && !b.brief.trim()) m.push("brief");
  if (kind === "artist_reminder") {
    if (!b.poc_name) m.push("contact on the day");
    if (!b.poc_phone) m.push("contact's phone");
  }
  return m;
}

export function bookingMessage(kind: Exclude<ArtistKind, "artist_paid">, b: BookingInfo): Message {
  const tz = b.timezone || "Europe/London";
  const date = b.starts_at ? venueDate(b.starts_at, tz) : "Date to be confirmed";
  const hours = b.starts_at && !timeUnset(b) ? `${venueHours(b.starts_at, b.ends_at, tz)} (local time)` : "To be confirmed";
  const poc = [b.poc_name, b.poc_phone].filter(Boolean).join(", ");
  const facts = ([["Project", b.project], ["Client", b.client], ["Craft", b.craft], ["Venue", place(b)], ["Date", date], ["Time", hours], ["Contact on the day", poc]] as [string, string][])
    .filter(([, v]) => v);
  const wa = [first(b.artistName), b.project, place(b) || "venue to be confirmed", date].map(flat);
  const hi = `Hi ${first(b.artistName)},`;
  if (kind === "artist_confirmed") return {
    subject: `Booking confirmed: ${b.project}, ${date}`,
    lines: [hi, "Your booking with Plume & Plush is confirmed. Here are the details."],
    facts, button: { label: "See the details and brief", url: b.link },
    after: [...(b.brief.trim() ? [`Brief\n${b.brief.trim()}`] : []), "We will send you a reminder before the event. If anything looks wrong, just reply to this email."],
    waTemplate: "pp_booking_confirmed", waParams: [...wa, flat(hours), b.link],
  };
  if (kind === "artist_reminder") return {
    subject: `Reminder: ${b.project}, ${date}`,
    lines: [hi, `A reminder of your event at ${place(b)}. On arrival, please ask for ${b.poc_name ?? "the store contact"}${b.poc_phone ? ` (${b.poc_phone})` : ""}.`],
    facts, button: { label: "See the details and brief", url: b.link },
    after: ["If you can no longer make it, please reply as soon as you can."],
    waTemplate: "pp_event_reminder", waParams: [...wa, flat(hours), flat(poc || "to be confirmed"), b.link],
  };
  return {
    subject: `How did it go? ${b.project}, ${date}`,
    lines: [hi, `Thank you for your work at ${place(b)}. Could you tell us how it went and share your photos and videos of the event? It takes two minutes and you don't need an account.`],
    facts: [], button: { label: "Give feedback and add photos", url: b.link },
    after: ["Please use this link for this event only, so we know which event the photos belong to."],
    waTemplate: "pp_event_followup", waParams: [wa[0], wa[1], wa[2], b.link],
  };
}

export function paidMessage(p: PaymentInfo): Message {
  const amount = money(p.amount, p.currency);
  return {
    subject: `Payment sent: ${amount}`,
    lines: [`Hi ${first(p.artistName)},`, `We have sent your payment of ${amount}.`],
    facts: [["For", p.what], ["Amount", amount], ["Sent on", fmtDate(p.paid_on, "long")]],
    after: ["Bank transfers can take a few working days to arrive. If it hasn't reached you by then, just reply to this email."],
    waTemplate: "pp_payment_sent", waParams: [first(p.artistName), flat(amount), flat(p.what), fmtDate(p.paid_on, "long")],
  };
}

export function documentMessage(d: { kind: string; number: string; title: string; total: string; payBy: string | null; validUntil: string | null; contact: string; }): { subject: string; body: string } {
  const title = d.title ? ` for ${d.title}` : "";
  const when = d.payBy ? ` Payment is due by ${fmtDate(d.payBy, "long")}.` : d.validUntil ? ` It is valid until ${fmtDate(d.validUntil, "long")}.` : "";
  return {
    subject: `${d.kind} ${d.number}${d.title ? ` · ${d.title}` : ""} · Plume & Plush`,
    body: `Dear ${d.contact || "team"},\n\nPlease find attached ${d.kind.toLowerCase()} ${d.number}${title}, for a total of ${d.total}.${when}\n\nIf you have any questions, just reply to this email.\n\nKind regards,\nPlume & Plush`,
  };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const para = (s: string) => `<p style="margin:0 0 16px;line-height:1.6">${esc(s).replace(/\n/g, "<br>")}</p>`;

function frame(inner: string) {
  return `<!doctype html><html lang="en-GB"><body style="margin:0;background:#F7F2EC;padding:24px 12px;font-family:Montserrat,Helvetica,Arial,sans-serif;font-size:15px;color:#2C2C2C">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;padding:32px">
<div style="font-family:'Playfair Display',Georgia,serif;font-size:24px;letter-spacing:.04em;margin:0 0 24px">Plume &amp; Plush</div>
${inner}</div></body></html>`;
}

export function toEmail(m: Message): { html: string; text: string } {
  const facts = m.facts.length ? `<table role="presentation" style="width:100%;border-collapse:collapse;margin:0 0 20px">${m.facts.map(([k, v]) =>
    `<tr><td style="padding:8px 12px 8px 0;border-bottom:1px solid #EADFD6;color:#6B6461;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:8px 0;border-bottom:1px solid #EADFD6;font-weight:600">${esc(v)}</td></tr>`).join("")}</table>` : "";
  const button = m.button ? `<p style="margin:0 0 24px"><a href="${esc(m.button.url)}" style="display:inline-block;background:#2C2C2C;color:#F7F2EC;text-decoration:none;border-radius:999px;padding:13px 24px;font-weight:600">${esc(m.button.label)}</a></p>` : "";
  const text = [...m.lines, m.facts.map(([k, v]) => `${k}: ${v}`).join("\n"), m.button ? `${m.button.label}: ${m.button.url}` : "", ...m.after, "Plume & Plush"].filter(Boolean).join("\n\n");
  return { html: frame(m.lines.map(para).join("") + facts + button + m.after.map(para).join("") + para("Plume & Plush")), text };
}

export function plainEmail(body: string): { html: string; text: string } {
  return { html: frame(body.trim().split(/\n{2,}/).map(para).join("")), text: body };
}
