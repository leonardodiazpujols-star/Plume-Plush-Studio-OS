"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveRecord } from "@/app/actions/records";
import { inputCls, labelCls } from "@/components/RecordForm";
import { btn } from "@/components/ui";

type Alerts = { quote_no_reply_days: number; event_no_artist_days: number; compliance_open_days: number };

export function AppSettingsForm({ initial, canEdit }: { initial: { min_margin_pct: number; quote_validity_days: number; cancellation_terms: string; vat_threshold_gbp: number; vat_warning_gbp: number; alerts: Alerts }; canEdit: boolean }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const num = (k: keyof typeof v, label: string, hint?: string) => (
    <div className="flex flex-col gap-2"><label htmlFor={k} className={labelCls}>{label}</label>
      <input id={k} type="number" className={inputCls} value={v[k] as number} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })} />
      {hint && <span className="text-xs text-stone">{hint}</span>}</div>
  );
  const al = (k: keyof Alerts, label: string) => (
    <div className="flex flex-col gap-2"><label htmlFor={k} className={labelCls}>{label}</label>
      <input id={k} type="number" className={inputCls} value={v.alerts[k]} onChange={(e) => setV({ ...v, alerts: { ...v.alerts, [k]: Number(e.target.value) } })} /></div>
  );
  return (
    <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); start(async () => {
      for (const [key, value] of Object.entries(v)) {
        const r = await saveRecord("app_settings", { key, value }, key, "key");
        if (r.error) { const ins = await saveRecord("app_settings", { key, value }); if (ins.error) return setMsg(ins.error); }
      }
      setMsg("Saved"); router.refresh();
    }); }}>
      <fieldset disabled={!canEdit || pending} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {num("min_margin_pct", "Minimum margin %", "Quotes below this show a red warning")}
        {num("quote_validity_days", "Quotes valid for (days)")}
        {num("vat_threshold_gbp", "UK VAT limit (£)")}
        {num("vat_warning_gbp", "Warn me at (£)")}
        {al("quote_no_reply_days", "Chase quotes after (days)")}
        {al("event_no_artist_days", "Warn if no artist (days before)")}
        {al("compliance_open_days", "Warn if checklist open (days before)")}
        <div className="flex flex-col gap-2 sm:col-span-full"><label htmlFor="ct" className={labelCls}>Default cancellation terms on quotes</label>
          <textarea id="ct" rows={3} className={`${inputCls} h-auto py-2.5`} value={v.cancellation_terms} onChange={(e) => setV({ ...v, cancellation_terms: e.target.value })} /></div>
      </fieldset>
      {canEdit && <div className="flex items-center gap-3"><button className={btn.primary} disabled={pending}>Save defaults</button>{msg && <span className="text-sm text-stone">{msg}</span>}</div>}
    </form>
  );
}
