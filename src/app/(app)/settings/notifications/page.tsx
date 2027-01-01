import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, Table } from "@/components/ui";
import { loadNotifySettings } from "@/lib/notify/config";
import { KIND_LABEL } from "@/lib/notify/templates";
import { emailReady, senderAddress, whatsappReady } from "@/lib/notify/transport";
import type { Notification } from "@/lib/notify/run";
import { NotifySettingsForm } from "./NotifySettingsForm";

export default async function NotificationSettings() {
  const { profile } = await requireArea("settings");
  const supabase = await createClient();
  const [cfg, { data: artists }, { data: log }] = await Promise.all([
    loadNotifySettings(supabase),
    supabase.from("artists").select("email,whatsapp_ok").eq("active", true),
    supabase.from("notifications").select("*, artists(name), documents(number)").order("created_at", { ascending: false }).limit(50),
  ]);
  const all = artists ?? [];
  const noEmail = all.filter((a) => !a.email).length;
  const rows = (log ?? []) as unknown as (Notification & { artists: { name: string } | null; documents: { number: string } | null })[];
  return (
    <>
      <Card title="Connections">
        <ul className="flex flex-col gap-2 text-sm">
          <li className="flex flex-wrap items-center gap-3"><Badge tone={emailReady() ? "good" : "warn"}>{emailReady() ? "Connected" : "Not connected"}</Badge> Email{emailReady() ? `, sending from ${senderAddress()}` : ""}</li>
          <li className="flex flex-wrap items-center gap-3"><Badge tone={whatsappReady() ? "good" : "warn"}>{whatsappReady() ? "Connected" : "Not connected"}</Badge> WhatsApp Business</li>
        </ul>
        <p className="text-sm text-stone">{noEmail > 0 ? `${noEmail} of ${all.length} active artists have no email address, so they can't be emailed.` : "Every active artist has an email address."} {all.filter((a) => a.whatsapp_ok).length} agreed to WhatsApp messages.</p>
      </Card>
      <Card title="Messages">
        <NotifySettingsForm initial={cfg} canEdit={profile.is_super_admin} emailReady={emailReady()} whatsappReady={whatsappReady()} />
      </Card>
      <Card title="Latest messages">
        {rows.length === 0 ? <Empty>Nothing sent yet.</Empty> : (
          <Table head={["Created", "Message", "For", "Result"]}>
            {rows.map((n) => (
              <tr key={n.id}>
                <td>{new Date(n.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" })}</td>
                <td>{KIND_LABEL[n.kind]} · {n.channel === "email" ? "email" : "WhatsApp"}{n.is_test ? " (test)" : ""}</td>
                <td>{n.artists?.name ?? n.documents?.number ?? "—"}</td>
                <td>{n.status === "sent" ? `Sent to ${n.sent_to}` : n.waiting_for ? `Waiting for: ${n.waiting_for}` : n.status === "queued" ? "Waiting to send" : n.error ?? n.status}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
