import Link from "next/link";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { Card, Empty, PageHeader } from "@/components/ui";
import { RecordForm, type Field } from "@/components/RecordForm";
import { countryName, groupIdOf } from "@/lib/clientStatus";
import type { BillingEntity, Brand, Group } from "@/lib/types";
import { ClientTabs } from "../ClientTabs";

const fields: Field[] = [
  { name: "name", label: "Group name", required: true },
  { name: "notes", label: "Notes" },
];
type Ent = Pick<BillingEntity, "id" | "name" | "brand_id" | "group_id" | "country">;

export default async function GroupsPage() {
  const { canEdit } = await requireArea("clients");
  const supabase = await createClient();
  const [{ data: groups }, { data: brands }, { data: entities }] = await Promise.all([
    supabase.from("client_groups").select("*").order("name"),
    supabase.from("brands").select("*"),
    supabase.from("billing_entities").select("id,name,brand_id,group_id,country").order("name"),
  ]);
  const brandBy = Object.fromEntries(((brands ?? []) as Brand[]).map((b) => [b.id, b]));
  const members: Record<string, Ent[]> = {};
  for (const e of (entities ?? []) as Ent[]) (members[groupIdOf(e, brandBy[e.brand_id]) ?? "none"] ??= []).push(e);

  const list = (ents: Ent[]) => {
    const byCountry = new Map<string, Ent[]>();
    for (const e of ents) byCountry.set(countryName(e.country), [...(byCountry.get(countryName(e.country)) ?? []), e]);
    return (
      <dl className="grid gap-x-6 gap-y-2.5 text-sm sm:grid-cols-[170px_1fr]">
        {[...byCountry].sort((a, b) => a[0].localeCompare(b[0])).map(([c, es]) => (
          <div key={c} className="contents">
            <dt className="text-stone">{c}</dt>
            <dd className="flex flex-wrap gap-x-4 gap-y-1">{es.map((e) => <Link key={e.id} href={`/clients/${e.id}`} className="font-semibold text-charcoal hover:text-onyx-dark">{e.name}</Link>)}</dd>
          </div>
        ))}
      </dl>
    );
  };

  return (
    <>
      <PageHeader eyebrow="CRM" title="Groups" />
      <ClientTabs current="groups" />
      <p className="text-sm text-stone">An account follows its brand’s group. To put one country under a different group, open the account and change its group there.</p>
      {canEdit && (
        <details className="rounded-[18px] bg-white p-6">
          <summary className="cursor-pointer text-sm font-semibold">+ Add group</summary>
          <div className="pt-4"><RecordForm table="client_groups" fields={fields} cols={2} submitLabel="Add group" /></div>
        </details>
      )}
      {((groups ?? []) as Group[]).map((g) => (
        <Card key={g.id} title={g.name}>
          {g.notes && <p className="text-sm text-stone">{g.notes}</p>}
          {members[g.id] ? list(members[g.id]) : <Empty>No accounts in this group yet.</Empty>}
          {canEdit && (
            <details>
              <summary className="cursor-pointer text-xs font-semibold text-stone">Edit group</summary>
              <div className="pt-4"><RecordForm table="client_groups" id={g.id} initial={g} fields={fields} cols={2}
                deletable={{ redirectTo: "/clients/groups", label: `Delete ${g.name}? Only possible if no brand uses it.` }} /></div>
            </details>
          )}
        </Card>
      ))}
      {members.none && <Card title="No group">{list(members.none)}</Card>}
    </>
  );
}
