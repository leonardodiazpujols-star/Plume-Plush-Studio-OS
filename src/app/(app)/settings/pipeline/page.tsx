import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { levelFor } from "@/lib/permissions";
import { Card } from "@/components/ui";
import { RecordForm, type Field } from "@/components/RecordForm";
import type { Stage } from "@/lib/types";

const fields: Field[] = [
  { name: "name", label: "Stage name", required: true },
  { name: "color", label: "Colour (hex)", placeholder: "#A77D8B" },
  { name: "sort", label: "Order", type: "number" },
  { name: "is_side_lane", label: "Side lane (rejected, cancelled…)", type: "checkbox" },
];

export default async function PipelineSettings() {
  const { profile } = await requireArea("settings");
  const canEdit = levelFor(profile, "pipeline") === "edit";
  const supabase = await createClient();
  const { data } = await supabase.from("pipeline_stages").select("*").order("sort");
  const stages = (data ?? []) as Stage[];
  return (
    <>
      <p className="text-sm text-stone">Rename, recolour or reorder the board&apos;s columns. Lower numbers come first. Stages named “Quote sent”, “Accepted…”, “Invoice sent”, “To chase” and “Paid” are moved to automatically when you change a document&apos;s status.</p>
      {stages.map((s) => (
        <Card key={s.id}>
          <div className="flex items-center gap-3"><span aria-hidden className="h-4 w-4 rounded-full" style={{ background: s.color }} /><span className="font-semibold">{s.name}</span></div>
          <RecordForm table="pipeline_stages" id={s.id} initial={s} fields={fields} readOnly={!canEdit} cols={3}
            deletable={{ redirectTo: "/settings/pipeline", label: "Delete this stage? Move its jobs first." }} />
        </Card>
      ))}
      {canEdit && <Card title="Add a stage"><RecordForm table="pipeline_stages" fields={fields} initial={{ color: "#A77D8B", sort: (stages.at(-1)?.sort ?? 0) + 1 }} submitLabel="Add stage" /></Card>}
    </>
  );
}
