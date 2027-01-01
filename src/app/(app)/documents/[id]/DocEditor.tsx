"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { createDocument, saveDocument, setDocumentStatus, setReceivedDate, type LineInput } from "@/app/actions/documents";
import { inputCls, labelCls } from "@/components/RecordForm";
import { Badge, btn, statusTone } from "@/components/ui";
import { CURRENCIES, DOC_LABEL, STATUS_LABEL, bankReady, money, today } from "@/lib/format";
import type { BankAccount, Doc, DocLine, DocStatus, RateCardItem } from "@/lib/types";

type Opt = { value: string; label: string };

export function DocEditor(props: {
  doc: Doc; lines: DocLine[]; banks: BankAccount[]; clients: Opt[]; jobs: Opt[]; rateCard: RateCardItem[];
  canEdit: boolean; canSeeMargin: boolean; canSend: boolean; canMarkPaid: boolean; minMargin: number; related: { id: string; label: string }[];
}) {
  const { doc, banks, clients, jobs, rateCard, canSeeMargin, minMargin } = props;
  const router = useRouter();
  const [h, setH] = useState<Doc>(doc);
  const [lines, setLines] = useState<LineInput[]>(props.lines.map((l) => ({ description: l.description, quantity: Number(l.quantity), unit_price: Number(l.unit_price), unit_cost: l.unit_cost === null ? null : Number(l.unit_cost), is_admin_fee: l.is_admin_fee })));
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [received, setReceived] = useState(doc.paid_at?.slice(0, 10) ?? today());
  const [pending, start] = useTransition();

  const linesLocked = !(doc.status === "draft" || (doc.doc_type === "quote" && doc.status === "sent"));
  const canEdit = props.canEdit;
  const editLines = canEdit && !linesLocked;

  const t = useMemo(() => {
    const sub = lines.reduce((s, l) => s + (l.quantity || 0) * (l.unit_price || 0), 0);
    const cost = lines.reduce((s, l) => s + (l.quantity || 0) * (l.unit_cost || 0), 0);
    const vat = h.vat_applies ? sub * Number(h.vat_rate) / 100 : 0;
    const margin = sub > 0 ? ((sub - cost) / sub) * 100 : 0;
    return { sub, cost, vat, total: sub + vat, margin, deposit: h.deposit_pct ? (sub + vat) * Number(h.deposit_pct) / 100 : null };
  }, [lines, h.vat_applies, h.vat_rate, h.deposit_pct]);

  const set = <K extends keyof Doc>(k: K, v: Doc[K]) => { setH({ ...h, [k]: v }); setDirty(true); };
  const setLine = (i: number, patch: Partial<LineInput>) => { setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l))); setDirty(true); };
  const move = (i: number, d: number) => { const n = [...lines]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); setLines(n); setDirty(true); };

  function save(after?: () => Promise<void>) {
    setMsg(null);
    start(async () => {
      const res = await saveDocument(doc.id, h, lines);
      if (res.error) return setMsg({ text: res.error, bad: true });
      setDirty(false);
      if (after) await after(); else { setMsg({ text: "Saved" }); }
    });
  }
  function status(s: DocStatus, amount?: number) {
    const run = async () => {
      const r = await setDocumentStatus(doc.id, s, amount, received || undefined);
      if (r.error) setMsg({ text: r.error, bad: true }); else { setH((x) => ({ ...x, status: s })); setMsg({ text: `Marked ${STATUS_LABEL[s].toLowerCase()}` }); }
    };
    if (dirty && canEdit) save(run); else start(run);
  }
  function derive(type: "invoice" | "credit_note") {
    start(async () => {
      const r = await createDocument({ type, fromId: doc.id });
      if (r.error) return setMsg({ text: r.error, bad: true });
      router.push(`/documents/${r.id}`);
    });
  }

  // Changing currency also switches to the account that holds it
  function setCurrency(c: string) {
    const match = banks.find((b) => b.id === h.bank_account_id && b.currency === c) ?? banks.find((b) => b.currency === c);
    setH({ ...h, currency: c, bank_account_id: match?.id ?? null }); setDirty(true);
  }
  const bank = banks.find((b) => b.id === h.bank_account_id);
  const sym = h.currency;
  const field = "flex flex-col gap-2";
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2.5 rounded-[18px] bg-white p-4">
        <Badge tone={statusTone(h.status)}>{STATUS_LABEL[h.status]}</Badge>
        {linesLocked && doc.doc_type !== "quote" && <span className="text-xs text-stone">Sent documents are locked. Use a credit note to correct.</span>}
        <span className="flex-1" />
        <a className={btn.small} href={`/documents/${doc.id}/pdf`} target="_blank" rel="noopener">Download PDF</a>
        {canEdit && h.status === "draft" && props.canSend && <button className={btn.small} disabled={pending} onClick={() => status("sent")}>Mark as sent</button>}
        {canEdit && doc.doc_type === "quote" && h.status === "sent" && <>
          <button className={btn.small} disabled={pending} onClick={() => status("accepted")}>Client accepted</button>
          <button className={btn.small} disabled={pending} onClick={() => status("rejected")}>Rejected</button>
        </>}
        {canEdit && doc.doc_type === "quote" && (h.status === "accepted" || h.status === "sent") && <button className={btn.small} disabled={pending} onClick={() => derive("invoice")}>Turn into invoice</button>}
        {canEdit && doc.doc_type === "invoice" && ["sent", "overdue", "part_paid"].includes(h.status) && props.canMarkPaid && <>
          <label className="flex items-center gap-2 text-xs text-stone">Received on
            <input type="date" className="h-9 rounded-lg border border-line px-2 text-charcoal" value={received} onChange={(e) => setReceived(e.target.value)} /></label>
          <button className={btn.small} disabled={pending} onClick={() => status("paid")}>Mark paid</button>
          <button className={btn.small} disabled={pending} onClick={() => { const a = prompt(`Amount received so far (${sym})`, String(h.amount_paid || "")); if (a) status("part_paid", Number(a)); }}>Part paid</button>
        </>}
        {canEdit && doc.doc_type === "invoice" && h.status === "paid" && props.canMarkPaid && (
          <label className="flex items-center gap-2 text-xs text-stone">{doc.paid_at ? "Received on" : "Received on (not set yet)"}
            <input type="date" className="h-9 rounded-lg border border-line px-2 text-charcoal" value={received} onChange={(e) => setReceived(e.target.value)} />
            {received && received !== doc.paid_at?.slice(0, 10) && <button className={btn.small} disabled={pending} onClick={() => start(async () => { const r = await setReceivedDate(doc.id, received); setMsg(r.error ? { text: r.error, bad: true } : { text: "Payment date saved" }); })}>Save date</button>}</label>
        )}
        {canEdit && doc.doc_type === "invoice" && h.status === "sent" && <button className={btn.small} disabled={pending} onClick={() => status("overdue")}>Overdue</button>}
        {canEdit && doc.doc_type === "invoice" && h.status !== "draft" && h.status !== "void" && <button className={btn.small} disabled={pending} onClick={() => derive("credit_note")}>Credit note</button>}
        {canEdit && h.status === "draft" && <button className={btn.danger} disabled={pending} onClick={() => confirm("Void this document? The number stays used.") && status("void")}>Void</button>}
      </div>

      <section className="flex flex-col gap-4 rounded-[18px] bg-white p-6">
        <fieldset disabled={!canEdit || pending} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className={`${field} lg:col-span-2`}><label className={labelCls} htmlFor="d-client">Bill to</label>
            <select id="d-client" className={inputCls} value={h.billing_entity_id ?? ""} onChange={(e) => set("billing_entity_id", e.target.value || null)}>
              <option value="">Choose client…</option>{clients.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select></div>
          <div className={`${field} lg:col-span-2`}><label className={labelCls} htmlFor="d-job">Job</label>
            <select id="d-job" className={inputCls} value={h.job_id ?? ""} onChange={(e) => set("job_id", e.target.value || null)}>
              <option value="">No job</option>{jobs.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select></div>
          <div className={`${field} lg:col-span-2`}><label className={labelCls} htmlFor="d-title">Project title</label>
            <input id="d-title" className={inputCls} value={h.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Monogram Rouge · KOL · Additional 20 cards" /></div>
          <div className={field}><label className={labelCls} htmlFor="d-att">For the attention of</label>
            <input id="d-att" className={inputCls} value={h.attention} onChange={(e) => set("attention", e.target.value)} /></div>
          <div className={field}><label className={labelCls} htmlFor="d-po">PO number</label>
            <input id="d-po" className={inputCls} value={h.po_number ?? ""} onChange={(e) => set("po_number", e.target.value || null)} /></div>
          <div className={field}><label className={labelCls} htmlFor="d-date">Issue date</label>
            <input id="d-date" type="date" className={inputCls} value={h.issue_date} onChange={(e) => set("issue_date", e.target.value)} /></div>
          {doc.doc_type === "quote" ? (
            <div className={field}><label className={labelCls} htmlFor="d-valid">Valid until</label>
              <input id="d-valid" type="date" className={inputCls} value={h.valid_until ?? ""} onChange={(e) => set("valid_until", e.target.value || null)} /></div>
          ) : (
            <div className={field}><label className={labelCls} htmlFor="d-pay">Pay by</label>
              <input id="d-pay" type="date" className={inputCls} value={h.pay_by ?? ""} onChange={(e) => set("pay_by", e.target.value || null)} /></div>
          )}
          <div className={field}><label className={labelCls} htmlFor="d-cur">Currency</label>
            <select id="d-cur" className={inputCls} value={h.currency} disabled={linesLocked} onChange={(e) => setCurrency(e.target.value)}>
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
            {h.currency !== "GBP" && <span className="text-xs text-stone">{h.fx_rate_to_base && h.currency === doc.currency ? `Locked at £${Number(h.fx_rate_to_base).toFixed(4)} per ${h.currency} on save` : "Rate locks when you save"}</span>}</div>
          <div className={field}><label className={labelCls} htmlFor="d-bank">Pay into</label>
            <select id="d-bank" className={inputCls} value={h.bank_account_id ?? ""} onChange={(e) => set("bank_account_id", e.target.value || null)}>
              <option value="">Choose account…</option>{banks.map((b) => <option key={b.id} value={b.id}>{b.label} ({b.currency})</option>)}
            </select>
            {!bank ? <span className="text-xs text-onyx-dark">No account chosen: no bank details will print on the PDF.</span>
              : bank.currency !== h.currency ? <span className="text-xs text-onyx-dark">Account currency differs from the document.</span>
              : !bankReady(bank) && <span className="text-xs text-onyx-dark">Bank details for {bank.label} aren&apos;t filled in yet. Add them in <Link href="/settings/company">Settings</Link> before sending.</span>}</div>
          <div className={field}><label className={labelCls} htmlFor="d-stage">Payment stage</label>
            <input id="d-stage" className={inputCls} value={h.stage_label ?? ""} onChange={(e) => set("stage_label", e.target.value || null)} placeholder="e.g. 50% remaining payment" /></div>
          <div className={field}><label className={labelCls} htmlFor="d-dep">Deposit %</label>
            <input id="d-dep" type="number" step="any" className={inputCls} value={h.deposit_pct ?? ""} onChange={(e) => set("deposit_pct", e.target.value === "" ? null : Number(e.target.value))} /></div>
          <div className={field}><label className={labelCls} htmlFor="d-ref">Client reference</label>
            <input id="d-ref" className={inputCls} value={h.client_reference} onChange={(e) => set("client_reference", e.target.value)} /></div>
          <label className="flex min-h-[44px] items-center gap-2.5 self-end text-sm">
            <input type="checkbox" className="h-[18px] w-[18px] accent-onyx-dark" checked={h.vat_applies} onChange={(e) => set("vat_applies", e.target.checked)} />Charge VAT
            {h.vat_applies && <input aria-label="VAT rate" type="number" className="h-9 w-16 rounded-lg border border-line px-2" value={h.vat_rate} onChange={(e) => set("vat_rate", Number(e.target.value))} />}{h.vat_applies && "%"}
          </label>
        </fieldset>
      </section>

      <section className="flex flex-col gap-4 rounded-[18px] bg-white p-6">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="flex-auto font-display text-[22px] font-medium">Lines</h2>
          {editLines && rateCard.length > 0 && (
            <select aria-label="Add from rate card" className="h-9 rounded-full border border-line bg-white px-3 text-xs" value="" onChange={(e) => {
              const r = rateCard.find((x) => x.id === e.target.value); if (!r) return;
              setLines([...lines, { description: r.label, quantity: 1, unit_price: Number(r.price), unit_cost: null, is_admin_fee: /admin/i.test(r.label) }]); setDirty(true);
            }}>
              <option value="">+ From rate card…</option>{rateCard.map((r) => <option key={r.id} value={r.id}>{r.label} · {money(r.price, r.currency)}/{r.unit}</option>)}
            </select>
          )}
          {editLines && <button className={btn.small} onClick={() => { setLines([...lines, { description: "", quantity: 1, unit_price: 0, unit_cost: null, is_admin_fee: false }]); setDirty(true); }}>+ Add line</button>}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-[13px]">
            <thead><tr className="border-b border-line text-left text-[11px] uppercase tracking-[.08em] text-stone">
              <th className="px-2 py-2 font-semibold">Description</th><th className="w-20 px-2 py-2 font-semibold">Qty</th>
              <th className="w-32 px-2 py-2 font-semibold">Unit price</th>{canSeeMargin && <th className="w-32 px-2 py-2 font-semibold">Unit cost</th>}
              <th className="w-32 px-2 py-2 text-right font-semibold">Amount</th><th className="w-28" />
            </tr></thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={i} className="border-b border-[#F1E9E2] align-top">
                  <td className="px-2 py-2"><textarea aria-label="Description" rows={2} disabled={!editLines} className="w-full rounded-lg border border-line px-2.5 py-2 disabled:bg-cream" value={l.description} onChange={(e) => setLine(i, { description: e.target.value })} /></td>
                  <td className="px-2 py-2"><input aria-label="Quantity" type="number" step="any" disabled={!editLines} className="h-10 w-full rounded-lg border border-line px-2 disabled:bg-cream" value={l.quantity} onChange={(e) => setLine(i, { quantity: Number(e.target.value) })} /></td>
                  <td className="px-2 py-2"><input aria-label="Unit price" type="number" step="any" disabled={!editLines} className="h-10 w-full rounded-lg border border-line px-2 disabled:bg-cream" value={l.unit_price} onChange={(e) => setLine(i, { unit_price: Number(e.target.value) })} /></td>
                  {canSeeMargin && <td className="px-2 py-2"><input aria-label="Unit cost" type="number" step="any" disabled={!editLines} placeholder="Artist cost" className="h-10 w-full rounded-lg border border-line px-2 disabled:bg-cream" value={l.unit_cost ?? ""} onChange={(e) => setLine(i, { unit_cost: e.target.value === "" ? null : Number(e.target.value) })} /></td>}
                  <td className="px-2 py-4 text-right font-semibold">{money(l.quantity * l.unit_price, sym)}</td>
                  <td className="px-2 py-2">{editLines && <div className="flex justify-end gap-1">
                    <button aria-label="Move up" disabled={i === 0} className="h-9 w-9 rounded-full border border-line disabled:opacity-30" onClick={() => move(i, -1)}>↑</button>
                    <button aria-label="Move down" disabled={i === lines.length - 1} className="h-9 w-9 rounded-full border border-line disabled:opacity-30" onClick={() => move(i, 1)}>↓</button>
                    <button aria-label="Remove line" className="h-9 w-9 rounded-full border border-line text-onyx-dark" onClick={() => { setLines(lines.filter((_, j) => j !== i)); setDirty(true); }}>×</button>
                  </div>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-start gap-6">
          {canSeeMargin && (
            <div className={`flex-[1_1_260px] rounded-xl p-4 text-sm ${t.sub > 0 && t.margin < minMargin ? "bg-[#F4D9D9] text-[#8A2B2B]" : "bg-cream"}`}>
              <p className="font-semibold">Margin {t.sub > 0 ? `${t.margin.toFixed(1)}%` : "—"} · profit {money(t.sub - t.cost, sym)}</p>
              <p className="text-xs">Costs {money(t.cost, sym)}. {t.sub > 0 && t.margin < minMargin ? `Below your ${minMargin}% minimum. Check the price before sending.` : `Minimum set to ${minMargin}% in Settings.`}</p>
            </div>
          )}
          <dl className="ml-auto grid min-w-[260px] grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm">
            <dt className="text-stone">Subtotal</dt><dd className="text-right">{money(t.sub, sym)}</dd>
            <dt className="text-stone">VAT{h.vat_applies ? ` ${h.vat_rate}%` : " (n/a)"}</dt><dd className="text-right">{money(t.vat, sym)}</dd>
            <dt className="font-semibold">Total</dt><dd className="text-right font-display text-xl">{doc.doc_type === "credit_note" ? "−" : ""}{money(t.total, sym)}</dd>
            {t.deposit !== null && <><dt className="text-stone">Deposit {h.deposit_pct}%</dt><dd className="text-right">{money(t.deposit, sym)}</dd></>}
            {h.currency !== "GBP" && h.fx_rate_to_base && <><dt className="text-stone">In GBP</dt><dd className="text-right">{money(t.sub * Number(h.fx_rate_to_base), "GBP")}</dd></>}
            {Number(h.amount_paid) > 0 && <><dt className="text-stone">Received</dt><dd className="text-right">{money(h.amount_paid, sym)}</dd></>}
          </dl>
        </div>
      </section>

      <section className="grid gap-4 rounded-[18px] bg-white p-6 sm:grid-cols-2">
        <div className={field}><label className={labelCls} htmlFor="d-notes">Notes on the document</label>
          <textarea id="d-notes" rows={4} disabled={!canEdit} className={`${inputCls} h-auto py-2.5`} value={h.notes} onChange={(e) => set("notes", e.target.value)} /></div>
        {doc.doc_type === "quote" && <div className={field}><label className={labelCls} htmlFor="d-canc">Cancellation terms</label>
          <textarea id="d-canc" rows={4} disabled={!canEdit} className={`${inputCls} h-auto py-2.5`} value={h.cancellation_terms} onChange={(e) => set("cancellation_terms", e.target.value)} /></div>}
      </section>

      {props.related.length > 0 && (
        <p className="text-sm text-stone">Linked: {props.related.map((r, i) => <span key={r.id}>{i > 0 && " · "}<Link href={`/documents/${r.id}`}>{r.label}</Link></span>)}</p>
      )}

      {canEdit && (
        <div className="sticky bottom-4 flex flex-wrap items-center gap-3 self-start rounded-full bg-white/95 p-2 pr-5 shadow-lg">
          <button className={btn.primary} disabled={pending || !dirty} onClick={() => save()}>{pending ? "Saving…" : dirty ? "Save changes" : "Saved"}</button>
          {msg && <span role={msg.bad ? "alert" : "status"} className={`text-sm ${msg.bad ? "text-onyx-dark" : "text-stone"}`}>{msg.text}</span>}
        </div>
      )}
      {!canEdit && msg && <p className="text-sm">{msg.text}</p>}
      <span className="sr-only">{DOC_LABEL[doc.doc_type]}</span>
    </div>
  );
}
