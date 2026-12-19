import Link from "next/link";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { hasFlag } from "@/lib/permissions";
import { loadDocs, sumBy } from "@/lib/reporting";
import { Badge, Card, Empty, PageHeader, Stat, Table, Tabs, btn, statusTone } from "@/components/ui";
import { HBars, MonthBars } from "@/components/Bars";
import { STATUS_LABEL, fmtDate, money, today } from "@/lib/format";

const TABS = [
  { key: "revenue", label: "Revenue" }, { key: "quotes", label: "Confirmed quotes" }, { key: "pending", label: "Pending invoices" },
  { key: "margins", label: "Margins" }, { key: "vat", label: "UK VAT watch" },
];

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ tab?: string; year?: string }> }) {
  const { profile } = await requireArea("reports");
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp.tab) ? sp.tab! : "revenue";
  const year = sp.year ?? today().slice(0, 4);
  const canMargin = hasFlag(profile, "margin");
  const canExport = hasFlag(profile, "export");
  const supabase = await createClient();
  const docs = await loadDocs(supabase);
  const { data: vat } = await supabase.from("vat_watch").select("*").maybeSingle();

  const invoiced = docs.filter((d) => (d.doc_type === "invoice" || d.doc_type === "credit_note") && d.status !== "draft" && d.issue_date.startsWith(year));
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
  const byMonth = months.map((m) => ({ month: m, value: invoiced.filter((d) => d.issue_date.startsWith(m)).reduce((s, d) => s + d.sign * Number(d.t.subtotal_gbp), 0), highlight: m === today().slice(0, 7) }));
  const totalYear = byMonth.reduce((s, m) => s + m.value, 0);
  const paidYear = invoiced.filter((d) => d.status === "paid").reduce((s, d) => s + d.sign * Number(d.t.subtotal_gbp), 0);
  const accepted = docs.filter((d) => d.doc_type === "quote" && d.status === "accepted");
  const pending = docs.filter((d) => d.doc_type === "invoice" && ["sent", "overdue", "part_paid"].includes(d.status));
  const pendingGBP = pending.reduce((s, d) => s + (Number(d.t.total) - Number(d.amount_paid)) * Number(d.fx_rate_to_base ?? 1), 0);

  return (
    <>
      <PageHeader eyebrow="Insights" title="Reports">
        <form className="flex items-center gap-2">
          <input type="hidden" name="tab" value={tab} />
          <label htmlFor="year" className="sr-only">Year</label>
          <select id="year" name="year" defaultValue={year} className="h-11 rounded-full border border-line bg-white px-4 text-sm">
            {[0, 1, 2, 3].map((i) => String(Number(today().slice(0, 4)) - i)).map((y) => <option key={y}>{y}</option>)}
          </select>
          <button className={btn.ghost}>Show</button>
        </form>
        {canExport && <a className={btn.primary} href={`/reports/export?kind=documents&year=${year}`}>Export CSV</a>}
      </PageHeader>
      <Tabs current={tab} items={TABS.filter((t) => t.key !== "margins" || canMargin).map((t) => ({ key: t.key, label: t.label, href: `/reports?tab=${t.key}&year=${year}` }))} />

      {tab === "revenue" && <>
        <section className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
          <Stat label={`Invoiced ${year}`} value={money(totalYear, "GBP", { compact: true })} sub="Excl. VAT, minus credit notes, in GBP" />
          <Stat label={`Paid ${year}`} value={money(paidYear, "GBP", { compact: true })} />
          <Stat dark label="Pending now" value={money(pendingGBP, "GBP", { compact: true })} sub={`${pending.length} invoices`} />
        </section>
        <Card title="Invoiced by month"><MonthBars data={byMonth} label={`Invoiced revenue by month in ${year}`} /></Card>
        <div className="flex flex-wrap gap-6">
          <Card title="By brand" className="flex-[1_1_380px]"><HBars rows={sumBy(invoiced, (d) => d.brand, (d) => d.sign * Number(d.t.subtotal_gbp)).slice(0, 15)} /></Card>
          <Card title="By craft" className="flex-[1_1_380px]"><HBars rows={sumBy(invoiced, (d) => d.craft, (d) => d.sign * Number(d.t.subtotal_gbp))} /></Card>
        </div>
      </>}

      {tab === "quotes" && (
        <Card title="Confirmed quotes" aside={<span className="text-sm text-stone">{money(accepted.reduce((s, d) => s + Number(d.t.subtotal_gbp), 0), "GBP")}</span>}>
          {accepted.length === 0 ? <Empty>No accepted quotes yet.</Empty> : (
            <Table head={["Quote", "Client", "Project", "Date", "Amount", "GBP"]}>
              {accepted.map((d) => (
                <tr key={d.id}><td><Link href={`/documents/${d.id}`} className="font-semibold text-charcoal">{d.number}</Link></td><td>{d.client}</td>
                  <td className="text-stone">{d.title || "—"}</td><td>{fmtDate(d.issue_date)}</td><td>{money(d.t.total, d.currency)}</td><td>{money(d.t.subtotal_gbp, "GBP")}</td></tr>
              ))}
            </Table>
          )}
        </Card>
      )}

      {tab === "pending" && (
        <Card title="Pending invoices" aside={<span className="text-sm text-stone">{money(pendingGBP, "GBP")} outstanding</span>}>
          {pending.length === 0 ? <Empty>Nothing outstanding.</Empty> : (
            <Table head={["Invoice", "Client", "Issued", "Pay by", "Outstanding", "GBP", "Status"]}>
              {pending.sort((a, b) => (a.pay_by ?? "").localeCompare(b.pay_by ?? "")).map((d) => {
                const late = d.pay_by && d.pay_by < today();
                const out = Number(d.t.total) - Number(d.amount_paid);
                return (
                  <tr key={d.id}><td><Link href={`/documents/${d.id}`} className="font-semibold text-charcoal">{d.number}</Link></td><td>{d.client}</td>
                    <td>{fmtDate(d.issue_date)}</td><td>{fmtDate(d.pay_by)}</td><td>{money(out, d.currency)}</td><td>{money(out * Number(d.fx_rate_to_base ?? 1), "GBP")}</td>
                    <td><Badge tone={late ? "bad" : statusTone(d.status)}>{late ? "Overdue" : STATUS_LABEL[d.status]}</Badge></td></tr>
                );
              })}
            </Table>
          )}
        </Card>
      )}

      {tab === "margins" && canMargin && (() => {
        const rows = invoiced.filter((d) => d.doc_type === "invoice");
        const sales = rows.reduce((s, d) => s + Number(d.t.subtotal_gbp), 0);
        const cost = rows.reduce((s, d) => s + Number(d.t.cost_gbp), 0);
        return <>
          <section className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
            <Stat label="Sales" value={money(sales, "GBP", { compact: true })} />
            <Stat label="Costs on invoices" value={money(cost, "GBP", { compact: true })} />
            <Stat dark label="Margin" value={sales ? `${(((sales - cost) / sales) * 100).toFixed(1)}%` : "—"} sub={money(sales - cost, "GBP")} />
          </section>
          <Card title="By invoice">
            <p className="text-xs text-stone">Uses the “unit cost” on each invoice line. Lines with no cost count as pure margin.</p>
            {rows.length === 0 ? <Empty>No invoices this year.</Empty> : (
              <Table head={["Invoice", "Client", "Sales", "Cost", "Margin"]}>
                {rows.map((d) => {
                  const m = Number(d.t.subtotal_gbp) ? ((Number(d.t.subtotal_gbp) - Number(d.t.cost_gbp)) / Number(d.t.subtotal_gbp)) * 100 : 0;
                  return <tr key={d.id}><td><Link href={`/documents/${d.id}`} className="font-semibold text-charcoal">{d.number}</Link></td><td>{d.client}</td>
                    <td>{money(d.t.subtotal_gbp, "GBP")}</td><td>{money(d.t.cost_gbp, "GBP")}</td><td><Badge tone={m < 0 ? "bad" : m < 30 ? "warn" : "good"}>{m.toFixed(1)}%</Badge></td></tr>;
                })}
              </Table>
            )}
          </Card>
        </>;
      })()}

      {tab === "vat" && (
        <Card title="UK VAT watch (rolling 12 months)">
          <p className="text-sm">UK-taxable invoices in the last 12 months: <strong>{money(vat?.rolling_12m_gbp ?? 0, "GBP")}</strong> of the {money(vat?.threshold_gbp ?? 90000, "GBP")} registration limit.</p>
          <div className="h-4 rounded-full bg-cream"><div className={`h-4 rounded-full ${Number(vat?.rolling_12m_gbp ?? 0) >= Number(vat?.warning_gbp ?? 75000) ? "bg-[#B3261E]" : "bg-onyx"}`} style={{ width: `${Math.min(100, (Number(vat?.rolling_12m_gbp ?? 0) / Number(vat?.threshold_gbp ?? 90000)) * 100)}%` }} /></div>
          <p className="text-xs text-stone">Counts invoices to billing entities marked “Counts toward UK VAT limit”, minus credit notes. Once over the limit you must register with HMRC within 30 days. Confirm with your accountant.</p>
        </Card>
      )}
    </>
  );
}
