import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { levelFor, type AreaKey, type Profile } from "@/lib/permissions";

/** The signed-in user's profile. Redirects to /login if missing or expired. */
export async function requireProfile(): Promise<Profile> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  const p = data as Profile | null;
  const expired = p?.access_ends && new Date(p.access_ends) < new Date(new Date().toDateString());
  if (!p || !p.active || expired) {
    await supabase.auth.signOut();
    redirect("/login");
  }
  return p;
}

/** Use at the top of an area's page. Areas set to "No access" 404 rather than show. */
export async function requireArea(area: AreaKey) {
  const p = await requireProfile();
  const level = levelFor(p, area);
  if (level === "none") redirect("/");
  return { profile: p, canEdit: level === "edit" };
}
