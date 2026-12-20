import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { levelFor, type AreaKey, type Profile } from "@/lib/permissions";

/**
 * The signed-in user's id, checked from the login token's signature (no extra trip to the
 * auth server when the project uses signing keys). Cached for the rest of the request.
 */
export const getUserId = cache(async (): Promise<string | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return (data?.claims?.sub as string | undefined) ?? null;
});

/** For server actions that only need a signed-in user; the database rules do the permission checks. */
export async function requireUser(): Promise<string> {
  const id = await getUserId();
  if (!id) redirect("/login");
  return id;
}

/** The signed-in user's profile. Redirects to /login if missing or expired. Cached per request. */
export const requireProfile = cache(async (): Promise<Profile> => {
  const id = await getUserId();
  if (!id) redirect("/login");
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").eq("id", id).single();
  const p = data as Profile | null;
  const expired = p?.access_ends && new Date(p.access_ends) < new Date(new Date().toDateString());
  if (!p || !p.active || expired) {
    await supabase.auth.signOut();
    redirect("/login");
  }
  return p;
});

/** Use at the top of an area's page. Areas set to "No access" 404 rather than show. */
export async function requireArea(area: AreaKey) {
  const p = await requireProfile();
  const level = levelFor(p, area);
  if (level === "none") redirect("/");
  return { profile: p, canEdit: level === "edit" };
}
