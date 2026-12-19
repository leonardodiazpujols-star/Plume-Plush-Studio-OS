import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { levelFor } from "@/lib/permissions";
import { Card, Table } from "@/components/ui";
import { RecordForm, type Field } from "@/components/RecordForm";
import { DeleteButton } from "@/components/DeleteButton";
import { CURRENCIES, money } from "@/lib/format";
import type { RateCardItem, Skill } from "@/lib/types";

export default async function RateSettings() {
  const { profile } = await requireArea("settings");
  const canDocs = levelFor(profile, "docs") === "edit";
  const canArtists = levelFor(profile, "artists") === "edit";
  const supabase = await createClient();
  const [{ data: rc }, { data: sk }] = await Promise.all([supabase.from("rate_card").select("*").order("sort"), supabase.from("skills").select("*").order("sort")]);
  const skills = (sk ?? []) as Skill[];
  const fields: Field[] = [
    { name: "label", label: "Item", required: true, placeholder: "e.g. Calligraphy, per hour" },
    { name: "skill_id", label: "Craft", type: "select", options: skills.map((s) => ({ value: s.id, label: s.name })) },
    { name: "unit", label: "Unit", type: "select", options: ["hour", "day", "item", "card", "guest"].map((u) => ({ value: u, label: u })) },
    { name: "price", label: "Client price", type: "number", required: true },
    { name: "currency", label: "Currency", type: "select", options: CURRENCIES.map((c) => ({ value: c, label: c })) },
    { name: "sort", label: "Order", type: "number" },
  ];
  return (
    <>
      <Card title="Rate card" aside={<span className="text-xs text-stone">Pick these when building a quote</span>}>
        <Table head={["Item", "Unit", "Price", ""]} minWidth={480}>
          {((rc ?? []) as RateCardItem[]).map((r) => (
            <tr key={r.id}>
              <td>
                <details><summary className="cursor-pointer font-semibold">{r.label}</summary>
                  <div className="py-3"><RecordForm table="rate_card" id={r.id} initial={r} fields={fields} readOnly={!canDocs} /></div></details>
              </td>
              <td>{r.unit}</td><td>{money(r.price, r.currency)}</td>
              <td className="text-right">{canDocs && <DeleteButton table="rate_card" id={r.id} label={`Remove ${r.label}?`} />}</td>
            </tr>
          ))}
        </Table>
        {canDocs && <details className="rounded-xl border border-line p-4"><summary className="cursor-pointer text-sm font-semibold">+ Add rate</summary>
          <div className="pt-4"><RecordForm table="rate_card" fields={fields} initial={{ unit: "hour", currency: "GBP" }} submitLabel="Add rate" /></div></details>}
      </Card>
      <Card title="Crafts">
        <ul className="flex flex-wrap gap-2">{skills.map((s) => <li key={s.id} className="rounded-full bg-cream px-3 py-1.5 text-sm">{s.name}</li>)}</ul>
        {canArtists && <RecordForm table="skills" fields={[{ name: "name", label: "New craft", required: true }, { name: "sort", label: "Order", type: "number" }]} initial={{ sort: skills.length + 1 }} submitLabel="Add craft" cols={2} />}
      </Card>
    </>
  );
}
