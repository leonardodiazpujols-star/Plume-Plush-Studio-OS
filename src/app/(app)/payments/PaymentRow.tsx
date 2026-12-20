"use client";

import { useOptimistic, useState, useTransition } from "react";
import { saveRecord } from "@/app/actions/records";
import { Badge, btn } from "@/components/ui";
import { fmtDate, money } from "@/lib/format";
import type { ArtistPayment } from "@/lib/types";

export function PaymentRow({ p: saved, artist, job, canEdit }: { p: ArtistPayment; artist: string; job: string; canEdit: boolean }) {
  // Shows the change straight away; if saving fails it snaps back and says why
  const [p, apply] = useOptimistic(saved, (cur: ArtistPayment, v: Partial<ArtistPayment>) => ({ ...cur, ...v }));
  const [ref, setRef] = useState(saved.artist_invoice_ref ?? "");
  const [, start] = useTransition();
  const save = (v: Partial<ArtistPayment>) => start(async () => { apply(v); const r = await saveRecord("artist_payments", v, saved.id); if (r.error) alert(r.error); });
  return (
    <tr>
      <td className="font-semibold">{artist}</td>
      <td className="text-stone">{job}</td>
      <td>{money(p.amount, p.currency)}</td>
      <td>
        <input aria-label="Artist invoice reference" disabled={!canEdit} value={ref} onChange={(e) => setRef(e.target.value)}
          onBlur={() => ref !== (p.artist_invoice_ref ?? "") && save({ artist_invoice_ref: ref || null })}
          placeholder="Their invoice no." className="h-9 w-36 rounded-lg border border-line px-2 text-xs disabled:bg-cream" />
      </td>
      <td>{p.paid_on ? <Badge tone="good">Paid {fmtDate(p.paid_on)}</Badge> : p.problem ? <Badge tone="bad">Problem</Badge> : <Badge tone="warn">To pay</Badge>}</td>
      <td className="text-right">
        {canEdit && (
          <div className="flex justify-end gap-1.5">
            {!p.paid_on && <button className={btn.small} onClick={() => save({ paid_on: new Date().toISOString().slice(0, 10), problem: false })}>Mark paid</button>}
            {p.paid_on && <button className={btn.small} onClick={() => save({ paid_on: null })}>Undo</button>}
            <button className={btn.danger} onClick={() => save({ problem: !p.problem })}>{p.problem ? "Clear problem" : "Problem"}</button>
          </div>
        )}
      </td>
    </tr>
  );
}
