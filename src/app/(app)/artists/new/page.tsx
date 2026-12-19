import { redirect } from "next/navigation";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { Card, PageHeader } from "@/components/ui";
import { RecordForm } from "@/components/RecordForm";
import type { Skill } from "@/lib/types";
import { artistFields } from "../fields";

export default async function NewArtistPage() {
  const { canEdit } = await requireArea("artists");
  if (!canEdit) redirect("/artists");
  const supabase = await createClient();
  const { data: skills } = await supabase.from("skills").select("*").order("sort");
  return (
    <>
      <PageHeader eyebrow="Artists" title="New artist" />
      <Card><RecordForm table="artists" fields={artistFields((skills ?? []) as Skill[])} initial={{ rate_currency: "GBP", active: true }} submitLabel="Create artist" redirectTo="/artists/{id}" /></Card>
    </>
  );
}
