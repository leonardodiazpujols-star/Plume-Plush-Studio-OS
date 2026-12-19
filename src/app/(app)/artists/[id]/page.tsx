import Link from "next/link";
import { notFound } from "next/navigation";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { hasFlag, levelFor } from "@/lib/permissions";
import { Badge, Card, Empty, PageHeader, Table } from "@/components/ui";
import { RecordForm } from "@/components/RecordForm";
import { fmtDate, money } from "@/lib/format";
import type { Artist, ArtistDoc, ArtistPayment, Booking, Skill } from "@/lib/types";
import { artistFields } from "../fields";
import { ArtistDocs } from "./ArtistDocs";
import { BankDetails } from "./BankDetails";

export default async function ArtistPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { profile, canEdit } = await requireArea("artists");
  const supabase = await createClient();
  const { data: artist } = await supabase.from("artists").select("*").eq("id", id).single();
  if (!artist) notFound();
  const a = artist as Artist;
  const seePayments = levelFor(profile, "payments") !== "none";
  const [{ data: skills }, { data: docs }, { data: bookings }, { data: payments }] = await Promise.all([
    supabase.from("skills").select("*").order("sort"),
    supabase.from("artist_documents").select("*").eq("artist_id", id).order("kind"),
    supabase.from("bookings").select("*, jobs(title)").eq("artist_id", id).order("starts_at", { ascending: false }).limit(50),
    seePayments ? supabase.from("artist_payments").select("*").eq("artist_id", id).order("payment_month", { ascending: false }) : Promise.resolve({ data: [] }),
  ]);
  const owed = ((payments ?? []) as ArtistPayment[]).filter((p) => !p.paid_on);

  return (
    <>
      <PageHeader eyebrow="Artist" title={a.name}>
        {!a.active && <Badge>Inactive</Badge>}
        {seePayments && owed.length > 0 && <Badge tone="warn">{owed.length} payment{owed.length > 1 ? "s" : ""} to make</Badge>}
      </PageHeader>
      <Card title="Profile">
        <RecordForm table="artists" id={a.id} initial={a} fields={artistFields((skills ?? []) as Skill[])} readOnly={!canEdit}
          deletable={{ redirectTo: "/artists", label: "Delete this artist? If they have bookings, mark them inactive instead." }} />
      </Card>
      <Card title="Compliance documents">
        <ArtistDocs artistId={a.id} docs={(docs ?? []) as ArtistDoc[]} canEdit={canEdit} />
      </Card>
      {hasFlag(profile, "bank") && (
        <Card title="Bank details"><BankDetails artistId={a.id} /></Card>
      )}
      <Card title="Bookings">
        {(bookings ?? []).length === 0 ? <Empty>No bookings yet.</Empty> : (
          <Table head={["Date", "Job", "Venue", "Fee"]} minWidth={520}>
            {((bookings ?? []) as (Booking & { jobs: { title: string } | null })[]).map((b) => (
              <tr key={b.id}>
                <td>{fmtDate(b.starts_at)}</td>
                <td><Link href={`/pipeline/${b.job_id}`} className="font-semibold text-charcoal">{b.jobs?.title ?? "Job"}</Link></td>
                <td>{b.venue ?? "—"}</td>
                <td>{hasFlag(profile, "margin") ? money(Number(b.artist_rate ?? 0) + Number(b.travel_fees ?? 0), b.artist_currency ?? "GBP") : "—"}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
