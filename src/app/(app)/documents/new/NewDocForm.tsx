"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createDocument } from "@/app/actions/documents";
import { inputCls, labelCls } from "@/components/RecordForm";
import { btn } from "@/components/ui";

type Opt = { value: string; label: string; client?: string | null };

export function NewDocForm({ type, clients, jobs, jobId, clientId }: { type: "quote" | "invoice"; clients: Opt[]; jobs: Opt[]; jobId?: string; clientId?: string }) {
  const router = useRouter();
  const [t, setT] = useState(type);
  const [client, setClient] = useState(clientId ?? "");
  const [job, setJob] = useState(jobId ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const jobOpts = jobs.filter((j) => !client || j.client === client);
  return (
    <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); start(async () => {
      const r = await createDocument({ type: t, jobId: job || null, billingEntityId: client || null });
      if (r.error) return setError(r.error);
      router.push(`/documents/${r.id}`);
    }); }}>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-2"><label htmlFor="nt" className={labelCls}>Type</label>
          <select id="nt" className={inputCls} value={t} onChange={(e) => setT(e.target.value as "quote" | "invoice")}><option value="quote">Quote</option><option value="invoice">Invoice</option></select></div>
        <div className="flex flex-col gap-2"><label htmlFor="nc" className={labelCls}>Client</label>
          <select id="nc" className={inputCls} value={client} onChange={(e) => { setClient(e.target.value); setJob(""); }}>
            <option value="">Choose…</option>{clients.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></div>
        <div className="flex flex-col gap-2"><label htmlFor="nj" className={labelCls}>Job (optional)</label>
          <select id="nj" className={inputCls} value={job} onChange={(e) => { setJob(e.target.value); const j = jobs.find((x) => x.value === e.target.value); if (j?.client) setClient(j.client); }}>
            <option value="">No job</option>{jobOpts.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></div>
      </div>
      <p className="text-xs text-stone">The next number is assigned when you click Create. Currency, bank account and payment terms come from the client.</p>
      <div className="flex items-center gap-3">
        <button className={btn.primary} disabled={pending}>{pending ? "Creating…" : `Create ${t}`}</button>
        {error && <span role="alert" className="text-sm text-onyx-dark">{error}</span>}
      </div>
    </form>
  );
}
