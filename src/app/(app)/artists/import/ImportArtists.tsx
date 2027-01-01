"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { importArtists } from "@/app/actions/artists";
import { btn } from "@/components/ui";
import { readArtistFile, type ImportRow } from "@/lib/artist-import";

const BATCH = 200;

export function ImportArtists() {
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState({ count: 0, added: 0, updated: 0, unchanged: 0 });
  const [pending, start] = useTransition();
  const finished = rows.length > 0 && done.count >= rows.length;

  async function choose(f: File | undefined) {
    setError(null); setRows([]); setDone({ count: 0, added: 0, updated: 0, unchanged: 0 });
    if (!f) return;
    const r = readArtistFile(await f.text());
    if (r.error) setError(r.error); else if (!r.rows.length) setError("No artists found in this file."); else setRows(r.rows);
  }

  function run() {
    setError(null);
    start(async () => {
      let d = { count: 0, added: 0, updated: 0, unchanged: 0 };
      for (let i = 0; i < rows.length; i += BATCH) {
        const part = rows.slice(i, i + BATCH);
        const r = await importArtists(part);
        d = { count: r.error ? d.count : d.count + part.length, added: d.added + r.added, updated: d.updated + r.updated, unchanged: d.unchanged + r.unchanged };
        setDone(d);
        if (r.error) { setError(`Stopped after ${d.count} artists. ${r.error} You can run the same file again safely.`); return; }
      }
    });
  }

  return (
    <div className="flex flex-col items-start gap-4 text-sm">
      <input type="file" accept=".csv,text/csv" aria-label="Artist file" disabled={pending} onChange={(e) => choose(e.target.files?.[0])} />
      {rows.length > 0 && !finished && (
        <button type="button" className={btn.primary} disabled={pending} onClick={run}>{pending ? `Importing… ${done.count} of ${rows.length}` : `Import ${rows.length} artists`}</button>
      )}
      {finished && <p role="status"><b>Done.</b> {done.added} added, {done.updated} filled in, {done.unchanged} already complete. <Link href="/artists" className="font-semibold text-onyx-dark">See artists</Link></p>}
      {error && <p role="alert" className="text-onyx-dark">{error}</p>}
    </div>
  );
}
