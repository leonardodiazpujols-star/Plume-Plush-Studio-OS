"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/session";

// Tables the generic editor may write to. Row level security in the database decides who may.
const TABLES = [
  "client_groups", "brands", "billing_entities", "contacts", "skills", "artists", "artist_documents",
  "pipeline_stages", "jobs", "bookings", "documents", "document_lines", "rate_card", "artist_payments",
  "bank_accounts", "business_entities", "numbering", "app_settings", "job_actions", "artist_contacts",
] as const;
type Table = (typeof TABLES)[number];

// Text columns that can't be empty (null) in the database; an empty box is saved as "".
const BLANK_TEXT = new Set(["notes", "legal_name", "address", "required_docs", "status_note"]);

export type Result = { error?: string; id?: string };

function friendly(msg: string) {
  if (msg.includes("row-level security")) return "You don't have permission to change this.";
  if (msg.includes("duplicate key")) return "That already exists.";
  if (msg.includes("foreign key")) return "This is still used elsewhere, so it can't be removed.";
  return msg;
}

export async function saveRecord(table: Table, values: Record<string, unknown>, id?: string, key = "id"): Promise<Result> {
  if (!TABLES.includes(table)) return { error: "Unknown table" };
  await requireUser();
  const supabase = await createClient();
  const clean = Object.fromEntries(Object.entries(values).filter(([k]) => k !== "id" && k !== "created_at")
    .map(([k, v]) => [k, v === null && BLANK_TEXT.has(k) ? "" : v]));
  if (id) {
    const { error } = await supabase.from(table).update(clean).eq(key, id);
    if (error) return { error: friendly(error.message) };
    revalidatePath("/", "layout");
    return { id };
  }
  const { data, error } = await supabase.from(table).insert(clean).select(key).single();
  if (error) return { error: friendly(error.message) };
  revalidatePath("/", "layout");
  return { id: (data as unknown as Record<string, string>)[key] };
}

export async function deleteRecord(table: Table, id: string): Promise<Result> {
  if (!TABLES.includes(table)) return { error: "Unknown table" };
  await requireUser();
  const supabase = await createClient();
  const { error, count } = await supabase.from(table).delete({ count: "exact" }).eq("id", id);
  if (error) return { error: friendly(error.message) };
  if (count === 0) return { error: "You don't have permission to delete this. Ask a super admin." };
  revalidatePath("/", "layout");
  return {};
}
