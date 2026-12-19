import Link from "next/link";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { entityLabels } from "@/lib/clients";
import { Badge, Card, Empty, LinkButton, PageHeader, Table, Tabs, statusTone } from "@/components/ui";
import { STATUS_LABEL, fmtDate, money, today } from "@/lib/format";
import type { Doc, DocTotals } from "@/lib/types";

const TYPES = [
  { key: "quote", label: "Quotes" }, { key: "invoice", label: "Invoices" }, { key: "credit_note", label: "Credit notes" },
];

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ type?: string; status?: string }> }) {
  const { canEdit } = await requireArea("docs");
  const sp = await searchParams;
  const type = TYPES.some((t) => t.key === sp.type) ? sp.type! : "quote";
  const supabase = await createClient();
  let q = supabase.from("documents").select("*").eq("doc_type", type).order("number", { ascending: false });
  if (sp.status === "open") q = q.in("status", type === "quote" ? ["draft", "sent"] : ["draft", "sent", "overdue", "part_paid"]);
  else if (sp.status) q = q.eq("status", sp.status);
  const [{ data: docs }, { data: totals }, { label }] = await Promise.all([q, supabase.from("document_totals").select("*"), entityLabels(supabase)]);
  const tot = Object.fromEntries(((totals ?? []) as DocTotals[]).map((t) => [t.document_id, t]));
  const list = (docs ?? []) as Doc[];
  const sumGBP = list.filter((d) => d.status !== "void").reduce((s, d) => s + Number(tot[d.id]?.subtotal_gbp ?? 0), 0);
  const statuses = type === "quote" ? ["open", "accepted", "rejected", "expired"] : ["open", "paid", "overdue", "void"];

  return (
    <>
      <PageHeader eyebrow="Finance" title="Quotes & Invoices">
        {canEdit && <LinkButton kind="ghost" href="/documents/new?type=quote">+ New quote</LinkButton>}
        {canEdit && <LinkButton href="/documents/new?type=invoice">+ New invoice</LinkButton>}
      </PageHeader>
      <Tabs current={type} items={TYPES.map((t) => ({ key: t.key, label: t.label, href: `/documents?type=${t.key}` }))} />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link href={`/documents?type=${type}`} className={!sp.status ? "font-semibold text-charcoal" : ""}>All</Link>
        {statuses.map((s) => <Link key={s} href={`/documents?type=${type}&status=${s}`} className={sp.status === s ? "font-semibold text-charcoal" : ""}>· {s === "open" ? "Open" : STATUS_LABEL[s]}</Link>)}
        <span className="ml-auto text-stone">Total {money(sumGBP, "GBP")} excl. VAT</span>
      </div>
      <Card>
        {list.length === 0 ? <Empty>Nothing here yet.</Empty> : (
          <Table head={["Number", "Client", "Project", "Date", type === "quote" ? "Valid until" : "Pay by", "Total", "GBP", "Status"]} minWidth={860}>
            {list.map((d) => {
              const overdue = d.doc_type === "invoice" && d.pay_by && d.pay_by < today() && ["sent", "part_paid"].includes(d.status);
              return (
                <tr key={d.id}>
                  <td><Link href={`/documents/${d.id}`} className="font-semibold text-charcoal">{d.number}</Link></td>
                  <td>{d.billing_entity_id ? label[d.billing_entity_id] : "—"}</td>
                  <td className="max-w-[240px] truncate text-stone">{d.title || "—"}</td>
                  <td>{fmtDate(d.issue_date)}</td>
                  <td>{fmtDate(type === "quote" ? d.valid_until : d.pay_by)}</td>
                  <td>{money(tot[d.id]?.total, d.currency)}</td>
                  <td className="text-stone">{money(tot[d.id]?.subtotal_gbp, "GBP")}</td>
                  <td><Badge tone={overdue ? "bad" : statusTone(d.status)}>{overdue ? "Overdue" : STATUS_LABEL[d.status]}</Badge></td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>
    </>
  );
}
