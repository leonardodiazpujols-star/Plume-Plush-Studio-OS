import { Placeholder } from "@/components/Placeholder";
import { requireArea } from "@/lib/session";

export default async function Page() {
  await requireArea("artists");
  return <Placeholder eyebrow="Talent" title="Artists" text="Artist profiles, skills, rates and compliance documents." />;
}
