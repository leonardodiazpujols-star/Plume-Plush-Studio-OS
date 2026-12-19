"use server";

import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/session";
import { hasFlag } from "@/lib/permissions";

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
