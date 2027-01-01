import Link from "next/link";
import { notFound } from "next/navigation";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { hasFlag, levelFor } from "@/lib/permissions";
import { entityLabels } from "@/lib/clients";
import { Badge, Card, Empty, LinkButton, PageHeader, statusTone } from "@/components/ui";
import { RecordForm } from "@/components/RecordForm";
import { DOC_LABEL, STATUS_LABEL, fmtDate, money } from "@/lib/format";
import { ArtistContacts, type ContactRow } from "@/components/ArtistContacts";
import { BOOKING_STAGE } from "@/lib/artists";
import type { Booking, Doc, DocTotals, Job, Skill } from "@/lib/types";
import { CHECKS, bookingFields, jobFields } from "../fields";
import { JobActions } from "@/components/JobActions";
import { JobLock } from "./JobLock";
import { ArtistMessages } from "@/components/notify/ArtistMessages";
import type { JobAction } from "@/lib/actions";

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { profile, canEdit } = await requireArea("pipeline");
  const supabase = await createClient();
  const { data: job } = await supabase.from("jobs").select("*").eq("id", id).single();
  if (!job) notFound();
  const j = job as Job;
  const seeDocs = levelFor(profile, "docs") !== "none";
  const editDocs = levelFor(profile, "docs") === "edit";
  const editPlanning = levelFor(profile, "planning") === "edit";
  const showFees = hasFlag(profile, "margin");

  const [{ label, entities, brandName }, { data: stages }, { data: bookings }, { data: contactRows }, { data: skills }, { data: docs }, { data: totals }] = await Promise.all([
    entityLabels(supabase),
    supabase.from("pipeline_stages").select("id,name").order("sort"),
    supabase.from("bookings").select("*").eq("job_id", id).order("starts_at"),
    supabase.from("artist_contacts").select("*, artists(name,email,phone)").eq("job_id", id).order("created_at"),
    supabase.from("skills").select("*").order("sort"),
    seeDocs ? supabase.from("documents").select("*").eq("job_id", id).order("created_at") : Promise.resolve({ data: [] }),
    seeDocs ? supabase.from("document_totals").select("*") : Promise.resolve({ data: [] }),
  ]);
  const bks = (bookings ?? []) as Booking[];
  const [{ data: acts }, { data: people }] = await Promise.all([
    supabase.from("job_actions").select("*").eq("job_id", id).order("created_at"),
    supabase.from("profiles").select("id,full_name,email").eq("active", true).order("full_name"),
  ]);
  const peopleList = ((people ?? []) as { id: string; full_name: string; email: string }[]).map((p) => ({ id: p.id, full_name: p.full_name || p.email.split("@")[0] }));

  // Double-booking check: same artist, overlapping time, another job
  const artistIds = [...new Set(bks.map((b) => b.artist_id).filter(Boolean))] as string[];
  const { data: others } = artistIds.length
    ? await supabase.from("bookings").select("id,artist_id,starts_at,ends_at,job_id").in("artist_id", artistIds).neq("job_id", id)
    : { data: [] as Booking[] };
  const clash = (b: Booking) => (others ?? []).some((o) => o.artist_id === b.artist_id && o.starts_at && b.starts_at &&
    new Date(o.starts_at) < new Date(b.ends_at ?? b.starts_at) && new Date(o.ends_at ?? o.starts_at) > new Date(b.starts_at) ||
    (o.artist_id === b.artist_id && o.starts_at?.slice(0, 10) === b.starts_at?.slice(0, 10)));

  const contacts = (contactRows ?? []) as ContactRow[];
  const brand = brandName[entities.find((e) => e.id === j.billing_entity_id)?.brand_id ?? ""] ?? null;
  const skillOpts = ((skills ?? []) as Skill[]).map((s) => ({ value: s.id, label: s.name }));
  const ents = Object.entries(label).map(([value, l]) => ({ value, label: l })).sort((a, b) => a.label.localeCompare(b.label));
  const totalBy = Object.fromEntries(((totals ?? []) as DocTotals[]).map((t) => [t.document_id, t]));

  return (
    <>
      <PageHeader eyebrow={j.billing_entity_id ? label[j.billing_entity_id] ?? "Job" : "Job"} title={j.title}>
        {editDocs && <LinkButton kind="ghost" href={`/documents/new?type=quote&job=${j.id}`}>+ Quote</LinkButton>}
        {editDocs && <LinkButton kind="ghost" href={`/documents/new?type=invoice&job=${j.id}`}>+ Invoice</LinkButton>}
      </PageHeader>
      <Card title="Next actions" aside={<span className="text-xs text-stone">Deadlines and reminders show on the board and the dashboard</span>}>
        <JobActions jobId={j.id} actions={(acts ?? []) as JobAction[]} people={peopleList} canEdit={canEdit} />
      </Card>
      <Card title="Job details" aside={<JobLock id={j.id} locked={j.locked ?? true} canEdit={canEdit} />}>
        {(j.locked ?? true) && canEdit && <p className="text-xs text-stone">This job is locked. Open the padlock to edit or delete it.</p>}
        <RecordForm key={String(j.locked)} table="jobs" id={j.id} initial={j} readOnly={!canEdit || (j.locked ?? true)}
          fields={jobFields(ents, (stages ?? []).map((s) => ({ value: s.id, label: s.name })))}
          deletable={{ redirectTo: "/pipeline", label: "Delete this job and its bookings? Archive it instead if it has documents." }} />
      </Card>

      <Card title="Bookings" aside={<span className="text-xs text-stone">One row per venue, date and artist. Open a row to contact and confirm artists.</span>}>
        {bks.length === 0 ? <Empty>No bookings yet.</Empty> : (
          <ul className="flex flex-col gap-3">
            {bks.map((b) => (
              <li key={b.id} className="rounded-xl border border-line">
                <details>
                  <summary className="flex cursor-pointer flex-wrap items-center gap-3 px-4 py-3 text-sm">
                    <span className="font-semibold">{fmtDate(b.starts_at)}</span>
                    <span className="flex-1">{b.venue ?? "Venue tbc"}{b.city ? `, ${b.city}` : ""}</span>
                    {b.artist_id && <span>{contacts.find((c) => c.booking_id === b.id && c.artist_id === b.artist_id)?.artists?.name}</span>}
                    <Badge tone={BOOKING_STAGE[b.artist_status].tone}>{BOOKING_STAGE[b.artist_status].label}</Badge>
                    {b.artist_id && clash(b) && <Badge tone="bad">Double-booked</Badge>}
                    <span className="flex gap-1">{CHECKS.map(([k, l]) => <Badge key={k} tone={b[k] ? "good" : "neutral"}>{l}</Badge>)}</span>
                  </summary>
                  <div className="flex flex-col gap-3 border-t border-line p-4">
                    <h3 className="text-sm font-semibold">Artists contacted for this date</h3>
                    <ArtistContacts jobId={j.id} bookingId={b.id} brand={brand} canEdit={editPlanning} contacts={contacts.filter((c) => c.booking_id === b.id)} />
                  </div>
                  <div className="border-t border-line p-4">
                    <RecordForm table="bookings" id={b.id} initial={b} readOnly={!editPlanning}
                      fields={bookingFields(skillOpts, showFees)}
                      deletable={{ redirectTo: `/pipeline/${j.id}`, label: "Delete this booking?" }} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
        {editPlanning && (
          <details className="rounded-xl border border-dashed border-line p-4">
            <summary className="cursor-pointer text-sm font-semibold">+ Add booking</summary>
            <div className="pt-4">
              <RecordForm table="bookings" fixed={{ job_id: j.id }} submitLabel="Add booking" initial={{ artist_currency: "GBP" }}
                fields={bookingFields(skillOpts, showFees)} />
            </div>
          </details>
        )}
      </Card>

      <Card title="Artists contacted for the whole project" aside={<span className="text-xs text-stone">For when no date or venue is set yet</span>}>
        <ArtistContacts jobId={j.id} bookingId={null} brand={brand} canEdit={editPlanning} contacts={contacts.filter((c) => !c.booking_id)} />
      </Card>

      <ArtistMessages jobId={j.id} />

      {seeDocs && (
        <Card title="Quotes & invoices">
          {(docs ?? []).length === 0 ? <Empty>No documents yet.</Empty> : (
            <ul className="flex flex-col divide-y divide-[#F1E9E2] text-sm">
              {((docs ?? []) as Doc[]).map((d) => (
                <li key={d.id} className="flex items-center gap-3 py-2.5">
                  <Link href={`/documents/${d.id}`} className="flex-1 font-semibold text-charcoal">{DOC_LABEL[d.doc_type]} {d.number ?? "(draft)"}</Link>
                  <span className="text-stone">{fmtDate(d.issue_date)}</span>
                  <span>{money(totalBy[d.id]?.total, d.currency)}</span>
                  <Badge tone={statusTone(d.status)}>{STATUS_LABEL[d.status]}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}
