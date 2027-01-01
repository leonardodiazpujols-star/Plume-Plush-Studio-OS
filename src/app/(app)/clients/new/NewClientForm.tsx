"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createClientEntity } from "@/app/actions/clients";
import { inputCls, labelCls } from "@/components/RecordForm";
import { btn } from "@/components/ui";
import { CURRENCIES } from "@/lib/format";

export function NewClientForm({ brands, groups }: { brands: string[]; groups: string[] }) {
  const router = useRouter();
  const [v, setV] = useState({ groupName: "", brandName: "", entityName: "", country: "GB", currency: "GBP", uk_vat_taxable: true, po_required: false });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = await createClientEntity(v);
      if (res.error) return setError(res.error);
      router.push(`/clients/${res.id}`);
    });
  }
  const field = (name: keyof typeof v, label: string, list?: string, hint?: string) => (
    <div className="flex flex-col gap-2">
      <label htmlFor={name} className={labelCls}>{label}</label>
      <input id={name} list={list} className={inputCls} value={v[name] as string} onChange={(e) => setV({ ...v, [name]: e.target.value })} />
      {hint && <span className="text-xs text-stone">{hint}</span>}
    </div>
  );

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <datalist id="brands">{brands.map((b) => <option key={b} value={b} />)}</datalist>
      <datalist id="groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {field("groupName", "Group (optional)", "groups", "The group in this country. It can differ from the brand's usual group")}
        {field("brandName", "Brand *", "brands", "Pick an existing brand or type a new one")}
        {field("entityName", "Billing entity", undefined, "e.g. LV UK, LV Dubai. Leave empty to use the brand name")}
        {field("country", "Country code", undefined, "GB, AE, DE, FR, IT, KW, SA…")}
        <div className="flex flex-col gap-2">
          <label htmlFor="currency" className={labelCls}>Billing currency</label>
          <select id="currency" className={inputCls} value={v.currency} onChange={(e) => setV({ ...v, currency: e.target.value })}>
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div className="flex flex-col justify-end gap-2 text-sm">
          <label className="flex items-center gap-2.5"><input type="checkbox" className="h-[18px] w-[18px] accent-onyx-dark" checked={v.uk_vat_taxable} onChange={(e) => setV({ ...v, uk_vat_taxable: e.target.checked })} />Counts toward UK VAT limit</label>
          <label className="flex items-center gap-2.5"><input type="checkbox" className="h-[18px] w-[18px] accent-onyx-dark" checked={v.po_required} onChange={(e) => setV({ ...v, po_required: e.target.checked })} />Needs a purchase order</label>
        </div>
      </div>
      <p className="text-xs text-stone">Services billed to companies outside the UK are normally outside UK VAT. Check with your accountant if unsure.</p>
      <div className="flex items-center gap-3">
        <button className={btn.primary} disabled={pending}>{pending ? "Saving…" : "Create client"}</button>
        {error && <span role="alert" className="text-sm text-onyx-dark">{error}</span>}
      </div>
    </form>
  );
}
