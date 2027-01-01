import Link from "next/link";
import { notFound } from "next/navigation";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { hasFlag, levelFor } from "@/lib/permissions";
import { Badge, Card, Empty, PageHeader, Table } from "@/components/ui";
import { RecordForm } from "@/components/RecordForm";
import { fmtDate, money } from "@/lib/format";
import type { Artist, ArtistContact, ArtistDoc, ArtistPayment, Booking, Skill } from "@/lib/types";
import { artistFields, blacklistNames } from "../fields";
import { ArtistDocs } from "./ArtistDocs";
import { BankDetails } from "./BankDetails";
import { MergeArtist } from "./MergeArtist";
import { CONTACT_STATUS, LEVEL, instagramUrl } from "@/lib/artists";

export default async function ArtistPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { profile, canEdit } = await requireArea("artists");
  const supabase = await createClient();
  const { data: artist } = await supabase.from("artists").select("*").eq("id", id).single();
  if (!artist) notFound();
  const a = artist as Artist;
  const seePayments = levelFor(profile, "payments") !== "none";
  const [{ data: skills }, { data: docs }, { data: bookings }, { data: payments }, blacklists, { data: contacts }] = await Promise.all([
    supabase.from("skills").select("*").order("sort"),
    supabase.from("artist_documents").select("*").eq("artist_id", id).order("kind"),
    supabase.from("bookings").select("*, jobs(title)").eq("artist_id", id).order("starts_at", { ascending: false }).limit(50),
    seePayments ? supabase.from("artist_payments").select("*").eq("artist_id", id).order("payment_month", { ascending: false }) : Promise.resolve({ data: [] }),
    blacklistNames(supabase),
    supabase.from("artist_contacts").select("*, jobs(title), bookings(venue,starts_at)").eq("artist_id", id).neq("status", "confirmed").order("contacted_on", { ascending: false }).limit(50),
  ]);
  const igUrl = instagramUrl(a.instagram);
  const owed = ((payments ?? []) as ArtistPayment[]).filter((p) => !p.paid_on);

  return (
    <>
      <PageHeader eyebrow="Artist" title={a.name}>
        {a.level && <Badge tone={LEVEL[a.level].tone}>{LEVEL[a.level].label}</Badge>}
        {a.do_not_book && <Badge tone="bad">Do not book</Badge>}
        {a.blacklisted_by.length > 0 && <Badge tone="bad">Blacklisted by {a.blacklisted_by.join(", ")}</Badge>}
        {igUrl && <a href={igUrl} target="_blank" rel="noreferrer" className="text-sm font-semibold text-onyx-dark">Instagram</a>}
        {a.email && <a href={`mailto:${a.email}`} className="text-sm font-semibold text-onyx-dark">Email</a>}
        {a.portfolio_url && /^https?:/.test(a.portfolio_url) && <a href={a.portfolio_url} target="_blank" rel="noreferrer" className="text-sm font-semibold text-onyx-dark">Portfolio</a>}
        {!a.active && <Badge>Inactive</Badge>}
        {seePayments && owed.length > 0 && <Badge tone="warn">{owed.length} payment{owed.length > 1 ? "s" : ""} to make</Badge>}
      </PageHeader>
      <Card title="Profile">
        <RecordForm table="artists" id={a.id} initial={a} fields={artistFields((skills ?? []) as Skill[], blacklists)} readOnly={!canEdit}
          deletable={{ redirectTo: "/artists", label: "Delete this artist? If they have bookings, mark them inactive instead." }} />
      </Card>
      <Card title="Compliance documents">
        <ArtistDocs artistId={a.id} docs={(docs ?? []) as ArtistDoc[]} canEdit={canEdit} />
      </Card>
      {hasFlag(profile, "bank") && (
        <Card title="Bank details"><BankDetails artistId={a.id} /></Card>
      )}
      <Card title="Confirmed bookings">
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
      {(contacts ?? []).length > 0 && (
        <Card title="Also contacted for">
          <Table head={["Contacted", "Project", "Date and venue", "Answer"]} minWidth={520}>
            {((contacts ?? []) as (ArtistContact & { jobs: { title: string } | null; bookings: { venue: string | null; starts_at: string | null } | null })[]).map((c) => (
              <tr key={c.id}>
                <td>{fmtDate(c.contacted_on)}</td>
                <td><Link href={`/pipeline/${c.job_id}`} className="font-semibold text-charcoal">{c.jobs?.title ?? "Project"}</Link></td>
                <td>{c.bookings ? `${c.bookings.starts_at ? fmtDate(c.bookings.starts_at) : "No date"}, ${c.bookings.venue ?? "venue tbc"}` : "Whole project"}</td>
                <td><Badge tone={CONTACT_STATUS[c.status].tone}>{CONTACT_STATUS[c.status].label}</Badge></td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
      {canEdit && hasFlag(profile, "del") && (
        <Card title="Same person listed twice?"><MergeArtist id={a.id} name={a.name} /></Card>
      )}
    </>
  );
}
