import { Placeholder } from "@/components/Placeholder";
import { requireArea } from "@/lib/session";

export default async function Page() {
  await requireArea("docs");
  return <Placeholder eyebrow="Finance" title="Quotes & Invoices" text="Line-item builder, bank account dropdown, PDFs and numbering." />;
}
