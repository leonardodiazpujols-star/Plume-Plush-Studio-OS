import { Placeholder } from "@/components/Placeholder";
import { requireArea } from "@/lib/session";

export default async function Page() {
  await requireArea("planning");
  return <Placeholder eyebrow="Bookings" title="Planning" text="Calendar and bookings per venue, date and artist." />;
}
