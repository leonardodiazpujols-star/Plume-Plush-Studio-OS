import { requireProfile } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { levelFor } from "@/lib/permissions";
import { Badge, Card, Empty, type Tone } from "@/components/ui";
import { loadNotifySettings } from "@/lib/notify/config";
import { KIND_LABEL, missingFor } from "@/lib/notify/templates";
import { fmtDate } from "@/lib/format";
import { siteUrl, type Notification } from "@/lib/notify/run";
import { BriefEditor, CancelMessage, MessageButtons } from "./ArtistMessageControls";

const STATUS: Record<string, [string, Tone]> = { queued: ["Waiting to send", "warn"], sending: ["Sending", "warn"], sent: ["Sent", "good"], failed: ["Not sent", "bad"], skipped: ["Cancelled", "neutral"] };
const when = (d: string) => new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

type Row = {
  id: string; venue: string | null; starts_at: string | null; ends_at: string | null; timezone: string | null; poc_name: string | null; poc_phone: string | null; share_token: string;
  artists: { id: string; name: string; email: string | null } | null;
};

/** Job page card: the brief, and every message that went or will go to the artists on this job. */
export async function ArtistMessages({ jobId }: { jobId: string }) {
  const me = await requireProfile();
  if (levelFor(me, "planning") === "none") return null;
  const canEdit = levelFor(me, "planning") === "edit";
  const supabase = await createClient();
  const [{ data: bookings }, { data: brief }, cfg] = await Promise.all([
    supabase.from("bookings").select("id,venue,starts_at,ends_at,timezone,poc_name,poc_phone,share_token, artists(id,name,email)").eq("job_id", jobId).not("artist_id", "is", null).order("starts_at"),
    supabase.from("job_briefs").select("body").eq("job_id", jobId).maybeSingle(),
    loadNotifySettings(supabase),
  ]);
  const rows = (bookings ?? []) as unknown as Row[];
  const { data: sent } = rows.length
    ? await supabase.from("notifications").select("*").in("booking_id", rows.map((r) => r.id)).order("created_at")
    : { data: [] };
  const log = (sent ?? []) as Notification[];
  const text = brief?.body ?? "";

  return (
    <Card title="Messages to artists" aside={cfg.mode === "live" ? undefined : <Badge tone={cfg.mode === "test" ? "warn" : "neutral"}>{cfg.mode === "test" ? "Test mode: nothing reaches artists" : "Messages are switched off"}</Badge>}>
      <BriefEditor jobId={jobId} initial={text} canEdit={canEdit} />
      {rows.length === 0 ? <Empty>Book an artist and their messages will show here.</Empty> : (
        <ul className="flex flex-col gap-3">
          {rows.map((b) => {
            const mine = log.filter((n) => n.booking_id === b.id && n.artist_id === b.artists?.id);
            const past = !!b.starts_at && new Date(b.starts_at) < new Date();
            const gaps = past ? [] : missingFor("artist_reminder", { ...b, brief: text });
            if (!past && !text.trim()) gaps.unshift("brief");
            if (!b.artists?.email) gaps.unshift("artist's email address");
            return (
              <li key={b.id} className="flex flex-col gap-3 rounded-xl border border-line p-4 text-sm">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-semibold">{b.artists?.name}</span>
                  <span className="flex-1 text-stone">{fmtDate(b.starts_at)}{b.venue ? ` · ${b.venue}` : ""}</span>
                  <MessageButtons bookingId={b.id} past={past} canEdit={canEdit} link={`${siteUrl()}/share/${b.share_token}`} artist={b.artists?.name ?? "the artist"}
                    off={cfg.mode === "off"} already={mine.filter((n) => n.status === "sent" && !n.is_test).map((n) => n.kind)} />
                </div>
                {gaps.length > 0 && <p className="text-xs text-onyx-dark">Still needed for the messages: {gaps.join(", ")}.</p>}
                {mine.length > 0 && (
                  <ul className="flex flex-col gap-1.5 border-t border-line pt-3 text-xs">
                    {mine.map((n) => {
                      const [l, tone] = STATUS[n.status] ?? [n.status, "neutral" as Tone];
                      return (
                        <li key={n.id} className="flex flex-wrap items-center gap-2">
                          <Badge tone={tone}>{l}{n.is_test ? " (test)" : ""}</Badge>
                          <span>{KIND_LABEL[n.kind]} by {n.channel === "email" ? "email" : "WhatsApp"}</span>
                          <span className="flex-1 text-stone">{n.status === "sent" ? `${when(n.sent_at!)} to ${n.sent_to}` : n.waiting_for ? `Waiting for: ${n.waiting_for}` : n.status === "queued" ? `Goes around ${when(n.scheduled_for)}` : n.error ?? ""}</span>
                          {canEdit && n.status === "queued" && <CancelMessage id={n.id} />}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
