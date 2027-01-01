"use client";

import { useState, useTransition } from "react";
import { saveNotifySettings, sendTestEmail } from "@/app/actions/notify";
import { inputCls, labelCls } from "@/components/RecordForm";
import { btn } from "@/components/ui";
import type { NotifySettings } from "@/lib/notify/config";

const MODES = [
  ["off", "Off", "Nothing is sent."],
  ["test", "Test", "Everything goes to the test address below. Artists and clients get nothing."],
  ["live", "Live", "Artists and clients get real messages."],
] as const;

export function NotifySettingsForm({ initial, canEdit, emailReady, whatsappReady }: { initial: NotifySettings; canEdit: boolean; emailReady: boolean; whatsappReady: boolean }) {
  const [v, setV] = useState(initial);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [pending, start] = useTransition();
  const text = (k: "test_email" | "test_phone" | "cc_documents" | "reply_to", label: string, hint: string) => (
    <div className="flex flex-col gap-2"><label htmlFor={k} className={labelCls}>{label}</label>
      <input id={k} className={inputCls} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value.trim() === "" ? "" : e.target.value })} /><span className="text-xs text-stone">{hint}</span></div>
  );
  const num = (k: "reminder_hours" | "followup_hours", label: string) => (
    <div className="flex flex-col gap-2"><label htmlFor={k} className={labelCls}>{label}</label>
      <input id={k} type="number" className={inputCls} value={v[k]} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })} /></div>
  );
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (v.mode === "live" && initial.mode !== "live" && !confirm("Switch to live? From now on, booking an artist sends them a real message.")) return;
    start(async () => { const r = await saveNotifySettings({ ...v, test_email: v.test_email.trim(), reply_to: v.reply_to.trim() }); setMsg(r.error ? { text: r.error, bad: true } : { text: "Saved" }); });
  };
  return (
    <form className="flex flex-col gap-5" onSubmit={save}>
      <fieldset disabled={!canEdit || pending} className="flex flex-col gap-5">
        <div role="radiogroup" aria-label="Sending" className="grid gap-3 sm:grid-cols-3">
          {MODES.map(([k, l, hint]) => (
            <label key={k} className={`flex gap-3 rounded-xl border p-4 text-sm ${v.mode === k ? "border-charcoal" : "border-line"}`}>
              <input type="radio" name="mode" className="mt-0.5 h-[18px] w-[18px] flex-none accent-onyx-dark" checked={v.mode === k} disabled={k !== "off" && !emailReady} onChange={() => setV({ ...v, mode: k })} />
              <span><span className="font-semibold">{l}</span><br /><span className="text-xs text-stone">{hint}</span></span>
            </label>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {text("test_email", "Test email", "Where test messages go")}
          {text("test_phone", "Test WhatsApp number", "With country code")}
          {text("cc_documents", "CC on quotes and invoices", "Filled in on every email to a client. Separate several with commas")}
          {text("reply_to", "Replies go to", "Leave empty to use the sending address")}
          {num("reminder_hours", "Remind artists (hours before)")}
          {num("followup_hours", "Ask for feedback (hours after)")}
        </div>
        <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" className="h-[18px] w-[18px] accent-onyx-dark" checked={v.artist_paid} onChange={(e) => setV({ ...v, artist_paid: e.target.checked })} />Tell artists when their payment is marked as paid (30 minutes later, so you can undo)</label>
        <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" className="h-[18px] w-[18px] accent-onyx-dark" disabled={!whatsappReady} checked={v.whatsapp} onChange={(e) => setV({ ...v, whatsapp: e.target.checked })} />Also send by WhatsApp to artists who agreed to it</label>
      </fieldset>
      {canEdit ? (
        <div className="flex flex-wrap items-center gap-3">
          <button className={btn.primary} disabled={pending}>Save</button>
          <button type="button" className={btn.ghost} disabled={pending || !emailReady} onClick={() => start(async () => { const r = await sendTestEmail(); setMsg(r.error ? { text: r.error, bad: true } : { text: r.note ?? "Sent" }); })}>Send me a test email</button>
          {msg && <span role={msg.bad ? "alert" : "status"} className={`text-sm ${msg.bad ? "text-onyx-dark" : "text-stone"}`}>{msg.text}</span>}
        </div>
      ) : <p className="text-sm text-stone">Only a super admin can change these.</p>}
    </form>
  );
}
