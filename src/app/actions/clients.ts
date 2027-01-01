"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

/** Finds or creates the group and brand, then creates the billing entity. */
export async function createClientEntity(input: {
  groupName: string; brandName: string; entityName: string; country: string; currency: string;
  uk_vat_taxable: boolean; po_required: boolean;
}): Promise<{ error?: string; id?: string }> {
  const supabase = await createClient();
  const brandName = input.brandName.trim();
  const entityName = input.entityName.trim() || brandName;
  if (!brandName) return { error: "Enter the brand name." };

  let groupId: string | null = null;
  const groupName = input.groupName.trim();
  if (groupName) {
    const { data: g } = await supabase.from("client_groups").select("id").ilike("name", groupName).maybeSingle();
    if (g) groupId = g.id;
    else {
      const { data, error } = await supabase.from("client_groups").insert({ name: groupName }).select("id").single();
      if (error) return { error: error.message };
      groupId = data.id;
    }
  }

  let brandId: string;
  let ownGroupId: string | null = null; // set when this account sits under another group than its brand
  const { data: b } = await supabase.from("brands").select("id, group_id").ilike("name", brandName).maybeSingle();
  if (b) {
    brandId = b.id;
    if (groupId && b.group_id && b.group_id !== groupId) ownGroupId = groupId;
    if (groupId && !b.group_id) await supabase.from("brands").update({ group_id: groupId }).eq("id", b.id);
  } else {
    const { data, error } = await supabase.from("brands").insert({ name: brandName, group_id: groupId }).select("id").single();
    if (error) return { error: error.message.includes("row-level") ? "You don't have permission to add clients." : error.message };
    brandId = data.id;
  }

  const { data, error } = await supabase.from("billing_entities").insert({
    brand_id: brandId, name: entityName, country: input.country.trim().toUpperCase() || null, group_id: ownGroupId, currency: input.currency,
    uk_vat_taxable: input.uk_vat_taxable, po_required: input.po_required,
  }).select("id").single();
  if (error) return { error: error.message.includes("duplicate") ? "That billing entity already exists for this brand." : error.message };
  revalidatePath("/clients");
  return { id: data.id };
}
