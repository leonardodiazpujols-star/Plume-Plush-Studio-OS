"use client";

import { useState, useTransition } from "react";
import { saveRecord } from "@/app/actions/records";
import { inputCls, labelCls } from "@/components/RecordForm";
import { btn } from "@/components/ui";
import type { StatusRules } from "@/lib/clientStatus";

const FIELDS: [keyof StatusRules, string][] = [
  ["active_months", "Active up to (months)"],
  ["slow_months", "Slow up to (months)"],
  ["dormant_months", "Dormant up to (months), then lost"],
];

export function StatusRulesForm({ initial }: { initial: StatusRules }) {
  const [v, setV] = useState(() => ({ active_months: String(initial.active_months), slow_months: String(initial.slow_months), dormant_months: String(initial.dormant_months) }));
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => {
      e.preventDefault();
      const value = { active_months: Number(v.active_months), slow_months: Number(v.slow_months), dormant_months: Number(v.dormant_months) };
      if (!(value.active_months < value.slow_months && value.slow_months < value.dormant_months)) return setMsg("Each number must be higher than the one before.");
      start(async () => {
        const r = await saveRecord("app_settings", { key: "client_status", value }, "client_status", "key");
        setMsg(r.error ?? "Saved. Every account is updated.");
      });
    }}>
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-3">
        {FIELDS.map(([k, label]) => (
          <div key={k} className="flex flex-col justify-end gap-2">
            <label htmlFor={k} className={labelCls}>{label}</label>
            <input id={k} type="number" min={1} step={1} required className={inputCls} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
          </div>
        ))}
      </fieldset>
      <div className="flex items-center gap-3">
        <button className={btn.small} disabled={pending}>{pending ? "Saving…" : "Save rules"}</button>
        {msg && <span role="status" className="text-sm text-stone">{msg}</span>}
      </div>
    </form>
  );
}
