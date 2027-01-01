import { createAdminClient } from "@/lib/supabase/server";
import { loadBooking, type LoadedBooking } from "@/lib/notify/run";

export type Share = LoadedBooking & { id: string; artistId: string; started: boolean };
export const LINK_DAYS = 60;

/** Looks up an artist's secret link. Null when it is wrong, replaced, or the event was over 60 days ago. */
export async function openShare(token: string): Promise<Share | null> {
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  const db = createAdminClient();
  const { data: b } = await db.from("bookings").select("id,artist_id,starts_at,ends_at").eq("share_token", token).maybeSingle();
  if (!b?.artist_id) return null;
  const end = b.ends_at ?? b.starts_at;
  if (end && Date.parse(end) < Date.now() - LINK_DAYS * 86400000) return null;
  const loaded = await loadBooking(db, b.id);
  return loaded ? { ...loaded, id: b.id, artistId: b.artist_id, started: !!b.starts_at && Date.parse(b.starts_at) <= Date.now() } : null;
}
