"use client";

import { useOptimistic, useTransition } from "react";
import { saveRecord } from "@/app/actions/records";
import { LockToggle } from "@/components/LockToggle";

export function JobLock({ id, locked: saved, canEdit }: { id: string; locked: boolean; canEdit: boolean }) {
  const [locked, set] = useOptimistic(saved);
  const [, start] = useTransition();
  return (
    <LockToggle size="md" locked={locked} disabled={!canEdit}
      onToggle={() => start(async () => { set(!locked); const r = await saveRecord("jobs", { locked: !locked }, id); if (r.error) alert(r.error); })} />
  );
}
