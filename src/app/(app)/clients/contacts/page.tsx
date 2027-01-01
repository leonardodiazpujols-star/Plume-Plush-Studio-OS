import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { groupIdOf } from "@/lib/clientStatus";
import type { BillingEntity, Brand, Contact, Group } from "@/lib/types";
import { ClientTabs } from "../ClientTabs";
import { ContactsTable, type ContactRow } from "./ContactsTable";

export default async function ContactsPage() {
  await requireArea("clients");
  const supabase = await createClient();
  const [{ data: contacts }, { data: entities }, { data: brands }, { data: groups }] = await Promise.all([
    supabase.from("contacts").select("*").order("name"),
    supabase.from("billing_entities").select("id,name,brand_id,group_id"),
    supabase.from("brands").select("id,name,group_id"),
    supabase.from("client_groups").select("id,name"),
  ]);
  const entBy = Object.fromEntries(((entities ?? []) as Pick<BillingEntity, "id" | "name" | "brand_id" | "group_id">[]).map((e) => [e.id, e]));
  const brandBy = Object.fromEntries(((brands ?? []) as Pick<Brand, "id" | "name" | "group_id">[]).map((b) => [b.id, b]));
  const groupName = Object.fromEntries(((groups ?? []) as Pick<Group, "id" | "name">[]).map((g) => [g.id, g.name]));
  const rows: ContactRow[] = ((contacts ?? []) as Contact[]).map((c) => {
    const e = entBy[c.billing_entity_id ?? ""];
    const b = brandBy[e?.brand_id ?? c.brand_id ?? ""];
    const account = e?.name ?? b?.name ?? "—";
    const group = groupName[(e ? groupIdOf(e, b) : b?.group_id) ?? ""] ?? null;
    return { ...c, account, group, search: [c.name, c.role, c.email, account, b?.name, group].filter(Boolean).join(" ").toLowerCase() };
  }).sort((a, b) => a.account.localeCompare(b.account) || Number(b.is_primary) - Number(a.is_primary) || a.name.localeCompare(b.name));
  return (
    <>
      <PageHeader eyebrow="CRM" title="Points of contact" />
      <ClientTabs current="contacts" />
      <ContactsTable rows={rows} />
    </>
  );
}
