"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { deleteRecord, saveRecord } from "@/app/actions/records";
import { signedDocUrl } from "@/app/actions/artists";
import { inputCls, labelCls } from "@/components/RecordForm";
import { Badge, btn } from "@/components/ui";
import { addDays, fmtDate, today } from "@/lib/format";
import type { ArtistDoc } from "@/lib/types";
import { DOC_KINDS } from "../fields";

export function ArtistDocs({ artistId, docs, canEdit }: { artistId: string; docs: ArtistDoc[]; canEdit: boolean }) {
  const router = useRouter();
  const [kind, setKind] = useState("public_liability");
  const [expires, setExpires] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function upload(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      let path: string | null = null;
      if (file) {
        path = `${artistId}/${Date.now()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
        const { error } = await createClient().storage.from("artist-docs").upload(path, file);
        if (error) return setError(error.message);
      }
      const res = await saveRecord("artist_documents", { artist_id: artistId, kind, expires_on: expires || null, file_path: path });
      if (res.error) return setError(res.error);
      setFile(null);
      setExpires("");
      router.refresh();
    });
  }

  async function open(path: string) {
    const res = await signedDocUrl(path);
    if (res.url) window.open(res.url, "_blank", "noopener");
    else alert(res.error);
  }

  const soon = addDays(today(), 30);
  return (
    <div className="flex flex-col gap-4">
      {docs.length === 0 ? <p className="text-sm text-stone">No documents yet.</p> : (
        <ul className="flex flex-col divide-y divide-[#F1E9E2] text-sm">
          {docs.map((d) => {
            const tone = !d.expires_on ? "neutral" : d.expires_on < today() ? "bad" : d.expires_on <= soon ? "warn" : "good";
            return (
              <li key={d.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <span className="flex-1 font-semibold">{DOC_KINDS[d.kind] ?? d.kind}</span>
                <Badge tone={tone}>{d.expires_on ? `${d.expires_on < today() ? "Expired" : "Expires"} ${fmtDate(d.expires_on)}` : "No expiry"}</Badge>
                {d.file_path && <button className={btn.small} onClick={() => open(d.file_path!)}>Open</button>}
                {canEdit && <button className={btn.danger} onClick={() => start(async () => { if (confirm("Remove this document?")) { await deleteRecord("artist_documents", d.id); router.refresh(); } })}>Remove</button>}
              </li>
            );
          })}
        </ul>
      )}
      {canEdit && (
        <form onSubmit={upload} className="grid gap-3 rounded-xl border border-line p-4 sm:grid-cols-4 sm:items-end">
          <div className="flex flex-col gap-2"><label htmlFor="dk" className={labelCls}>Type</label>
            <select id="dk" className={inputCls} value={kind} onChange={(e) => setKind(e.target.value)}>
              {Object.entries(DOC_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select></div>
          <div className="flex flex-col gap-2"><label htmlFor="dx" className={labelCls}>Expires on</label>
            <input id="dx" type="date" className={inputCls} value={expires} onChange={(e) => setExpires(e.target.value)} /></div>
          <div className="flex flex-col gap-2"><label htmlFor="df" className={labelCls}>File (PDF or image)</label>
            <input id="df" type="file" accept=".pdf,image/*" className="text-sm" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
          <button className={btn.primary} disabled={pending}>{pending ? "Uploading…" : "Add document"}</button>
          {error && <p role="alert" className="text-sm text-onyx-dark sm:col-span-4">{error}</p>}
        </form>
      )}
    </div>
  );
}
