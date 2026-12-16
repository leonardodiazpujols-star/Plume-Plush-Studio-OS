import { Placeholder } from "@/components/Placeholder";
import { requireArea } from "@/lib/session";

export default async function Page() {
  await requireArea("reports");
  return <Placeholder eyebrow="Insights" title="Reports" text="Revenue by month, brand and craft, confirmed quotes, pending invoices, margins and CSV export." />;
}
