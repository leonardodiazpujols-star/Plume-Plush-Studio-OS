import Link from "next/link";
import { notFound } from "next/navigation";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, PageHeader, Table, statusTone } from "@/components/ui";
import { RecordForm, type Field } from "@/components/RecordForm";
import { DeleteButton } from "@/components/DeleteButton";
import { CURRENCIES, DOC_LABEL, STATUS_LABEL, fmtDate, fmtMonth, money } from "@/lib/format";
import type { BillingEntity, Brand, Contact, Doc, DocTotals, Group, Job } from "@/lib/types";

const entityFields: Field[] = [
  { name: "name", label: "Billing entity name", required: true },
  { name: "legal_name", label: "Legal name (on invoices)" },
  { name: "country", label: "Country code" },
  { name: "currency", label: "Billing currency", type: "select", options: CURRENCIES.map((c) => ({ value: c, label: c })) },
  { name: "vat_no", label: "VAT / tax number" },
  { name: "payment_terms_days", label: "Payment terms (days)", type: "number" },
  { name: "address", label: "Invoice address", type: "textarea" },
  { name: "uk_vat_taxable", label: "Counts toward UK VAT limit", type: "checkbox" },
  { name: "po_required", label: "Needs a purchase order", type: "checkbox" },
  { name: "supplier_registered", label: "We're registered as their supplier", type: "checkbox" },
  { name: "supplier_portal", label: "Supplier portal (name or link)" },
  { name: "required_docs", label: "Documents they require", type: "textarea", placeholder: "e.g. Certificate of tax residence, insurance certificate" },
  { name: "aliases", label: "Other spellings (comma separated)", type: "tags", wide: true, hint: "Old names from the spreadsheet, so search finds them" },
];

const contactFields: Field[] = [
  { name: "name", label: "Name", required: true },
  { name: "role", label: "Role" },
  { name: "email", label: "Email", type: "email" },
  { name: "phone", label: "Phone" },
  { name: "is_billing", label: "Billing contact", type: "checkbox" },
];

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { canEdit } = await requireArea("clients");
  const supabase = await createClient();
  const { data: entity } = await supabase.from("billing_entities").select("*").eq("id", id).single();
  if (!entity) notFound();
  const e = entity as BillingEntity;
  const [{ data: brand }, { data: groups }, { data: contacts }, { data: jobs }, { data: docs }, { data: totals }, { data: stages }] = await Promise.all([
    supabase.from("brands").select("*").eq("id", e.brand_id).single(),
    supabase.from("client_groups").select("*").order("name"),
    supabase.from("contacts").select("*").eq("billing_entity_id", id).order("name"),
    supabase.from("jobs").select("*").eq("billing_entity_id", id).order("created_at", { ascending: false }),
    supabase.from("documents").select("*").eq("billing_entity_id", id).order("issue_date", { ascending: false }),
    supabase.from("document_totals").select("*"),
    supabase.from("pipeline_stages").select("id,name"),
  ]);
  const b = brand as Brand;
  const totalBy = Object.fromEntries(((totals ?? []) as DocTotals[]).map((t) => [t.document_id, t]));
  const stageName = Object.fromEntries((stages ?? []).map((s) => [s.id, s.name]));
  const lifetime = ((docs ?? []) as Doc[]).filter((d) => d.doc_type === "invoice" && d.status !== "void" && d.status !== "draft")
    .reduce((s, d) => s + Number(totalBy[d.id]?.subtotal_gbp ?? 0), 0);

  return (
    <>
      <PageHeader eyebrow={b?.name ?? "Client"} title={e.name}>
        <Badge tone="dark">Lifetime invoiced {money(lifetime, "GBP")}</Badge>
      </PageHeader>
      <Card title="Billing entity">
        <RecordForm table="billing_entities" id={e.id} initial={e} fields={entityFields} readOnly={!canEdit}
          deletable={{ redirectTo: "/clients", label: "Delete this billing entity? Only possible if it has no jobs or documents." }} />
      </Card>
      {b && (
        <Card title="Brand">
          <RecordForm table="brands" id={b.id} initial={b} readOnly={!canEdit} cols={2} fields={[
            { name: "name", label: "Brand name", required: true },
            { name: "group_id", label: "Group", type: "select", options: ((groups ?? []) as Group[]).map((g) => ({ value: g.id, label: g.name })) },
            { name: "notes", label: "Notes", type: "textarea" },
          ]} />
        </Card>
      )}
      <Card title="Contacts">
        {(contacts ?? []).length === 0 ? <Empty>No contacts yet.</Empty> : (
          <Table head={["Name", "Role", "Email", "Phone", ""]} minWidth={560}>
            {((contacts ?? []) as Contact[]).map((c) => (
              <tr key={c.id}>
                <td className="font-semibold">{c.name} {c.is_billing && <Badge tone="pink">Billing</Badge>}</td>
                <td>{c.role ?? "—"}</td>
                <td>{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : "—"}</td>
                <td>{c.phone ?? "—"}</td>
                <td className="text-right">{canEdit && <DeleteButton table="contacts" id={c.id} label={`Remove ${c.name}?`} />}</td>
              </tr>
            ))}
          </Table>
        )}
        {canEdit && (
          <details className="rounded-xl border border-line p-4">
            <summary className="cursor-pointer text-sm font-semibold">+ Add contact</summary>
            <div className="pt-4"><RecordForm table="contacts" fixed={{ billing_entity_id: e.id, brand_id: e.brand_id }} fields={contactFields} submitLabel="Add contact" /></div>
          </details>
        )}
      </Card>
      <div className="flex flex-wrap gap-6">
        <Card title="Jobs" className="flex-[1_1_380px]">
          {(jobs ?? []).length === 0 ? <Empty>No jobs yet.</Empty> : (
            <ul className="flex flex-col divide-y divide-[#F1E9E2] text-sm">
              {((jobs ?? []) as Job[]).map((j) => (
                <li key={j.id} className="flex items-center gap-3 py-2.5">
                  <Link href={`/pipeline/${j.id}`} className="flex-1 font-semibold text-charcoal">{j.title}</Link>
                  <span className="text-stone">{fmtMonth(j.event_month)}</span>
                  <Badge>{stageName[j.stage_id ?? ""] ?? "—"}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Quotes & invoices" className="flex-[1_1_380px]">
          {(docs ?? []).length === 0 ? <Empty>No documents yet.</Empty> : (
            <ul className="flex flex-col divide-y divide-[#F1E9E2] text-sm">
              {((docs ?? []) as Doc[]).map((d) => (
                <li key={d.id} className="flex items-center gap-3 py-2.5">
                  <Link href={`/documents/${d.id}`} className="flex-1 font-semibold text-charcoal">{DOC_LABEL[d.doc_type]} {d.number}</Link>
                  <span className="text-stone">{fmtDate(d.issue_date)}</span>
                  <span>{money(totalBy[d.id]?.total, d.currency)}</span>
                  <Badge tone={statusTone(d.status)}>{STATUS_LABEL[d.status]}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
