import Link from "next/link";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, LinkButton, PageHeader, Table } from "@/components/ui";
import type { BillingEntity, Brand, Group } from "@/lib/types";

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { canEdit } = await requireArea("clients");
  const { q = "" } = await searchParams;
  const supabase = await createClient();
  const [{ data: groups }, { data: brands }, { data: entities }, { data: jobs }] = await Promise.all([
    supabase.from("client_groups").select("*"),
    supabase.from("brands").select("*").order("name"),
    supabase.from("billing_entities").select("*").order("name"),
    supabase.from("jobs").select("billing_entity_id"),
  ]);
  const groupName = Object.fromEntries(((groups ?? []) as Group[]).map((g) => [g.id, g.name]));
  const jobCount: Record<string, number> = {};
  for (const j of jobs ?? []) if (j.billing_entity_id) jobCount[j.billing_entity_id] = (jobCount[j.billing_entity_id] ?? 0) + 1;

  const needle = q.toLowerCase();
  const byBrand = ((brands ?? []) as Brand[]).map((b) => ({
    brand: b,
    entities: ((entities ?? []) as BillingEntity[]).filter((e) => e.brand_id === b.id &&
      (!needle || [b.name, e.name, e.legal_name, ...(e.aliases ?? []), groupName[b.group_id ?? ""] ?? ""].join(" ").toLowerCase().includes(needle))),
  })).filter((x) => x.entities.length > 0 || (!needle && true));

  return (
    <>
      <PageHeader eyebrow="CRM" title="Clients">
        {canEdit && <LinkButton href="/clients/new">+ New client</LinkButton>}
      </PageHeader>
      <form className="flex max-w-md">
        <label className="sr-only" htmlFor="q">Search clients</label>
        <input id="q" name="q" defaultValue={q} placeholder="Search brand, entity, group or old spelling" className="h-11 w-full rounded-full border border-line bg-white px-4 text-sm" />
      </form>
      <Card>
        {byBrand.length === 0 ? <Empty>No clients yet. Add your first brand with “New client”.</Empty> : (
          <Table head={["Brand / billing entity", "Group", "Country", "Currency", "Procurement", "Jobs"]}>
            {byBrand.flatMap(({ brand, entities }) => [
              <tr key={brand.id} className="bg-cream/60">
                <td colSpan={6} className="font-display text-[15px]">{brand.name}</td>
              </tr>,
              ...entities.map((e) => (
                <tr key={e.id}>
                  <td className="pl-6"><Link href={`/clients/${e.id}`} className="font-semibold text-charcoal hover:text-onyx-dark">{e.name}</Link></td>
                  <td className="text-stone">{groupName[brand.group_id ?? ""] ?? "—"}</td>
                  <td>{e.country ?? "—"}</td>
                  <td>{e.currency}</td>
                  <td className="flex flex-wrap gap-1.5">
                    {e.po_required && <Badge tone="warn">PO needed</Badge>}
                    {e.supplier_registered ? <Badge tone="good">Supplier registered</Badge> : <Badge>Not registered</Badge>}
                    {!e.uk_vat_taxable && <Badge tone="pink">Outside UK VAT</Badge>}
                  </td>
                  <td>{jobCount[e.id] ?? 0}</td>
                </tr>
              )),
            ])}
          </Table>
        )}
      </Card>
    </>
  );
}
