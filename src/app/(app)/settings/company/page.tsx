import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card } from "@/components/ui";
import { RecordForm, type Field } from "@/components/RecordForm";
import { CURRENCIES } from "@/lib/format";
import type { BankAccount, BusinessEntity } from "@/lib/types";

const entityFields: Field[] = [
  { name: "name", label: "Company name", required: true },
  { name: "short_code", label: "Short code", required: true, hint: "Used in file names, e.g. PP UK" },
  { name: "company_no", label: "Company number" },
  { name: "vat_no", label: "VAT number" },
  { name: "vat_registered", label: "VAT registered", type: "checkbox" },
  { name: "address", label: "Address (printed on documents)", type: "textarea" },
];

export default async function CompanySettings() {
  const { canEdit } = await requireArea("settings");
  const supabase = await createClient();
  const [{ data: ents }, { data: banks }] = await Promise.all([
    supabase.from("business_entities").select("*").order("name"),
    supabase.from("bank_accounts").select("*").order("label"),
  ]);
  const entOpts = ((ents ?? []) as BusinessEntity[]).map((e) => ({ value: e.id, label: e.name }));
  const bankFields: Field[] = [
    { name: "label", label: "Name in the dropdown", required: true, placeholder: "e.g. Revolut GBP" },
    { name: "currency", label: "Currency", type: "select", options: CURRENCIES.map((c) => ({ value: c, label: c })) },
    { name: "entity_id", label: "Company", type: "select", options: entOpts },
    { name: "bank_name", label: "Bank name" },
    { name: "account_name", label: "Account name" },
    { name: "details", label: "Details printed on invoices", type: "textarea", placeholder: "Sort Code: …\nAccount No.: …\nIBAN: …\nBIC: …" },
    { name: "is_default", label: "Default account", type: "checkbox" },
    { name: "archived", label: "Archived (hide from dropdown)", type: "checkbox" },
  ];
  return (
    <>
      {((ents ?? []) as BusinessEntity[]).map((e) => (
        <Card key={e.id} title={e.name} aside={<Badge>Letterhead</Badge>}>
          <RecordForm table="business_entities" id={e.id} initial={e} fields={entityFields} readOnly={!canEdit} />
        </Card>
      ))}
      {canEdit && (
        <details className="rounded-[18px] bg-white p-6">
          <summary className="cursor-pointer font-display text-lg">+ Add another company (e.g. a UAE entity)</summary>
          <div className="pt-4"><RecordForm table="business_entities" fields={entityFields} submitLabel="Add company" /></div>
        </details>
      )}
      {((banks ?? []) as BankAccount[]).map((b) => (
        <Card key={b.id} title={`Bank account · ${b.label}`} aside={b.is_default ? <Badge tone="good">Default</Badge> : b.archived ? <Badge>Archived</Badge> : null}>
          <RecordForm table="bank_accounts" id={b.id} initial={b} fields={bankFields} readOnly={!canEdit} />
        </Card>
      ))}
      {canEdit && (
        <Card title="Add a bank account"><RecordForm table="bank_accounts" fields={bankFields} initial={{ currency: "GBP" }} submitLabel="Add account" /></Card>
      )}
    </>
  );
}
