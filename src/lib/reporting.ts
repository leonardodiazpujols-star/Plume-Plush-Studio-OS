import type { SupabaseClient } from "@supabase/supabase-js";
import { entityLabels } from "@/lib/clients";
import type { Booking, Doc, DocTotals, Job } from "@/lib/types";

export type DocRow = Doc & { t: DocTotals; client: string; brand: string; craft: string; sign: 1 | -1 };

/** Every quote, invoice and credit note with totals, client, brand and craft. */
export async function loadDocs(supabase: SupabaseClient): Promise<DocRow[]> {
  const [{ data: docs }, { data: totals }, ents, { data: jobs }, { data: bookings }, { data: skills }] = await Promise.all([
    supabase.from("documents").select("*").neq("status", "void"),
    supabase.from("document_totals").select("*"),
    entityLabels(supabase),
    supabase.from("jobs").select("id,title"),
    supabase.from("bookings").select("job_id,skill_id"),
    supabase.from("skills").select("id,name"),
  ]);
  const tot = Object.fromEntries(((totals ?? []) as DocTotals[]).map((t) => [t.document_id, t]));
  const skillName = Object.fromEntries((skills ?? []).map((s) => [s.id, s.name]));
  const craftOf: Record<string, string> = {};
  const counts: Record<string, Record<string, number>> = {};
  for (const b of (bookings ?? []) as Pick<Booking, "job_id" | "skill_id">[]) {
    if (!b.skill_id) continue;
    counts[b.job_id] ??= {};
    counts[b.job_id][b.skill_id] = (counts[b.job_id][b.skill_id] ?? 0) + 1;
  }
  for (const [job, c] of Object.entries(counts)) craftOf[job] = skillName[Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]] ?? "Other";
  const brandOfEntity = Object.fromEntries(ents.entities.map((e) => [e.id, ents.brandName[e.brand_id] ?? e.name]));
  void (jobs as Job[] | null);
  return ((docs ?? []) as Doc[]).map((d) => ({
    ...d,
    t: tot[d.id] ?? { document_id: d.id, subtotal: 0, vat: 0, total: 0, cost: 0, subtotal_gbp: 0, cost_gbp: 0 },
    client: d.billing_entity_id ? ents.label[d.billing_entity_id] ?? "—" : "—",
    brand: d.billing_entity_id ? brandOfEntity[d.billing_entity_id] ?? "—" : "—",
    craft: d.job_id ? craftOf[d.job_id] ?? "Unassigned" : "Unassigned",
    sign: d.doc_type === "credit_note" ? -1 : 1,
  }));
}

export function sumBy<T>(rows: T[], key: (r: T) => string, val: (r: T) => number) {
  const out: Record<string, number> = {};
  for (const r of rows) out[key(r)] = (out[key(r)] ?? 0) + val(r);
  return Object.entries(out).sort((a, b) => b[1] - a[1]);
}
