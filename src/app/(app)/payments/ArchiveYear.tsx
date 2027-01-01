"use client";

import { useState, useTransition } from "react";
import { setPaymentYearArchived } from "@/app/actions/payments";
import { btn } from "@/components/ui";

export function ArchiveYear({ year, archived }: { year: number; archived: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <span className="flex items-center gap-2">
      <button className={btn.small} disabled={pending} onClick={() => start(async () => { const r = await setPaymentYearArchived(year, !archived); setError(r.error ?? null); })}>
        {pending ? "Saving…" : archived ? `Bring ${year} back` : `Archive ${year}`}
      </button>
      {error && <span role="alert" className="text-xs text-onyx-dark">{error}</span>}
    </span>
  );
}
