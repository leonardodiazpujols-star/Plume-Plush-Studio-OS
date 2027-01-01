"use client";

import { useState, useTransition } from "react";
import { setContact } from "@/app/actions/artists";
import { CONTACT_CHOICES, CONTACT_STATUS } from "@/lib/artists";
import type { ContactStatus } from "@/lib/types";

const COLOR: Record<string, string> = {
  good: "bg-[#E3EEDF] text-[#2F5A2A]", warn: "bg-[#F6E9C8] text-[#6B4E00]", bad: "bg-[#F4D9D9] text-[#8A2B2B]", neutral: "bg-cream text-charcoal",
};

/** The status of one artist for a project or date. Choosing one records that they were contacted. */
export function ContactStatusSelect({ jobId, bookingId, artistId, name, status, canEdit }: {
  jobId: string; bookingId: string | null; artistId: string; name: string; status: ContactStatus | null; canEdit: boolean;
}) {
  const [pick, setPick] = useState<ContactStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const v = (pending && pick) || status;
  const tone = v ? CONTACT_STATUS[v].tone : null;

  function change(next: ContactStatus) {
    if (status === "confirmed" && bookingId && !confirm(`${name} is confirmed for this date. Changing this frees the date, and removes their unpaid automatic payment. Continue?`)) return;
    setPick(next); setError(null);
    start(async () => { const r = await setContact({ jobId, bookingId, artistId, status: next }); if (r.error) setError(r.error); });
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <select aria-label={`Status of ${name}`} value={v ?? ""} disabled={!canEdit || pending} onChange={(e) => change(e.target.value as ContactStatus)}
        className={`h-9 rounded-full px-3 text-xs font-semibold ${tone ? COLOR[tone] : "border border-line bg-white text-stone"}`}>
        {!v && <option value="" disabled>Not contacted</option>}
        {v === "released" && <option value="released" disabled>{CONTACT_STATUS.released.label}</option>}
        {CONTACT_CHOICES.map((s) => <option key={s} value={s}>{CONTACT_STATUS[s].label}</option>)}
      </select>
      {error && <span role="alert" className="max-w-56 text-xs text-[#8A2B2B]">{error}</span>}
    </span>
  );
}
