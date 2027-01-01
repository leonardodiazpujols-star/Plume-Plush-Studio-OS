"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { requireProfile, requireUser } from "@/lib/session";
import { hasFlag, levelFor } from "@/lib/permissions";
import { instagramHandle, searchWords } from "@/lib/artists";
import type { ImportRow } from "@/lib/artist-import";
import type { Artist, ContactStatus } from "@/lib/types";
import { saveRecord } from "./records";

export type BankDetails = { account_name: string | null; bank_name: string | null; sort_code: string | null; account_no: string | null; iban: string | null; swift: string | null };

/** Reads an artist's bank details and records who looked. */
export async function readBankDetails(artistId: string): Promise<{ error?: string; data?: BankDetails | null }> {
  const me = await requireProfile();
  if (!hasFlag(me, "bank")) return { error: "You don't have access to bank details." };
  const supabase = await createClient();
  await supabase.from("bank_detail_access_log").insert({ artist_id: artistId, action: "view" });
  const { data, error } = await supabase.from("artist_bank_details").select("*").eq("artist_id", artistId).maybeSingle();
  if (error) return { error: error.message };
  return { data: data as BankDetails | null };
}

export async function saveBankDetails(artistId: string, d: BankDetails): Promise<{ error?: string }> {
  const me = await requireProfile();
  if (!hasFlag(me, "bank")) return { error: "You don't have access to bank details." };
  const supabase = await createClient();
  const { error } = await supabase.from("artist_bank_details").upsert({ artist_id: artistId, ...d, updated_at: new Date().toISOString() });
  if (error) return { error: error.message.includes("row-level") ? "You need edit access to Artist Payments to change bank details." : error.message };
  await supabase.from("bank_detail_access_log").insert({ artist_id: artistId, action: "edit" });
  return {};
}

export async function signedDocUrl(path: string): Promise<{ url?: string; error?: string }> {
  await requireProfile();
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from("artist-docs").createSignedUrl(path, 300);
  if (error) return { error: error.message };
  return { url: data.signedUrl };
}

export type FoundArtist = Pick<Artist, "id" | "name" | "city" | "country" | "level" | "do_not_book" | "blacklisted_by">;

export async function searchArtists(q: string): Promise<FoundArtist[]> {
  await requireUser();
  const words = searchWords(q);
  if (!words.length) return [];
  const supabase = await createClient();
  let query = supabase.from("artists").select("id,name,city,country,level,do_not_book,blacklisted_by").eq("active", true).order("name").limit(60);
  for (const w of words) query = query.or(`name.ilike."*${w}*",city.ilike."*${w}*",email.ilike."*${w}*",instagram.ilike."*${w}*"`);
  const { data } = await query;
  const starts = (a: FoundArtist) => (a.name.toLowerCase().startsWith(words[0].toLowerCase()) ? 0 : 1);
  return ((data ?? []) as FoundArtist[]).sort((a, b) => starts(a) - starts(b)).slice(0, 12);
}

/** Marks an artist as contacted for a project (and one date/venue of it, if given) with a status. */
export async function setContact(c: { jobId: string; bookingId: string | null; artistId: string; status: ContactStatus }): Promise<{ error?: string }> {
  await requireUser();
  const supabase = await createClient();
  const find = supabase.from("artist_contacts").select("id").eq("job_id", c.jobId).eq("artist_id", c.artistId);
  const { data: existing } = await (c.bookingId ? find.eq("booking_id", c.bookingId) : find.is("booking_id", null)).maybeSingle();
  return saveRecord("artist_contacts", existing ? { status: c.status } : { job_id: c.jobId, booking_id: c.bookingId, artist_id: c.artistId, status: c.status }, existing?.id);
}

export async function mergeArtists(fromId: string, intoId: string): Promise<{ error?: string }> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("merge_artists", { p_from: fromId, p_into: intoId });
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return {};
}

const key = (s: string | null | undefined) => (s ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const union = (a: string[] | null, b: string[]) => [...new Set([...(a ?? []), ...b])];

/**
 * Adds artists from a file. Someone already here (same email, same Instagram, or same full name)
 * only has their empty fields filled in; nothing already entered is overwritten.
 */
export async function importArtists(rows: ImportRow[]): Promise<{ error?: string; added: number; updated: number; unchanged: number }> {
  const res = { added: 0, updated: 0, unchanged: 0 };
  const me = await requireProfile();
  if (levelFor(me, "artists") !== "edit") return { error: "You don't have permission to add artists.", ...res };
  const supabase = await createClient();
  const { data: skills } = await supabase.from("skills").select("id,name");
  const skillId = new Map((skills ?? []).map((s) => [key(s.name), s.id as string]));

  const existing: Artist[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("artists").select("*").order("id").range(from, from + 999);
    if (error) return { error: error.message, ...res };
    existing.push(...(data as Artist[]));
    if (data.length < 1000) break;
  }
  const byEmail = new Map<string, Artist>(), byIg = new Map<string, Artist>(), byName = new Map<string, Artist>();
  // A first name alone is not enough to say it's the same person; then the place must match too.
  const nameKey = (a: { name: string; country?: string | null; city?: string | null }) =>
    key(a.name).includes(" ") ? key(a.name) : a.city || a.country ? `${key(a.name)}|${a.country ?? ""}|${key(a.city)}` : null;
  for (const a of existing) {
    if (a.email) byEmail.set(a.email.toLowerCase(), a);
    const ig = instagramHandle(a.instagram); if (ig) byIg.set(ig.toLowerCase(), a);
    const n = nameKey(a); if (n) byName.set(n, a);
  }

  const inserts: Record<string, unknown>[] = [];
  for (const r of rows) {
    if (!r.name) continue;
    const { crafts, ...rest } = r;
    const ids = crafts.map((c) => skillId.get(key(c))).filter((x): x is string => !!x);
    let hit = (r.email && byEmail.get(r.email.toLowerCase())) || (r.instagram && byIg.get(instagramHandle(r.instagram)!.toLowerCase())) || null;
    if (!hit) {
      const n = byName.get(nameKey(r) ?? "");
      if (n && !(n.email && r.email && n.email.toLowerCase() !== r.email.toLowerCase())) hit = n;
    }
    if (!hit) { inserts.push({ ...rest, rate_currency: r.rate_currency ?? "GBP", skills: ids }); continue; }

    const patch: Record<string, unknown> = {};
    for (const f of ["email", "phone", "instagram", "portfolio_url", "country", "city", "covers", "level", "travel", "rate_note"] as const)
      if (!hit[f] && r[f]) patch[f] = r[f];
    if (!hit.hourly_rate && !hit.day_rate && (r.hourly_rate || r.day_rate)) Object.assign(patch, { hourly_rate: r.hourly_rate, day_rate: r.day_rate, rate_currency: r.rate_currency ?? "GBP" });
    if (r.do_not_book && !hit.do_not_book) patch.do_not_book = true;
    for (const [f, add] of [["skills", ids], ["languages", r.languages], ["blacklisted_by", r.blacklisted_by]] as const) {
      const all = union(hit[f], add);
      if (all.length > (hit[f] ?? []).length) patch[f] = all;
    }
    if (r.notes && !hit.notes.includes(r.notes)) patch.notes = [hit.notes, r.notes].filter(Boolean).join("\n");
    if (!Object.keys(patch).length) { res.unchanged++; continue; }
    const { error } = await supabase.from("artists").update(patch).eq("id", hit.id);
    if (error) return { error: `${r.name}: ${error.message}`, ...res };
    res.updated++;
  }
  if (inserts.length) {
    const { error } = await supabase.from("artists").insert(inserts);
    if (error) return { error: error.message, ...res };
    res.added = inserts.length;
  }
  revalidatePath("/", "layout");
  return res;
}
