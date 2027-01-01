"use server";

import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import { waNumber } from "@/lib/notify/config";
import { openShare } from "./access";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif", "video/mp4": "mp4", "video/quicktime": "mov" };
const MAX_FILES = 80, MAX_BYTES = 50 * 1024 * 1024;
const GONE = "This link no longer works. Please ask Plume & Plush for a new one.";

/** Gives the browser a one-time place to upload one file straight to storage. */
export async function startUpload(token: string, f: { mime: string; size: number; thumb: boolean }): Promise<{ error?: string; path?: string; key?: string; thumbPath?: string; thumbKey?: string }> {
  const s = await openShare(token);
  if (!s) return { error: GONE };
  if (!s.started) return { error: "You can add photos once the event has started." };
  const ext = EXT[f.mime];
  if (!ext) return { error: "Only photos and MP4 or MOV videos can be added." };
  if (!(f.size > 0 && f.size <= MAX_BYTES)) return { error: "Files can be up to 50 MB." };
  const db = createAdminClient();
  const { count } = await db.from("event_photos").select("id", { count: "exact", head: true }).eq("booking_id", s.id);
  if ((count ?? 0) >= MAX_FILES) return { error: `This event already has ${MAX_FILES} files.` };
  const base = `${s.id}/${randomUUID()}`, path = `${base}.${ext}`, thumbPath = f.thumb ? `${base}.thumb.jpg` : undefined;
  const store = db.storage.from("event-photos");
  const [a, t] = await Promise.all([store.createSignedUploadUrl(path), thumbPath ? store.createSignedUploadUrl(thumbPath) : null]);
  if (a.error) return { error: "The upload couldn't start. Please try again." };
  return { path, key: a.data.token, thumbPath: t?.data ? thumbPath : undefined, thumbKey: t?.data?.token };
}

/** Records an uploaded file against the event, after checking it really arrived. */
export async function finishUpload(token: string, path: string, name: string): Promise<{ error?: string }> {
  const s = await openShare(token);
  if (!s) return { error: GONE };
  const m = path.match(/^([0-9a-f-]{36})\/([0-9a-f-]{36})\.[a-z0-9]{3,4}$/);
  if (!m || m[1] !== s.id) return { error: "Upload not found." };
  const db = createAdminClient();
  const { data: files } = await db.storage.from("event-photos").list(s.id, { search: m[2] });
  const file = files?.find((x) => `${s.id}/${x.name}` === path);
  if (!file) return { error: "The upload didn't finish. Please try again." };
  const thumb = files?.find((x) => x.name === `${m[2]}.thumb.jpg`);
  const { error } = await db.from("event_photos").insert({
    booking_id: s.id, artist_id: s.artistId, path, thumb_path: thumb ? `${s.id}/${thumb.name}` : null, file_name: name.slice(0, 200),
    mime: String(file.metadata?.mimetype ?? ""), size_bytes: Number(file.metadata?.size ?? 0),
  });
  return error && !error.message.includes("duplicate") ? { error: "The file couldn't be saved. Please try again." } : {};
}

export async function saveFeedback(token: string, f: { rating: number; went_well: string; to_improve: string }): Promise<{ error?: string }> {
  const s = await openShare(token);
  if (!s) return { error: GONE };
  if (!s.started) return { error: "You can give feedback once the event has started." };
  if (!Number.isInteger(f.rating) || f.rating < 1 || f.rating > 5) return { error: "Choose a rating first." };
  const { error } = await createAdminClient().from("booking_feedback").upsert({
    booking_id: s.id, artist_id: s.artistId, rating: f.rating, went_well: String(f.went_well).slice(0, 4000), to_improve: String(f.to_improve).slice(0, 4000), updated_at: new Date().toISOString(),
  }, { onConflict: "booking_id,artist_id" });
  return error ? { error: "Your feedback couldn't be saved. Please try again." } : {};
}

/** The artist agrees to WhatsApp messages and confirms the number. */
export async function agreeToWhatsApp(token: string, phone: string): Promise<{ error?: string }> {
  const s = await openShare(token);
  if (!s) return { error: GONE };
  const n = waNumber(phone);
  if (!n || !/^\s*(\+|00)/.test(phone)) return { error: "Start with your country code, for example +44." };
  const { error } = await createAdminClient().from("artists").update({ whatsapp_ok: true, phone: `+${n}` }).eq("id", s.artistId);
  return error ? { error: "That couldn't be saved. Please try again." } : {};
}
