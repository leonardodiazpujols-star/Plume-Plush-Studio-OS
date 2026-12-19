import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { hasFlag, type Profile, type RolePreset } from "@/lib/permissions";
import { UsersManager } from "./UsersManager";

export default async function UsersPage() {
  const { profile } = await requireArea("settings");
  const supabase = await createClient();
  const [{ data: people }, { data: presets }] = await Promise.all([
    supabase.from("profiles").select("*").eq("active", true).order("created_at"),
    supabase.from("role_presets").select("*").order("sort"),
  ]);

  return (
    <>
      <UsersManager
        me={profile}
        canManage={hasFlag(profile, "users")}
        people={(people ?? []) as Profile[]}
        presets={(presets ?? []) as RolePreset[]}
      />
    </>
  );
}
