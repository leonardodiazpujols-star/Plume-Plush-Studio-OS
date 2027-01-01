"use client";

import { useRef, useState, useTransition } from "react";
import { cancelNotification, previewArtistMessage, saveBrief, sendArtistMessage } from "@/app/actions/notify";
import { inputCls, labelCls } from "@/components/RecordForm";
import { btn } from "@/components/ui";

type Kind = "artist_confirmed" | "artist_reminder" | "artist_followup";
const LABEL: Record<Kind, string> = { artist_confirmed: "Confirmation", artist_reminder: "Reminder", artist_followup: "Feedback and photos" };

export function BriefEditor({ jobId, initial, canEdit }: { jobId: string; initial: string; canEdit: boolean }) {
  const [v, setV] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="brief" className={labelCls}>Brief for the artists</label>
      <textarea id="brief" rows={4} disabled={!canEdit} className={`${inputCls} h-auto py-2.5`} value={v} onChange={(e) => { setV(e.target.value); setMsg(""); }}
        placeholder="What they will do, what to bring, dress code, brand guidelines…" />
      <span className="text-xs text-stone">Every artist booked on this job sees it. Don&apos;t include prices.</span>
      {canEdit && (v !== saved || msg) && (
        <div className="flex items-center gap-3">
          <button className={btn.small} disabled={pending || v === saved} onClick={() => start(async () => { const r = await saveBrief(jobId, v); if (r.error) setMsg(r.error); else { setSaved(v); setMsg("Saved"); } })}>{pending ? "Saving…" : "Save brief"}</button>
          {msg && <span role="status" className="text-xs text-stone">{msg}</span>}
        </div>
      )}
    </div>
  );
}

export function CancelMessage({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return <button className="text-xs text-onyx-dark underline" disabled={pending} onClick={() => start(async () => { const r = await cancelNotification(id); if (r.error) alert(r.error); })}>Cancel</button>;
}

export function MessageButtons({ bookingId, past, canEdit, off, already, link, artist }: { bookingId: string; past: boolean; canEdit: boolean; off: boolean; already: string[]; link: string; artist: string }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<Kind>("artist_confirmed");
  const [p, setP] = useState<Awaited<ReturnType<typeof previewArtistMessage>> | null>(null);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const kinds: Kind[] = past ? ["artist_followup"] : ["artist_confirmed", "artist_reminder"];

  const open = (k: Kind) => { setKind(k); setP(null); setMsg(null); dlg.current?.showModal(); start(async () => setP(await previewArtistMessage(bookingId, k))); };
  const again = already.includes(kind);
  return (
    <>
      <span className="flex flex-wrap gap-1.5">
        {kinds.map((k) => <button key={k} className={btn.small} onClick={() => open(k)}>{LABEL[k]}</button>)}
        <button className={btn.small} onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>{copied ? "Copied" : "Copy artist's link"}</button>
      </span>
      <dialog ref={dlg} className="m-auto w-[min(680px,94vw)] rounded-[18px] bg-white p-6 text-charcoal backdrop:bg-charcoal/50" aria-label={`${LABEL[kind]} for ${artist}`}>
        <div className="flex flex-col gap-4">
          <h3 className="font-display text-[22px] font-medium">{LABEL[kind]} for {artist}</h3>
          {!p ? <p className="text-sm text-stone">Loading…</p> : p.error ? <p role="alert" className="text-sm text-onyx-dark">{p.error}</p> : (
            <>
              <p className="text-sm"><span className="text-stone">To:</span> {p.to ?? "no email address yet"}<br /><span className="text-stone">Subject:</span> {p.subject}</p>
              <iframe title="Message preview" sandbox="" srcDoc={p.html} className="h-[46vh] w-full rounded-xl border border-line" />
              {!!p.missing?.length && <p className="text-sm text-onyx-dark">Fill in first: {p.missing.join(", ")}.</p>}
            </>
          )}
          {msg && <p role={msg.bad ? "alert" : "status"} className={`text-sm ${msg.bad ? "text-onyx-dark" : ""}`}>{msg.text}</p>}
          <div className="flex flex-wrap items-center gap-3">
            {canEdit && !off && <button className={btn.primary} disabled={pending || !p || !!p.error || !!p.missing?.length || (!!msg && !msg.bad)}
              onClick={() => start(async () => { const r = await sendArtistMessage(bookingId, kind); setMsg(r.error ? { text: r.error, bad: true } : { text: r.note ?? "Sent" }); })}>{pending && p ? "Sending…" : again ? "Send again" : "Send now"}</button>}
            <button className={btn.ghost} onClick={() => dlg.current?.close()}>Close</button>
            {off && <span className="text-xs text-stone">Messages are switched off in Settings.</span>}
          </div>
        </div>
      </dialog>
    </>
  );
}
