"use client";

import { useState, useTransition } from "react";
import { saveRecord } from "@/app/actions/records";

const DAY = 86400000;

/** A booking's date, editable in place. Keeps the time of day, and moves the end along with the start. */
export function DateEdit({ id, startsAt, endsAt, canEdit }: { id: string; startsAt: string | null; endsAt: string | null; canEdit: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const current = startsAt?.slice(0, 10) ?? "";
  const [value, setValue] = useState(current);

  function save() {
    if (!value || value === current) return setValue(value || current);
    const from = startsAt ? new Date(startsAt) : null;
    const next = new Date(`${value}T${from ? from.toISOString().slice(11) : "12:00:00.000Z"}`);
    const shift = from ? Math.round((next.getTime() - from.getTime()) / DAY) * DAY : 0;
    setError(null);
    start(async () => {
      const r = await saveRecord("bookings", { starts_at: next.toISOString(), ...(endsAt ? { ends_at: new Date(new Date(endsAt).getTime() + shift).toISOString() } : {}) }, id);
      if (r.error) { setError(r.error); setValue(current); }
    });
  }

  return (
    <span className="flex flex-col gap-1">
      <input type="date" aria-label="Date" value={value} disabled={!canEdit || pending} onChange={(e) => setValue(e.target.value)} onBlur={save}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        className={`h-9 w-36 rounded-full border px-3 text-xs ${value ? "border-line bg-white" : "border-dashed border-onyx bg-white text-stone"} disabled:opacity-70`} />
      {error && <span role="alert" className="text-xs text-[#8A2B2B]">{error}</span>}
    </span>
  );
}
