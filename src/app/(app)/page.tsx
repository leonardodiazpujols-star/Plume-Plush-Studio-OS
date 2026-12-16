import { Placeholder } from "@/components/Placeholder";
import { requireArea } from "@/lib/session";

export default async function Page() {
  await requireArea("dashboard");
  return <Placeholder eyebrow="Studio OS" title="Dashboard" text="Headline figures, the FX strip, revenue chart and pipeline come next." />;
}
