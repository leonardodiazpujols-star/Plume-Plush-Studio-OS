import { redirect } from "next/navigation";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { Card, PageHeader } from "@/components/ui";
import { RecordForm } from "@/components/RecordForm";
import type { Skill } from "@/lib/types";
import { artistFields, blacklistNames } from "../fields";

export default async function NewArtistPage() {
  const { canEdit } = await requireArea("artists");
  if (!canEdit) redirect("/artists");
  const supabase = await createClient();
  const [{ data: skills }, blacklists] = await Promise.all([supabase.from("skills").select("*").order("sort"), blacklistNames(supabase)]);
  return (
    <>
      <PageHeader eyebrow="Artists" title="New artist" />
      <Card><RecordForm table="artists" fields={artistFields((skills ?? []) as Skill[], blacklists)} initial={{ rate_currency: "GBP", active: true }} submitLabel="Create artist" redirectTo="/artists/{id}" /></Card>
    </>
  );
}
