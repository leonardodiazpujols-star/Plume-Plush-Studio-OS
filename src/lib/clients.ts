import type { SupabaseClient } from "@supabase/supabase-js";

/** id -> "Brand · Entity" label for every billing entity (entity name alone when it already includes the brand). */
export async function entityLabels(supabase: SupabaseClient) {
  const [{ data: brands }, { data: ents }] = await Promise.all([
    supabase.from("brands").select("id,name"),
    supabase.from("billing_entities").select("id,name,brand_id,po_required,currency,payment_terms_days,uk_vat_taxable").order("name"),
  ]);
  const brandName = Object.fromEntries((brands ?? []).map((b) => [b.id, b.name as string]));
  const label: Record<string, string> = {};
  for (const e of ents ?? []) {
    const b = brandName[e.brand_id] ?? "";
    label[e.id] = e.name.toLowerCase().includes(b.toLowerCase().split(" ")[0]) || !b ? e.name : `${b} · ${e.name}`;
  }
  return { label, entities: ents ?? [], brandName };
}
