"use client";

import { useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { inputCls, labelCls } from "@/components/RecordForm";
import { btn } from "@/components/ui";
import { agreeToWhatsApp, finishUpload, saveFeedback, startUpload } from "./actions";

/** Redraws a photo at most `max` pixels wide or high. Null when the browser can't read it (e.g. HEIC outside Safari). */
async function shrink(file: File, max: number, quality: number): Promise<Blob | null> {
  try {
    const img = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    img.close();
    return await new Promise((ok) => c.toBlob(ok, "image/jpeg", quality));
  } catch { return null; }
}

const guess = (f: File) => f.type || ({ heic: "image/heic", heif: "image/heif", mov: "video/quicktime", mp4: "video/mp4", jpg: "image/jpeg" } as Record<string, string>)[f.name.split(".").pop()?.toLowerCase() ?? ""] || "";

type Item = { name: string; state: "waiting" | "uploading" | "done" | "error"; error?: string; file: File };

export function Uploader({ token, already }: { token: string; already: number }) {
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const done = items.filter((i) => i.state === "done").length;
  const failed = items.filter((i) => i.state === "error");

  async function one(file: File): Promise<string | null> {
    const mime = guess(file);
    const photo = mime.startsWith("image/");
    // Print-quality size, but a fraction of the phone's original
    const small = photo ? await shrink(file, 3200, 0.9) : null;
    const main: Blob = small && small.size < file.size ? small : file;
    const mainMime = main === file ? mime : "image/jpeg";
    const thumb = photo ? await shrink(file, 480, 0.75) : null;
    const s = await startUpload(token, { mime: mainMime, size: main.size, thumb: !!thumb });
    if (s.error || !s.path || !s.key) return s.error ?? "Please try again.";
    const store = createClient().storage.from("event-photos");
    if (thumb && s.thumbPath && s.thumbKey) await store.uploadToSignedUrl(s.thumbPath, s.thumbKey, thumb, { contentType: "image/jpeg" });
    const { error } = await store.uploadToSignedUrl(s.path, s.key, main, { contentType: mainMime });
    if (error) return "The upload stopped. Check your connection and try again.";
    return (await finishUpload(token, s.path, file.name)).error ?? null;
  }

  async function add(files: File[]) {
    if (!files.length) return;
    setBusy(true);
    const from = items.filter((i) => i.state === "done");
    const list: Item[] = [...from, ...files.map((file) => ({ name: file.name, state: "waiting" as const, file }))];
    setItems(list);
    for (let i = from.length; i < list.length; i++) {
      const set = (v: Partial<Item>) => setItems((x) => x.map((y, j) => (j === i ? { ...y, ...v } : y)));
      set({ state: "uploading" });
      const err = await one(list[i].file).catch(() => "The upload stopped. Check your connection and try again.");
      set(err ? { state: "error", error: err } : { state: "done" });
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-4 text-sm">
      <p>Add the best moments: your work up close, you at the stand, and the setup. Photos, and videos up to 50 MB.</p>
      {already + done > 0 && <p role="status" className="font-semibold">{already + done} file{already + done > 1 ? "s" : ""} received. Thank you!</p>}
      <label className={`${btn.primary} cursor-pointer self-start focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 ${busy ? "pointer-events-none opacity-50" : ""}`}>
        {busy ? `Uploading ${Math.min(done + failed.length + 1, items.length)} of ${items.length}…` : already + done > 0 ? "Add more" : "Choose photos and videos"}
        <input type="file" multiple disabled={busy} accept="image/*,video/mp4,video/quicktime" className="sr-only" onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ""; void add(f); }} />
      </label>
      {busy && <p className="text-xs text-stone">Please keep this page open until it finishes.</p>}
      {failed.length > 0 && !busy && (
        <div role="alert" className="flex flex-col gap-2 rounded-xl bg-[#F4D9D9] p-4 text-[#8A2B2B]">
          {failed.map((i, n) => <p key={n}><span className="break-all font-semibold">{i.name}</span>: {i.error}</p>)}
          <button className={`${btn.small} self-start`} onClick={() => void add(failed.map((i) => i.file))}>Try these again</button>
        </div>
      )}
    </div>
  );
}

const SCALE = ["Difficult", "Not great", "Fine", "Good", "Excellent"];

export function Feedback({ token, initial }: { token: string; initial: { rating: number | null; went_well: string; to_improve: string } | null }) {
  const [v, setV] = useState({ rating: initial?.rating ?? 0, went_well: initial?.went_well ?? "", to_improve: initial?.to_improve ?? "" });
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(initial ? { text: "We have your feedback. You can still change it." } : null);
  const [pending, start] = useTransition();
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await saveFeedback(token, v); setMsg(r.error ? { text: r.error, bad: true } : { text: "Thank you, we have your feedback." }); }); }}>
      <div role="radiogroup" aria-label="How did it go?" className="flex flex-wrap gap-2">
        {SCALE.map((l, i) => <button key={l} type="button" role="radio" aria-checked={v.rating === i + 1} onClick={() => setV({ ...v, rating: i + 1 })}
          className={`h-11 rounded-full border px-4 text-sm ${v.rating === i + 1 ? "border-charcoal bg-charcoal text-cream" : "border-line bg-white"}`}>{l}</button>)}
      </div>
      <div className="flex flex-col gap-2"><label htmlFor="ww" className={labelCls}>What went well</label><textarea id="ww" rows={3} className={`${inputCls} h-auto py-2.5`} value={v.went_well} onChange={(e) => setV({ ...v, went_well: e.target.value })} /></div>
      <div className="flex flex-col gap-2"><label htmlFor="ti" className={labelCls}>What we should do better</label><textarea id="ti" rows={3} className={`${inputCls} h-auto py-2.5`} value={v.to_improve} onChange={(e) => setV({ ...v, to_improve: e.target.value })} /></div>
      <div className="flex flex-wrap items-center gap-3"><button className={btn.primary} disabled={pending}>{pending ? "Sending…" : "Send feedback"}</button>{msg && <span role={msg.bad ? "alert" : "status"} className={`text-sm ${msg.bad ? "text-onyx-dark" : "text-stone"}`}>{msg.text}</span>}</div>
    </form>
  );
}

export function WhatsAppConsent({ token }: { token: string }) {
  const [phone, setPhone] = useState("");
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [pending, start] = useTransition();
  if (msg && !msg.bad) return <p role="status" className="text-sm">{msg.text}</p>;
  return (
    <form className="flex flex-col gap-3 text-sm" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await agreeToWhatsApp(token, phone); setMsg(r.error ? { text: r.error, bad: true } : { text: "Thank you. We'll message you there too." }); }); }}>
      <p>Get booking confirmations and reminders from Plume &amp; Plush on WhatsApp too. You can stop them at any time by telling us.</p>
      <div className="flex flex-col gap-2"><label htmlFor="wa" className={labelCls}>WhatsApp number</label><input id="wa" type="tel" autoComplete="tel" placeholder="+44 7…" className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
      <button className={`${btn.ghost} self-start`} disabled={pending || !phone.trim()}>Yes, message me on WhatsApp</button>
      {msg && <p role="alert" className="text-onyx-dark">{msg.text}</p>}
    </form>
  );
}
