import type { SupabaseClient } from "@supabase/supabase-js";
import type { Tone } from "@/components/ui";
import type { BookingStage, ContactStatus, Level } from "./types";

export const LEVEL: Record<Level, { label: string; tone: Tone }> = {
  vip: { label: "VIP", tone: "dark" },
  professional: { label: "Professional", tone: "pink" },
  average: { label: "Average", tone: "neutral" },
};

export const TRAVEL = { yes: "Travels", potentially: "May travel", no: "Doesn't travel" } as const;

/** Status of one artist contacted for a project or date. */
export const CONTACT_STATUS: Record<ContactStatus, { label: string; tone: Tone }> = {
  waiting: { label: "Waiting for confirmation", tone: "warn" },
  confirmed: { label: "Confirmed", tone: "good" },
  rejected: { label: "Rejected", tone: "bad" },
  no_answer: { label: "No answer", tone: "neutral" },
  released: { label: "Replaced", tone: "neutral" },
};
/** The statuses a person can choose ("Replaced" is set when a confirmed artist is swapped). */
export const CONTACT_CHOICES: ContactStatus[] = ["waiting", "confirmed", "rejected", "no_answer"];

/** Where a date/venue stands. */
export const BOOKING_STAGE: Record<BookingStage, { label: string; tone: Tone }> = {
  to_book: { label: "Artist to book", tone: "bad" },
  waiting: { label: "Waiting for confirmation", tone: "warn" },
  no_answer: { label: "No answer", tone: "neutral" },
  rejected: { label: "Rejected, find another", tone: "bad" },
  confirmed: { label: "Artist confirmed", tone: "good" },
};
export const STAGES = Object.keys(BOOKING_STAGE) as BookingStage[];

const regions = new Intl.DisplayNames(["en-GB"], { type: "region" });
export function countryName(code: string | null | undefined) {
  if (!code) return "";
  try { return regions.of(code.trim().toUpperCase()) ?? code; } catch { return code; }
}

/** Accepts "@name", "name" or a full link. */
export function instagramHandle(v: string | null | undefined) {
  if (!v) return null;
  const h = (v.match(/instagram\.com\/([^/?#\s]+)/)?.[1] ?? v).trim().replace(/^@/, "");
  return h || null;
}
export function instagramUrl(v: string | null | undefined) {
  const h = instagramHandle(v);
  return h && /^[\w.]+$/.test(h) ? `https://www.instagram.com/${h}/` : null;
}

/** Every artist's id and name. The database returns at most 1,000 rows at a time, so this pages. */
export async function allArtistNames(supabase: SupabaseClient) {
  const out: { id: string; name: string }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await supabase.from("artists").select("id,name").order("name").order("id").range(from, from + 999);
    out.push(...((data ?? []) as typeof out));
    if ((data ?? []).length < 1000) return out;
  }
}

/** Words of a search box, without characters that have a meaning in database filters. */
export function searchWords(q: string) {
  return q.replace(/[,()"\\%*:]/g, " ").split(/\s+/).filter(Boolean).slice(0, 5);
}
