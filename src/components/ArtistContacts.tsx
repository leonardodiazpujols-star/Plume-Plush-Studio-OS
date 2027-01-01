"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { setContact } from "@/app/actions/artists";
import { deleteRecord } from "@/app/actions/records";
import { fmtDate } from "@/lib/format";
import type { ArtistContact } from "@/lib/types";
import { ArtistSearch } from "./ArtistSearch";
import { ContactStatusSelect } from "./ContactStatusSelect";

export type ContactRow = ArtistContact & { artists: { name: string; email: string | null; phone: string | null } | null };

/** Everyone contacted for a project (bookingId null) or for one date/venue of it. */
export function ArtistContacts({ jobId, bookingId, contacts, canEdit, brand }: {
  jobId: string; bookingId: string | null; contacts: ContactRow[]; canEdit: boolean; brand?: string | null;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-3 text-sm">
      {contacts.length === 0 && <p className="text-stone">Nobody contacted yet.</p>}
      {contacts.length > 0 && (
        <ul className="flex flex-col divide-y divide-[#F1E9E2]">
          {contacts.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2">
              <span className="flex min-w-[180px] flex-1 flex-col">
                <Link href={`/artists/${c.artist_id}`} className="font-semibold text-charcoal">{c.artists?.name ?? "Artist"}</Link>
                <span className="text-xs text-stone">Contacted {fmtDate(c.contacted_on)}{c.artists?.phone ? ` · ${c.artists.phone}` : ""}{c.artists?.email ? ` · ${c.artists.email}` : ""}</span>
              </span>
              <ContactStatusSelect jobId={jobId} bookingId={bookingId} artistId={c.artist_id} name={c.artists?.name ?? "Artist"} status={c.status} canEdit={canEdit} />
              {canEdit && c.status !== "confirmed" && (
                <button type="button" disabled={pending} className="text-xs text-stone hover:text-onyx-dark" aria-label={`Remove ${c.artists?.name ?? "artist"}`}
                  onClick={() => { setError(null); start(async () => { const r = await deleteRecord("artist_contacts", c.id); if (r.error) setError(r.error); }); }}>Remove</button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <div className="flex flex-wrap items-center gap-3">
          <ArtistSearch label="Mark as contacted" brand={brand} exclude={contacts.map((c) => c.artist_id)}
            onPick={(a) => { setError(null); start(async () => { const r = await setContact({ jobId, bookingId, artistId: a.id, status: "waiting" }); if (r.error) setError(r.error); }); }} />
          <Link href={`/artists?job=${jobId}${bookingId ? `&booking=${bookingId}` : ""}`} className="text-sm font-semibold text-onyx-dark">Find artists with filters</Link>
          {pending && <span className="text-xs text-stone">Saving…</span>}
        </div>
      )}
      {error && <p role="alert" className="text-onyx-dark">{error}</p>}
    </div>
  );
}
