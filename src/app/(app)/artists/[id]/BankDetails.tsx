"use client";

import { useState, useTransition } from "react";
import { readBankDetails, saveBankDetails, type BankDetails as BD } from "@/app/actions/artists";
import { inputCls, labelCls } from "@/components/RecordForm";
import { btn } from "@/components/ui";

const EMPTY: BD = { account_name: "", bank_name: "", sort_code: "", account_no: "", iban: "", swift: "" };
const LABELS: Record<keyof BD, string> = { account_name: "Account name", bank_name: "Bank", sort_code: "Sort code", account_no: "Account number", iban: "IBAN", swift: "SWIFT / BIC" };

export function BankDetails({ artistId }: { artistId: string }) {
  const [data, setData] = useState<BD | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!data) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button className={btn.ghost} disabled={pending} onClick={() => start(async () => {
          const res = await readBankDetails(artistId);
          if (res.error) return setMsg(res.error);
          setData({ ...EMPTY, ...(res.data ?? {}) });
        })}>Show bank details</button>
        <span className="text-xs text-stone">Opening them is recorded in the access log.</span>
        {msg && <span role="alert" className="text-sm text-onyx-dark">{msg}</span>}
      </div>
    );
  }
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await saveBankDetails(artistId, data); setMsg(r.error ?? "Saved"); }); }}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(Object.keys(LABELS) as (keyof BD)[]).map((k) => (
          <div key={k} className="flex flex-col gap-2">
            <label htmlFor={`bd-${k}`} className={labelCls}>{LABELS[k]}</label>
            <input id={`bd-${k}`} autoComplete="off" className={inputCls} value={data[k] ?? ""} onChange={(e) => setData({ ...data, [k]: e.target.value })} />
          </div>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <button className={btn.primary} disabled={pending}>Save bank details</button>
        <button type="button" className={btn.ghost} onClick={() => setData(null)}>Hide</button>
        {msg && <span className="text-sm text-stone">{msg}</span>}
      </div>
    </form>
  );
}
