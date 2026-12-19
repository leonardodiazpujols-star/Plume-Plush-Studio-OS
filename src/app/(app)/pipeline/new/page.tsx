import { redirect } from "next/navigation";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { entityLabels } from "@/lib/clients";
import { Card, PageHeader } from "@/components/ui";
import { RecordForm } from "@/components/RecordForm";
import { jobFields } from "../fields";

export default async function NewJobPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const { profile, canEdit } = await requireArea("pipeline");
  if (!canEdit) redirect("/pipeline");
  const { client } = await searchParams;
  const supabase = await createClient();
  const [{ label }, { data: stages }] = await Promise.all([entityLabels(supabase), supabase.from("pipeline_stages").select("id,name").order("sort")]);
  const ents = Object.entries(label).map(([value, l]) => ({ value, label: l })).sort((a, b) => a.label.localeCompare(b.label));
  return (
    <>
      <PageHeader eyebrow="Pipeline" title="New job" />
      <Card>
        <RecordForm table="jobs" submitLabel="Create job" redirectTo="/pipeline/{id}"
          fields={jobFields(ents, (stages ?? []).map((s) => ({ value: s.id, label: s.name })))}
          initial={{ stage_id: stages?.[0]?.id, est_currency: "GBP", billing_entity_id: client }}
          fixed={{ owner_id: profile.id }} />
        {ents.length === 0 && <p className="text-sm text-stone">Tip: add the client first under Clients, so you can pick it here.</p>}
      </Card>
    </>
  );
}
