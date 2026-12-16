import { Placeholder } from "@/components/Placeholder";
import { requireArea } from "@/lib/session";

export default async function Page() {
  await requireArea("clients");
  return <Placeholder eyebrow="CRM" title="Clients" text="Group, brand and billing entity, with contacts and history." />;
}
