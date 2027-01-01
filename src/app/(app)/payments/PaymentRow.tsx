"use client";

import { useOptimistic, useState, useTransition } from "react";
import { saveRecord } from "@/app/actions/records";
import { Badge, btn } from "@/components/ui";
import { fmtDate, money, today } from "@/lib/format";
import type { ArtistPayment } from "@/lib/types";

export function PaymentRow({ p: saved, artist, job, canEdit }: { p: ArtistPayment; artist: string; job: string; canEdit: boolean }) {
  // Shows the change straight away; if saving fails it snaps back and says why
  const [p, apply] = useOptimistic(saved, (cur: ArtistPayment, v: Partial<ArtistPayment>) => ({ ...cur, ...v }));
  const [ref, setRef] = useState(saved.artist_invoice_ref ?? "");
  const [date, setDate] = useState(saved.paid_on ?? today());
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
          placeholder="Their invoice no." className="h-9 w-32 rounded-lg border border-line px-2 text-xs disabled:bg-cream" />
      </td>
      <td>{p.paid_on ? <Badge tone="good">Paid</Badge> : p.problem ? <Badge tone="bad">Problem</Badge> : <Badge tone="warn">To pay</Badge>}</td>
      <td className="whitespace-nowrap">
        {canEdit ? (
          // On a paid row, changing the date saves it. On an unpaid row it is the date "Mark paid" will use.
          <input type="date" aria-label={`Payment date for ${artist}`} value={date} onChange={(e) => setDate(e.target.value)}
            onBlur={() => { if (!p.paid_on) return; if (!date) setDate(p.paid_on); else if (date !== p.paid_on) save({ paid_on: date }); }}
            className={`h-9 rounded-lg border border-line px-2 text-xs ${p.paid_on ? "" : "text-stone"}`} />
        ) : fmtDate(p.paid_on)}
      </td>
      <td className="text-right">
        {canEdit && (
          <div className="flex justify-end gap-1.5 whitespace-nowrap">
            {!p.paid_on && <button className={btn.small} disabled={!date} onClick={() => save({ paid_on: date, problem: false })}>Mark paid</button>}
            {p.paid_on && <button className={btn.small} onClick={() => save({ paid_on: null })}>Undo</button>}
            {!p.paid_on && <button className={btn.danger} onClick={() => save({ problem: !p.problem })}>{p.problem ? "Clear problem" : "Problem"}</button>}
          </div>
        )}
      </td>
    </tr>
  );
}
