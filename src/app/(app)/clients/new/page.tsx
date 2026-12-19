import { redirect } from "next/navigation";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { Card, PageHeader } from "@/components/ui";
import { NewClientForm } from "./NewClientForm";

export default async function NewClientPage() {
  const { canEdit } = await requireArea("clients");
  if (!canEdit) redirect("/clients");
  const supabase = await createClient();
  const [{ data: brands }, { data: groups }] = await Promise.all([
    supabase.from("brands").select("name").order("name"),
    supabase.from("client_groups").select("name").order("name"),
  ]);
  return (
    <>
      <PageHeader eyebrow="Clients" title="New client" />
      <Card><NewClientForm brands={(brands ?? []).map((b) => b.name)} groups={(groups ?? []).map((g) => g.name)} /></Card>
    </>
  );
}
