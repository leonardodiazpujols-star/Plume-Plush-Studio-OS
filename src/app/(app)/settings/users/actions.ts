"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/session";
import { hasFlag, type Areas, type Flags } from "@/lib/permissions";

export type AccessInput = {
  full_name: string;
  email: string;
  role_key: string | null; // null = custom
  areas: Areas;
  flags: Flags;
  access_ends: string | null;
};

async function requireUserManager() {
  const me = await requireProfile();
  if (!hasFlag(me, "users")) throw new Error("You don't have permission to manage users.");
  return me;
}

export async function inviteUser(input: AccessInput): Promise<{ error?: string }> {
  const me = await requireUserManager();
  const email = input.email.trim().toLowerCase();
  if (!email.includes("@")) return { error: "Enter a valid email." };
  if (!me.is_super_admin && (input.role_key === "super" || input.flags.users)) {
    return { error: "Only a super admin can give someone user management." };
  }
  const admin = createAdminClient();
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const { error } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${site}/auth/callback?next=/set-password`,
    data: {
      full_name: input.full_name.trim(),
      role_key: input.role_key ?? undefined,
      areas: input.areas,
      flags: input.flags,
      access_ends: input.access_ends ?? "",
    },
  });
  if (error) return { error: error.message };
  // The database trigger creates the profile; make sure custom access is stored exactly as chosen.
  const { data: list } = await admin.from("profiles").select("id").eq("email", email).single();
  if (list) {
    await admin.from("profiles").update({
      role_key: input.role_key, areas: input.areas, flags: input.flags, access_ends: input.access_ends,
      is_super_admin: input.role_key === "super" && me.is_super_admin,
    }).eq("id", list.id);
  }
  revalidatePath("/settings/users");
  return {};
}

export async function updateUser(id: string, input: AccessInput): Promise<{ error?: string }> {
  await requireUserManager();
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({
    full_name: input.full_name.trim(),
    role_key: input.role_key,
    is_super_admin: input.role_key === "super",
    areas: input.areas,
    flags: input.flags,
    access_ends: input.access_ends,
  }).eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/settings/users");
  return {};
}

/** Removes the person and signs them out everywhere. */
export async function removeUser(id: string): Promise<{ error?: string }> {
  const me = await requireUserManager();
  if (id === me.id) return { error: "You can't remove yourself." };
  const supabase = await createClient();
  // Deactivate first: the database refuses this if it would leave no super admin.
  const { error } = await supabase.from("profiles").update({ active: false }).eq("id", id);
  if (error) return { error: error.message };
  const { error: delErr } = await createAdminClient().auth.admin.deleteUser(id);
  if (delErr) return { error: delErr.message };
  revalidatePath("/settings/users");
  return {};
}
