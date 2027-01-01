import Link from "next/link";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { levelFor } from "@/lib/permissions";
import { Badge, Card, Empty, LinkButton, PageHeader, Table, btn } from "@/components/ui";
import { ContactStatusSelect } from "@/components/ContactStatusSelect";
import { BOOKING_STAGE, LEVEL, TRAVEL, countryName, instagramHandle, instagramUrl, searchWords } from "@/lib/artists";
import { entityLabels } from "@/lib/clients";
import { CURRENCIES, addDays, fmtDate, money, today } from "@/lib/format";
import type { Artist, ArtistContact, ArtistDoc, Booking, Job, Level, Skill } from "@/lib/types";
import { ProjectPicker } from "./ProjectPicker";

const PER_PAGE = 50;
type SP = Partial<Record<"q" | "skill" | "country" | "city" | "level" | "travel" | "lang" | "max" | "cur" | "bl" | "details" | "sort" | "job" | "booking" | "page", string>>;
type Facets = { cities: string[]; countries: string[]; languages: string[]; blacklists: string[] };

const inp = "h-11 w-full min-w-0 rounded-full border border-line bg-white px-4";
function Filter({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-1"><label htmlFor={id} className="text-xs text-stone">{label}</label>{children}</div>;
}

export default async function ArtistsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { profile, canEdit } = await requireArea("artists");
  const sp = await searchParams;
  const supabase = await createClient();
  const page = Math.max(1, Number(sp.page) || 1);
  const seePlan = levelFor(profile, "planning") !== "none";
  const editPlan = levelFor(profile, "planning") === "edit";

  let q = supabase.from("artists").select("*", { count: "exact" });
  for (const w of searchWords(sp.q ?? "")) q = q.or(["name", "city", "covers", "email", "instagram", "phone", "notes"].map((f) => `${f}.ilike."*${w}*"`).join(","));
  if (sp.skill) q = q.contains("skills", [sp.skill]);
  if (sp.country) q = q.eq("country", sp.country);
  if (sp.city) { const c = sp.city.replace(/["\\%*]/g, ""); q = q.or(`city.eq."${c}",covers.ilike."*${c}*"`); }
  if (sp.level === "none") q = q.is("level", null); else if (sp.level) q = q.eq("level", sp.level);
  if (sp.travel === "yes") q = q.eq("travel", "yes"); else if (sp.travel === "maybe") q = q.in("travel", ["yes", "potentially"]);
  if (sp.lang) q = q.contains("languages", [sp.lang]);
  if (Number(sp.max) > 0) q = q.lte("hourly_rate", Number(sp.max));
  if (sp.cur) q = q.eq("rate_currency", sp.cur).not("hourly_rate", "is", null);
  if (sp.details === "email") q = q.not("email", "is", null);
  if (sp.details === "instagram") q = q.not("instagram", "is", null);
  if (sp.details === "missing") q = q.is("email", null).is("phone", null).is("instagram", null);
  // Blacklist: "hide:Dior" leaves out Dior's list and the do-not-book artists; "only:Dior" shows just that list. "*" means anyone.
  const [blMode, blWho] = [sp.bl?.slice(0, 4), sp.bl?.slice(5)];
  if (blMode === "hide") { q = q.eq("do_not_book", false); q = blWho === "*" ? q.eq("blacklisted_by", "{}") : q.not("blacklisted_by", "cs", JSON.stringify([blWho]).replace("[", "{").replace("]", "}")); }
  if (blMode === "only") q = blWho === "*" ? q.or("do_not_book.is.true,blacklisted_by.neq.{}") : q.contains("blacklisted_by", [blWho!]);
  if (sp.sort === "rate") q = q.order("hourly_rate", { ascending: true, nullsFirst: false });
  q = q.order("name").order("id").range((page - 1) * PER_PAGE, page * PER_PAGE - 1);

  const [{ data, count, error }, { data: skills }, { data: facetData }, { data: jobs }, { label }, { data: jobBookings }, { data: jobContacts }] = await Promise.all([
    q,
    supabase.from("skills").select("*").order("sort"),
    supabase.rpc("artist_facets"),
    seePlan ? supabase.from("jobs").select("id,title,billing_entity_id,created_at").eq("archived", false).order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
    entityLabels(supabase),
    seePlan && sp.job ? supabase.from("bookings").select("id,venue,city,starts_at,artist_status").eq("job_id", sp.job).eq("archived", false).order("starts_at") : Promise.resolve({ data: [] }),
    seePlan && sp.job ? supabase.from("artist_contacts").select("*").eq("job_id", sp.job) : Promise.resolve({ data: [] }),
  ]);
  const list = (data ?? []) as Artist[];
  const total = count ?? 0;
  const facets = (facetData ?? { cities: [], countries: [], languages: [], blacklists: [] }) as Facets;
  const skillList = (skills ?? []) as Skill[];
  const skillName = Object.fromEntries(skillList.map((s) => [s.id, s.name]));

  const { data: docs } = list.length ? await supabase.from("artist_documents").select("*").in("artist_id", list.map((a) => a.id)) : { data: [] };
  const docsBy: Record<string, ArtistDoc[]> = {};
  for (const d of (docs ?? []) as ArtistDoc[]) (docsBy[d.artist_id] ??= []).push(d);
  const soon = addDays(today(), 30);

  const jobList = (jobs ?? []) as Pick<Job, "id" | "title" | "billing_entity_id">[];
  const job = jobList.find((j) => j.id === sp.job);
  const bks = (jobBookings ?? []) as Pick<Booking, "id" | "venue" | "city" | "starts_at" | "artist_status">[];
  const booking = bks.find((b) => b.id === sp.booking);
  const statusOf = new Map(((jobContacts ?? []) as ArtistContact[]).filter((c) => c.booking_id === (booking?.id ?? null)).map((c) => [c.artist_id, c.status]));
  const jobLabel = (j: (typeof jobList)[number]) => `${j.billing_entity_id ? `${label[j.billing_entity_id] ?? "Client"}: ` : ""}${j.title}`;

  const filtered = Object.entries(sp).some(([k, v]) => v && !["job", "booking", "page", "sort"].includes(k));
  const href = (changes: SP) => `/artists?${new URLSearchParams(Object.entries({ ...sp, ...changes }).filter(([, v]) => v) as [string, string][])}`;

  return (
    <>
      <PageHeader eyebrow="Talent" title="Artists">
        {canEdit && <LinkButton kind="ghost" href="/artists/import">Import</LinkButton>}
        {canEdit && <LinkButton href="/artists/new">+ New artist</LinkButton>}
      </PageHeader>

      {seePlan && (
        <Card className="!gap-3 !py-5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <h2 className="text-sm font-semibold">Contacting artists for</h2>
            <ProjectPicker job={job?.id} booking={booking?.id} jobs={jobList.map((j) => ({ value: j.id, label: jobLabel(j) })).sort((a, b) => a.label.localeCompare(b.label))}
              bookings={bks.map((b) => ({ value: b.id, label: `${b.starts_at ? fmtDate(b.starts_at) : "No date"}, ${b.venue ?? "venue tbc"}${b.city ? `, ${b.city}` : ""} (${BOOKING_STAGE[b.artist_status].label.toLowerCase()})` }))} />
            {job && <Link href={`/pipeline/${job.id}`} className="text-sm font-semibold text-onyx-dark">Open project</Link>}
          </div>
          <p className="text-xs text-stone">{job ? "Set a status next to an artist to record that you contacted them." : "Choose a project to mark who you have contacted and what they answered."}</p>
        </Card>
      )}

      <form className="flex flex-col gap-3 text-sm">
        {job && <input type="hidden" name="job" value={job.id} />}
        {booking && <input type="hidden" name="booking" value={booking.id} />}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Filter id="q" label="Search"><input id="q" name="q" defaultValue={sp.q} placeholder="Name, email, Instagram" className={inp} /></Filter>
          <Filter id="skill" label="Craft"><select id="skill" name="skill" defaultValue={sp.skill ?? ""} className={inp}>
            <option value="">All crafts</option>{skillList.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Filter>
          <Filter id="country" label="Country"><select id="country" name="country" defaultValue={sp.country ?? ""} className={inp}>
            <option value="">All countries</option>{facets.countries.map((c) => ({ c, n: countryName(c) })).sort((a, b) => a.n.localeCompare(b.n)).map(({ c, n }) => <option key={c} value={c}>{n}</option>)}</select></Filter>
          <Filter id="city" label="City (lives in or covers)"><select id="city" name="city" defaultValue={sp.city ?? ""} className={inp}>
            <option value="">All cities</option>{facets.cities.map((c) => <option key={c}>{c}</option>)}</select></Filter>
          <Filter id="level" label="Level"><select id="level" name="level" defaultValue={sp.level ?? ""} className={inp}>
            <option value="">All levels</option>{(Object.keys(LEVEL) as Level[]).map((l) => <option key={l} value={l}>{LEVEL[l].label}</option>)}<option value="none">Not rated yet</option></select></Filter>
          <Filter id="bl" label="Blacklist"><select id="bl" name="bl" defaultValue={sp.bl ?? ""} className={inp}>
            <option value="">Show everyone</option>
            <optgroup label="Leave out"><option value="hide:*">Hide all blacklisted</option>{facets.blacklists.map((b) => <option key={b} value={`hide:${b}`}>Hide {b} blacklist</option>)}</optgroup>
            <optgroup label="Show only"><option value="only:*">Only blacklisted</option>{facets.blacklists.map((b) => <option key={b} value={`only:${b}`}>Only {b} blacklist</option>)}</optgroup></select></Filter>
          <Filter id="max" label="Hourly rate up to"><input id="max" name="max" type="number" min="0" step="any" defaultValue={sp.max} placeholder="e.g. 70" className={inp} /></Filter>
          <Filter id="cur" label="Rate currency"><select id="cur" name="cur" defaultValue={sp.cur ?? ""} className={inp}>
            <option value="">Any currency</option>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></Filter>
          <Filter id="travel" label="Travel"><select id="travel" name="travel" defaultValue={sp.travel ?? ""} className={inp}>
            <option value="">Any</option><option value="yes">Travels</option><option value="maybe">Travels or may travel</option></select></Filter>
          <Filter id="lang" label="Language"><select id="lang" name="lang" defaultValue={sp.lang ?? ""} className={inp}>
            <option value="">Any language</option>{facets.languages.map((l) => <option key={l}>{l}</option>)}</select></Filter>
          <Filter id="details" label="Contact details"><select id="details" name="details" defaultValue={sp.details ?? ""} className={inp}>
            <option value="">Any</option><option value="email">Has an email</option><option value="instagram">Has Instagram</option><option value="missing">No contact details</option></select></Filter>
          <Filter id="sort" label="Sort by"><select id="sort" name="sort" defaultValue={sp.sort ?? ""} className={inp}>
            <option value="">Name</option><option value="rate">Lowest hourly rate</option></select></Filter>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button className={btn.primary}>Show artists</button>
          {filtered && <Link href={`/artists${job ? `?job=${job.id}${booking ? `&booking=${booking.id}` : ""}` : ""}`} className="text-sm">Clear filters</Link>}
          <span className="text-stone">{total} artist{total === 1 ? "" : "s"}</span>
        </div>
      </form>

      <Card>
        {error ? <Empty>The list could not be loaded. Try clearing the filters.</Empty> : list.length === 0 ? <Empty>No artists match these filters.</Empty> : (
          <Table minWidth={job ? 1040 : 900} head={["Artist", ...(job ? [booking ? "For this date" : "For this project"] : []), "Crafts", "Where", "Rate", "Contact"]}>
            {list.map((a) => {
              const ds = docsBy[a.id] ?? [];
              const expired = ds.filter((d) => d.expires_on && d.expires_on < today()).length;
              const expiring = ds.filter((d) => d.expires_on && d.expires_on >= today() && d.expires_on <= soon).length;
              const insured = ds.some((d) => d.kind === "public_liability" && (!d.expires_on || d.expires_on >= today()));
              const igUrl = instagramUrl(a.instagram), ig = instagramHandle(a.instagram);
              return (
                <tr key={a.id} className={a.active ? "" : "opacity-60"}>
                  <td>
                    <Link href={`/artists/${a.id}`} className="font-semibold text-charcoal hover:text-onyx-dark">{a.name}</Link>
                    <span className="mt-1 flex flex-wrap gap-1.5 empty:hidden">
                      {a.level && <Badge tone={LEVEL[a.level].tone}>{LEVEL[a.level].label}</Badge>}
                      {a.do_not_book && <Badge tone="bad">Do not book</Badge>}
                      {a.blacklisted_by.length > 0 && <Badge tone="bad">Blacklisted by {a.blacklisted_by.join(", ")}</Badge>}
                      {a.agreement_signed && <Badge tone="good">Agreement</Badge>}
                      {insured && <Badge tone="good">Insured</Badge>}
                      {expired > 0 && <Badge tone="bad">{expired} expired</Badge>}
                      {expiring > 0 && <Badge tone="warn">{expiring} expiring</Badge>}
                      {!a.active && <Badge>Inactive</Badge>}
                    </span>
                  </td>
                  {job && <td><ContactStatusSelect key={`${job.id}${booking?.id}`} jobId={job.id} bookingId={booking?.id ?? null} artistId={a.id} name={a.name} status={statusOf.get(a.id) ?? null} canEdit={editPlan} /></td>}
                  <td className="text-stone">{(a.skills ?? []).map((s) => skillName[s]).filter(Boolean).join(", ") || "—"}</td>
                  <td>{[a.city, countryName(a.country)].filter(Boolean).join(", ") || "—"}
                    {(a.travel || (a.covers && a.covers !== a.city)) && <span className="block text-xs text-stone">{[a.covers && a.covers !== a.city && `Covers ${a.covers}`, a.travel && TRAVEL[a.travel]].filter(Boolean).join(" · ")}</span>}</td>
                  <td>{a.hourly_rate ? `${money(a.hourly_rate, a.rate_currency)}/h` : a.day_rate ? `${money(a.day_rate, a.rate_currency)}/day` : a.rate_note ? "" : "—"}
                    {a.rate_note && <span className="block max-w-44 text-xs text-stone">{a.rate_note}</span>}</td>
                  <td className="text-xs">
                    {a.email && <a href={`mailto:${a.email}`} className="block break-all">{a.email}</a>}
                    {a.phone && <span className="block">{a.phone}</span>}
                    {ig && (igUrl ? <a href={igUrl} target="_blank" rel="noreferrer" className="block text-onyx-dark">@{ig}</a> : <span className="block">{ig}</span>)}
                    {!a.email && !a.phone && !ig && "—"}
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
        {total > PER_PAGE && (
          <nav aria-label="Pages" className="flex items-center justify-between gap-3 text-sm">
            {page > 1 ? <Link href={href({ page: String(page - 1) })}>← Previous</Link> : <span />}
            <span className="text-stone">Page {page} of {Math.ceil(total / PER_PAGE)}</span>
            {page * PER_PAGE < total ? <Link href={href({ page: String(page + 1) })}>Next →</Link> : <span />}
          </nav>
        )}
      </Card>
    </>
  );
}
