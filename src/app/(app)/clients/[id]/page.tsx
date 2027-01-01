import Link from "next/link";
import { notFound } from "next/navigation";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, PageHeader, statusTone } from "@/components/ui";
import { RecordForm, type Field } from "@/components/RecordForm";
import { DeleteButton } from "@/components/DeleteButton";
import { CURRENCIES, DOC_LABEL, STATUS_LABEL, fmtDate, fmtMonth, money } from "@/lib/format";
import { STATUSES, autoReason, groupIdOf, statusOf, type Activity } from "@/lib/clientStatus";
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
  { name: "last_contact_on", label: "Last contacted", type: "date" },
  { name: "is_primary", label: "Main point of contact", type: "checkbox" },
  { name: "is_commercial", label: "Commercial conversations and deals", type: "checkbox" },
  { name: "is_billing", label: "Billing contact", type: "checkbox" },
  { name: "active", label: "Still works there", type: "checkbox" },
  { name: "notes", label: "Notes", type: "textarea" },
];

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { canEdit } = await requireArea("clients");
  const supabase = await createClient();
  const { data: entity } = await supabase.from("billing_entities").select("*").eq("id", id).single();
  if (!entity) notFound();
  const e = entity as BillingEntity;
  const [{ data: brand }, { data: groups }, { data: contacts }, { data: jobs }, { data: docs }, { data: totals }, { data: stages }, { data: activity }] = await Promise.all([
    supabase.from("brands").select("*").eq("id", e.brand_id).single(),
    supabase.from("client_groups").select("*").order("name"),
    supabase.from("contacts").select("*").eq("billing_entity_id", id).order("active", { ascending: false }).order("is_primary", { ascending: false }).order("name"),
    supabase.from("jobs").select("*").eq("billing_entity_id", id).order("created_at", { ascending: false }),
    supabase.from("documents").select("*").eq("billing_entity_id", id).order("issue_date", { ascending: false }),
    supabase.from("document_totals").select("*"),
    supabase.from("pipeline_stages").select("id,name"),
    supabase.rpc("client_activity").eq("billing_entity_id", id).maybeSingle(),
  ]);
  const b = brand as Brand;
  const a = activity as Activity | null;
  const groupList = (groups ?? []) as Group[];
  const nameOfGroup = (gid: string | null | undefined) => groupList.find((g) => g.id === gid)?.name;
  const group = nameOfGroup(groupIdOf(e, b));
  const groupField: Field = {
    name: "group_id", label: "Group in this country", type: "select", hint: "Change it only if this country sits under a different group",
    placeholder: `Same as the brand (${nameOfGroup(b?.group_id) ?? "no group"})`, options: groupList.map((g) => ({ value: g.id, label: g.name })),
  };
  const decided = a ? a.quotes_accepted + a.quotes_rejected : 0;
  const facts: [string, string][] = a ? [
    ["Last work", a.last_work ? fmtDate(a.last_work) : "—"],
    ["Jobs, last 12 months", `${a.jobs_12m} (${a.jobs_prev_12m} the year before)`],
    ["Jobs in total", String(a.jobs_won)],
    ["Last quote", a.last_quote ? fmtDate(a.last_quote) : "—"],
    ["Quotes accepted", decided ? `${a.quotes_accepted} of ${decided}` : "—"],
    ...(a.invoiced_12m === null ? [] : [["Invoiced, last 12 months", `${money(a.invoiced_12m)} (${money(a.invoiced_prev_12m)} the year before)`] as [string, string]]),
  ] : [];
  const totalBy = Object.fromEntries(((totals ?? []) as DocTotals[]).map((t) => [t.document_id, t]));
  const stageName = Object.fromEntries((stages ?? []).map((s) => [s.id, s.name]));
  const lifetime = ((docs ?? []) as Doc[]).filter((d) => d.doc_type === "invoice" && d.status !== "void" && d.status !== "draft")
    .reduce((s, d) => s + Number(totalBy[d.id]?.subtotal_gbp ?? 0), 0);

  return (
    <>
      <PageHeader eyebrow={b?.name ?? "Client"} title={e.name}>
        {a && <Badge tone={statusOf(a.status).tone}>{statusOf(a.status).label}</Badge>}
        {group && <Badge tone="pink">{group}</Badge>}
        <Badge tone="dark">Lifetime invoiced {money(lifetime, "GBP")}</Badge>
      </PageHeader>
      {a && (
        <Card title="Account status">
          <p className="text-sm">{autoReason(a)}{e.status_override && <span className="text-stone"> The status was set by hand; the rules would say {statusOf(a.auto_status).label.toLowerCase()}.</span>}</p>
          <dl className="grid grid-cols-2 gap-4 text-sm lg:grid-cols-3">
            {facts.map(([k, v]) => <div key={k} className="flex flex-col gap-1"><dt className="text-xs text-stone">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
          </dl>
          {(canEdit || e.status_note) && (
            <details open={!!e.status_override}>
              <summary className="cursor-pointer text-sm font-semibold">Set the status by hand</summary>
              <div className="pt-4"><RecordForm table="billing_entities" id={e.id} initial={e} readOnly={!canEdit} cols={2} fields={[
                { name: "status_override", label: "Status", type: "select", placeholder: `Automatic (${statusOf(a.auto_status).label})`, options: STATUSES.map((s) => ({ value: s.key, label: s.label })) },
                { name: "status_note", label: "Why", placeholder: "e.g. Moved to another supplier", type: "text" },
              ]} /></div>
            </details>
          )}
        </Card>
      )}
      <div id="contacts" className="scroll-mt-6">
        <Card title="Points of contact">
          {(contacts ?? []).length === 0 ? <Empty>No contacts yet.</Empty> : (
            <ul className="flex flex-col divide-y divide-[#F1E9E2] text-sm">
              {((contacts ?? []) as Contact[]).map((c) => (
                <li key={c.id} className="flex flex-col gap-2 py-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`font-semibold ${c.active ? "" : "text-stone"}`}>{c.name}</span>
                    {c.role && <span className="text-stone">{c.role}</span>}
                    {c.is_primary && <Badge tone="dark">Main</Badge>}
                    {c.is_commercial && <Badge>Commercial</Badge>}
                    {c.is_billing && <Badge tone="pink">Billing</Badge>}
                    {!c.active && <Badge tone="bad">Left</Badge>}
                  </div>
                  <div className="flex flex-wrap gap-x-5 gap-y-1">
                    {c.email && <a href={`mailto:${c.email}`}>{c.email}</a>}
                    {c.phone && <a href={`tel:${c.phone}`}>{c.phone}</a>}
                    {c.last_contact_on && <span className="text-stone">Last contacted {fmtDate(c.last_contact_on)}</span>}
                  </div>
                  {c.notes && <p className="whitespace-pre-line text-xs text-stone">{c.notes}</p>}
                  {canEdit && (
                    <details>
                      <summary className="cursor-pointer text-xs font-semibold text-stone">Edit {c.name}</summary>
                      <div className="flex flex-col gap-3 pt-4">
                        <RecordForm table="contacts" id={c.id} initial={c} fields={contactFields} />
                        <div><DeleteButton table="contacts" id={c.id} label={`Remove ${c.name}?`} text="Remove contact" /></div>
                      </div>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          )}
          {canEdit && (
            <details className="rounded-xl border border-line p-4">
              <summary className="cursor-pointer text-sm font-semibold">+ Add contact</summary>
              <div className="pt-4"><RecordForm table="contacts" fixed={{ billing_entity_id: e.id, brand_id: e.brand_id }} initial={{ is_commercial: true, active: true }} fields={contactFields} submitLabel="Add contact" /></div>
            </details>
          )}
        </Card>
      </div>
      <Card title="Billing entity">
        <RecordForm table="billing_entities" id={e.id} initial={e} fields={[...entityFields.slice(0, 3), groupField, ...entityFields.slice(3)]} readOnly={!canEdit}
          deletable={{ redirectTo: "/clients", label: "Delete this billing entity? Only possible if it has no jobs or documents." }} />
      </Card>
      {b && (
        <Card title="Brand">
          <RecordForm table="brands" id={b.id} initial={b} readOnly={!canEdit} cols={2} fields={[
            { name: "name", label: "Brand name", required: true },
            { name: "group_id", label: "Usual group", type: "select", placeholder: "No group", options: groupList.map((g) => ({ value: g.id, label: g.name })) },
            { name: "notes", label: "Notes", type: "textarea" },
          ]} />
        </Card>
      )}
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
