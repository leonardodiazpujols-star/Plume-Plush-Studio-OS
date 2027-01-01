"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/session";

/** Hide (or bring back) a whole year of artist payments. Nothing is deleted; the database checks who may do this. */
export async function setPaymentYearArchived(year: number, archived: boolean): Promise<{ error?: string }> {
  await requireUser();
  const supabase = await createClient();
  const { error, count } = archived
    ? await supabase.from("payment_archive_years").insert({ year }, { count: "exact" })
    : await supabase.from("payment_archive_years").delete({ count: "exact" }).eq("year", year);
  if (error?.message.includes("duplicate key")) return {};
  if (error || count === 0) return { error: "You don't have permission to archive payments." };
  revalidatePath("/", "layout");
  return {};
}
