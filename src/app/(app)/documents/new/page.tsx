import { redirect } from "next/navigation";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { entityLabels } from "@/lib/clients";
import { Card, PageHeader } from "@/components/ui";
import { NewDocForm } from "./NewDocForm";

export default async function NewDocPage({ searchParams }: { searchParams: Promise<{ type?: string; job?: string; client?: string }> }) {
  const { canEdit } = await requireArea("docs");
  if (!canEdit) redirect("/documents");
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ label }, { data: jobs }] = await Promise.all([
    entityLabels(supabase),
    supabase.from("jobs").select("id,title,billing_entity_id").eq("archived", false).order("created_at", { ascending: false }),
  ]);
  const clientOf = (jobs ?? []).find((j) => j.id === sp.job)?.billing_entity_id ?? sp.client;
  return (
    <>
      <PageHeader eyebrow="Quotes & Invoices" title={sp.type === "invoice" ? "New invoice" : "New quote"} />
      <Card>
        <NewDocForm type={sp.type === "invoice" ? "invoice" : "quote"} jobId={sp.job} clientId={clientOf ?? undefined}
          clients={Object.entries(label).map(([value, l]) => ({ value, label: l })).sort((a, b) => a.label.localeCompare(b.label))}
          jobs={(jobs ?? []).map((j) => ({ value: j.id, label: j.title, client: j.billing_entity_id }))} />
      </Card>
    </>
  );
}
