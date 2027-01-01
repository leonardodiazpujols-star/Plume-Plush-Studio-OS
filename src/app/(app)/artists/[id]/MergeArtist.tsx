"use client";

import { useState, useTransition } from "react";
import { mergeArtists, type FoundArtist } from "@/app/actions/artists";
import { ArtistSearch } from "@/components/ArtistSearch";
import { btn } from "@/components/ui";

/** Brings a duplicate's bookings, payments, documents and details into this artist, then removes the duplicate. */
export function MergeArtist({ id, name }: { id: string; name: string }) {
  const [dup, setDup] = useState<FoundArtist | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col items-start gap-3 text-sm">
      <p className="text-stone">Find the duplicate. Its bookings, payments and documents move to {name}, empty fields are filled in, and the duplicate is removed.</p>
      <ArtistSearch label="Find the duplicate" exclude={[id]} initial={name.split(" ")[0]} onPick={(a) => { setDup(a); setMsg(null); }} />
      {dup && (
        <div className="flex flex-wrap items-center gap-3">
          <span>Merge <b>{dup.name}</b>{dup.city ? ` (${dup.city})` : ""} into <b>{name}</b>? This can&apos;t be undone.</span>
          <button type="button" disabled={pending} className={btn.primary}
            onClick={() => start(async () => { const r = await mergeArtists(dup.id, id); setMsg(r.error ?? `${dup.name} was merged into ${name}.`); if (!r.error) setDup(null); })}>{pending ? "Merging…" : "Merge"}</button>
          <button type="button" disabled={pending} className={btn.ghost} onClick={() => setDup(null)}>Cancel</button>
        </div>
      )}
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}
