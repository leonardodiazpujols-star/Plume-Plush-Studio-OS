import { Placeholder } from "@/components/Placeholder";
import { requireArea } from "@/lib/session";

export default async function Page() {
  await requireArea("pipeline");
  return <Placeholder eyebrow="Jobs" title="Pipeline" text="The drag-and-drop Kanban board is next on the list." />;
}
