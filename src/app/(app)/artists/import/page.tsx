import { redirect } from "next/navigation";
import { requireArea } from "@/lib/session";
import { Card, PageHeader } from "@/components/ui";
import { ImportArtists } from "./ImportArtists";

export const maxDuration = 60;

export default async function ImportArtistsPage() {
  const { canEdit } = await requireArea("artists");
  if (!canEdit) redirect("/artists");
  return (
    <>
      <PageHeader eyebrow="Artists" title="Import artists" />
      <Card>
        <p className="text-sm text-stone">Choose an artist file (.csv). Artists who are already here, matched by email, Instagram or full name, only get their empty fields filled in. Nothing you have entered is overwritten.</p>
        <ImportArtists />
      </Card>
    </>
  );
}
