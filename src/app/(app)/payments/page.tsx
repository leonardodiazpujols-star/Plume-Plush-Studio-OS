import { Placeholder } from "@/components/Placeholder";
import { requireArea } from "@/lib/session";

export default async function Page() {
  await requireArea("payments");
  return <Placeholder eyebrow="Finance" title="Artist Payments" text="Created automatically from bookings." />;
}
