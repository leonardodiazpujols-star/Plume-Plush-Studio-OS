"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

type Opt = { value: string; label: string };
const cls = "h-11 w-full min-w-0 rounded-full border border-line bg-white px-4 text-sm disabled:opacity-60";

/** Chooses which project (and date) artists are being contacted for. Keeps the filters as they are. */
export function ProjectPicker({ jobs, bookings, job, booking }: { jobs: Opt[]; bookings: Opt[]; job?: string; booking?: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  function go(changes: Record<string, string>) {
    const p = new URLSearchParams(sp);
    p.delete("page");
    for (const [k, v] of Object.entries(changes)) if (v) p.set(k, v); else p.delete(k);
    start(() => router.push(`/artists?${p}`));
  }
  return (
    <div className="flex w-full min-w-0 flex-wrap items-center gap-3 md:w-auto">
      <select aria-label="Project" className={`${cls} sm:w-96`} disabled={pending} value={job ?? ""} onChange={(e) => go({ job: e.target.value, booking: "" })}>
        <option value="">Choose a project…</option>
        {jobs.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {job && bookings.length > 0 && (
        <select aria-label="Date and venue" className={`${cls} sm:w-80`} disabled={pending} value={booking ?? ""} onChange={(e) => go({ booking: e.target.value })}>
          <option value="">Whole project (no date chosen)</option>
          {bookings.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
    </div>
  );
}
