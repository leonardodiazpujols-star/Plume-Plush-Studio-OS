"use client";

import { useRef, useState, useTransition } from "react";
import { draftDocumentEmail, emailDocument, type DocDraft } from "@/app/actions/notify";
import { inputCls, labelCls } from "@/components/RecordForm";
import { btn } from "@/components/ui";

/** "Email to client": check the address, CC and wording, then send with the PDF attached. */
export function EmailDocument({ id, disabled, onSent }: { id: string; disabled: boolean; onSent: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const [d, setD] = useState<DocDraft | null>(null);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [pending, start] = useTransition();
  const open = () => { setD(null); setMsg(null); dlg.current?.showModal(); start(async () => { const r = await draftDocumentEmail(id); if (r.draft) setD(r.draft); else setMsg({ text: r.error ?? "Something went wrong", bad: true }); }); };
  const send = () => start(async () => {
    const r = await emailDocument(id, d!);
    setMsg(r.error ? { text: r.error, bad: true } : { text: r.note ?? "Sent" });
    if (!r.error && d!.mode === "live") onSent();
  });
  const done = !!msg && !msg.bad;
  const blocked = !!d && (d.mode === "off" || !d.ready);
  const f = (k: "to" | "cc" | "subject", label: string, hint?: string) => (
    <div className="flex flex-col gap-2"><label htmlFor={`e-${k}`} className={labelCls}>{label}</label>
      <input id={`e-${k}`} className={inputCls} value={d![k]} onChange={(e) => setD({ ...d!, [k]: e.target.value })} />{hint && <span className="text-xs text-stone">{hint}</span>}</div>
  );
  return (
    <>
      <button className={btn.small} disabled={disabled} title={disabled ? "Save your changes first" : undefined} onClick={open}>Email to client</button>
      <dialog ref={dlg} aria-label="Email to client" className="m-auto w-[min(640px,94vw)] rounded-[18px] bg-white p-6 text-charcoal backdrop:bg-charcoal/50">
        <div className="flex flex-col gap-4">
          <h3 className="font-display text-[22px] font-medium">Email to client</h3>
          {!d && !msg && <p className="text-sm text-stone">Loading…</p>}
          {d && !done && <>
            {blocked && <p className="rounded-xl bg-cream p-3 text-sm">{d.ready ? "Messages are switched off. Turn them on in Settings › Messages." : "The email account isn't connected yet. Until then, download the PDF and send it yourself."}</p>}
            {d.mode === "test" && <p className="rounded-xl bg-[#F6E9C8] p-3 text-sm text-[#6B4E00]">Test mode: this goes to {d.testEmail}, not to the client.</p>}
            {d.lastSent && <p className="text-sm text-stone">Already emailed to {d.lastSent}.</p>}
            {d.from && <p className="text-sm text-stone">From {d.from}</p>}
            {f("to", "To", d.contacts.length ? undefined : "No contacts with an email are saved for this client")}
            {d.contacts.length > 0 && <div className="flex flex-wrap gap-1.5">{d.contacts.filter((c) => !d.to.includes(c.email)).map((c) => <button key={c.email} className={btn.small} onClick={() => setD({ ...d, to: d.to ? `${d.to}, ${c.email}` : c.email })}>+ {c.name}</button>)}</div>}
            {f("cc", "CC")}
            {f("subject", "Subject")}
            <div className="flex flex-col gap-2"><label htmlFor="e-body" className={labelCls}>Message</label>
              <textarea id="e-body" rows={9} className={`${inputCls} h-auto py-2.5`} value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} />
              <span className="text-xs text-stone">The PDF is attached. A draft is marked as sent and its lines lock.</span></div>
          </>}
          {msg && <p role={msg.bad ? "alert" : "status"} className={`text-sm ${msg.bad ? "text-onyx-dark" : ""}`}>{msg.text}</p>}
          <div className="flex gap-3">
            {d && !done && <button className={btn.primary} disabled={pending || blocked} onClick={send}>{pending ? "Sending…" : "Send email"}</button>}
            <button className={btn.ghost} onClick={() => dlg.current?.close()}>Close</button>
          </div>
        </div>
      </dialog>
    </>
  );
}
