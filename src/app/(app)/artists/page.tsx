import Link from "next/link";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, LinkButton, PageHeader, Table } from "@/components/ui";
import { addDays, money, today } from "@/lib/format";
import type { Artist, ArtistDoc, Skill } from "@/lib/types";

export default async function ArtistsPage({ searchParams }: { searchParams: Promise<{ q?: string; skill?: string; travel?: string; free?: string }> }) {
  const { canEdit } = await requireArea("artists");
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: artists }, { data: skills }, { data: docs }, { data: busy }] = await Promise.all([
    supabase.from("artists").select("*").order("name"),
    supabase.from("skills").select("*").order("sort"),
    supabase.from("artist_documents").select("*"),
    sp.free ? supabase.from("bookings").select("artist_id").gte("starts_at", `${sp.free}T00:00:00`).lte("starts_at", `${sp.free}T23:59:59`) : Promise.resolve({ data: [] as { artist_id: string | null }[] }),
  ]);
  const skillName = Object.fromEntries(((skills ?? []) as Skill[]).map((s) => [s.id, s.name]));
  const busyIds = new Set((busy ?? []).map((b) => b.artist_id));
  const soon = addDays(today(), 30);
  const docsBy: Record<string, ArtistDoc[]> = {};
  for (const d of (docs ?? []) as ArtistDoc[]) (docsBy[d.artist_id] ??= []).push(d);

  const q = (sp.q ?? "").toLowerCase();
  const list = ((artists ?? []) as Artist[]).filter((a) =>
    (!q || [a.name, a.city, a.instagram, ...(a.languages ?? [])].join(" ").toLowerCase().includes(q)) &&
    (!sp.skill || a.skills?.includes(sp.skill)) &&
    (!sp.travel || a.willing_to_travel) &&
    (!sp.free || !busyIds.has(a.id)));

  return (
    <>
      <PageHeader eyebrow="Talent" title="Artists">
        {canEdit && <LinkButton href="/artists/new">+ New artist</LinkButton>}
      </PageHeader>
      <form className="flex flex-wrap items-end gap-3 text-sm">
        <div className="flex flex-col gap-1"><label htmlFor="q" className="text-xs text-stone">Search</label>
          <input id="q" name="q" defaultValue={sp.q} placeholder="Name, city, language" className="h-11 rounded-full border border-line bg-white px-4" /></div>
        <div className="flex flex-col gap-1"><label htmlFor="skill" className="text-xs text-stone">Craft</label>
          <select id="skill" name="skill" defaultValue={sp.skill ?? ""} className="h-11 rounded-full border border-line bg-white px-4">
            <option value="">All crafts</option>
            {((skills ?? []) as Skill[]).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select></div>
        <div className="flex flex-col gap-1"><label htmlFor="free" className="text-xs text-stone">Free on</label>
          <input id="free" type="date" name="free" defaultValue={sp.free} className="h-11 rounded-full border border-line bg-white px-4" /></div>
        <label className="flex h-11 items-center gap-2"><input type="checkbox" name="travel" value="1" defaultChecked={!!sp.travel} className="h-[18px] w-[18px] accent-onyx-dark" />Travels</label>
        <button className="h-11 rounded-full bg-charcoal px-5 text-[13px] font-semibold text-cream">Filter</button>
      </form>
      <Card>
        {list.length === 0 ? <Empty>No artists match.</Empty> : (
          <Table head={["Artist", "Crafts", "City", "Rate", "Compliance", ""]}>
            {list.map((a) => {
              const ds = docsBy[a.id] ?? [];
              const expired = ds.filter((d) => d.expires_on && d.expires_on < today()).length;
              const expiring = ds.filter((d) => d.expires_on && d.expires_on >= today() && d.expires_on <= soon).length;
              const hasPL = ds.some((d) => d.kind === "public_liability" && (!d.expires_on || d.expires_on >= today()));
              return (
                <tr key={a.id} className={a.active ? "" : "opacity-60"}>
                  <td><Link href={`/artists/${a.id}`} className="font-semibold text-charcoal hover:text-onyx-dark">{a.name}</Link></td>
                  <td className="text-stone">{(a.skills ?? []).map((s) => skillName[s]).filter(Boolean).join(", ") || "—"}</td>
                  <td>{a.city ?? "—"}{a.willing_to_travel && <span className="text-stone"> · travels</span>}</td>
                  <td>{a.hourly_rate ? `${money(a.hourly_rate, a.rate_currency)}/h` : a.day_rate ? `${money(a.day_rate, a.rate_currency)}/day` : "—"}</td>
                  <td className="flex flex-wrap gap-1.5">
                    {a.agreement_signed ? <Badge tone="good">Agreement</Badge> : <Badge tone="warn">No agreement</Badge>}
                    {hasPL ? <Badge tone="good">Insured</Badge> : <Badge tone="warn">No PL cert</Badge>}
                    {expired > 0 && <Badge tone="bad">{expired} expired</Badge>}
                    {expiring > 0 && <Badge tone="warn">{expiring} expiring</Badge>}
                  </td>
                  <td>{!a.active && <Badge>Inactive</Badge>}</td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>
    </>
  );
}
