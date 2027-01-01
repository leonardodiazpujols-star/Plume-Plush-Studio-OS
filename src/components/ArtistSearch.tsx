"use client";

import { useEffect, useState } from "react";
import { searchArtists, type FoundArtist } from "@/app/actions/artists";
import { LEVEL, countryName } from "@/lib/artists";

/** Type-ahead for picking one artist. */
export function ArtistSearch({ onPick, exclude = [], initial = "", brand, label = "Add an artist" }: {
  onPick: (a: FoundArtist) => void; exclude?: string[]; initial?: string; brand?: string | null; label?: string;
}) {
  const [q, setQ] = useState(initial);
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<{ q: string; list: FoundArtist[] } | null>(null);

  useEffect(() => {
    if (!open || q.trim().length < 2) return;
    let live = true;
    const t = setTimeout(async () => { const list = await searchArtists(q); if (live) setFound({ q, list }); }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [q, open]);

  const list = (found?.list ?? []).filter((a) => !exclude.includes(a.id));
  return (
    <div className="relative w-full max-w-sm" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
      onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}>
      <input value={q} aria-label={label} placeholder={`${label}: name, city, email`} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        className="h-10 w-full rounded-full border border-line bg-white px-4 text-sm" />
      {open && q.trim().length >= 2 && (
        <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-xl border border-line bg-white p-1 text-sm shadow-lg">
          {found?.q !== q ? <li className="px-3 py-2 text-stone">Searching…</li> : list.length === 0 ? <li className="px-3 py-2 text-stone">No artist found</li> : list.map((a) => {
            const blocked = a.do_not_book ? "Do not book" : brand && a.blacklisted_by.includes(brand) ? `Blacklisted by ${brand}` : null;
            return (
              <li key={a.id}>
                <button type="button" onClick={() => { onPick(a); setQ(""); setOpen(false); }} className="flex w-full flex-col rounded-lg px-3 py-2 text-left hover:bg-cream focus:bg-cream">
                  <span className="font-semibold">{a.name}</span>
                  <span className="text-xs text-stone">{[a.city, countryName(a.country), a.level && LEVEL[a.level].label].filter(Boolean).join(" · ") || "No details yet"}
                    {blocked && <b className="text-[#8A2B2B]"> · {blocked}</b>}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
