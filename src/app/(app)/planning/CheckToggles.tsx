"use client";

import { useState, useTransition } from "react";
import { saveRecord } from "@/app/actions/records";

const CHECKS = [["chk_pl_ra", "PL/RA"], ["chk_pat", "PAT"], ["chk_poc_sent", "POC"], ["chk_guidelines_sent", "Guidelines"], ["chk_test", "Test"]] as const;
type Key = (typeof CHECKS)[number][0];

export function CheckToggles({ id, initial, canEdit }: { id: string; initial: Record<Key, boolean>; canEdit: boolean }) {
  const [v, setV] = useState(initial);
  const [, start] = useTransition();
  return (
    <div className="flex flex-wrap gap-1">
      {CHECKS.map(([k, l]) => (
        <button key={k} type="button" disabled={!canEdit} aria-pressed={v[k]}
          onClick={() => { const next = { ...v, [k]: !v[k] }; setV(next); start(async () => { const r = await saveRecord("bookings", { [k]: next[k] }, id); if (r.error) setV(v); }); }}
          className={`h-8 rounded-full px-2.5 text-[11px] font-semibold ${v[k] ? "bg-[#E3EEDF] text-[#2F5A2A]" : "bg-cream text-stone"} disabled:cursor-default`}>
          {v[k] ? "✓ " : ""}{l}
        </button>
      ))}
    </div>
  );
}
