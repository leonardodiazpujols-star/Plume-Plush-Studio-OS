"use client";

import { useState, useTransition } from "react";
import { saveRecord } from "@/app/actions/records";
import { btn } from "@/components/ui";

const inp = "h-9 rounded-full border border-line bg-white px-3 text-xs";

/** Adds a date and venue to a project without leaving Planning. */
export function AddDate({ jobId }: { jobId: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!open) return <button type="button" className={btn.small} onClick={() => setOpen(true)}>+ Add date</button>;
  return (
    <form className="flex flex-wrap items-center gap-2 text-sm" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const s = (k: string) => String(f.get(k) ?? "").trim() || null;
      setError(null);
      start(async () => {
        const r = await saveRecord("bookings", { job_id: jobId, starts_at: s("date") ? `${s("date")}T12:00:00.000Z` : null, venue: s("venue"), city: s("city") });
        if (r.error) setError(r.error); else setOpen(false);
      });
    }}>
      <input name="date" type="date" aria-label="Date" className={inp} />
      <input name="venue" required aria-label="Venue" placeholder="Venue / store" className={inp} />
      <input name="city" aria-label="City" placeholder="City" className={`${inp} w-28`} />
      <button className={btn.small} disabled={pending}>{pending ? "Adding…" : "Add"}</button>
      <button type="button" className="text-xs text-stone" onClick={() => setOpen(false)}>Cancel</button>
      {error && <span role="alert" className="text-xs text-[#8A2B2B]">{error}</span>}
    </form>
  );
}
