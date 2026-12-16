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
      <header className="flex flex-wrap items-end gap-4">
        <div className="flex flex-[1_1_260px] flex-col gap-1">
          <span className="text-xs uppercase tracking-[.18em] text-onyx-dark">Settings</span>
          <h1 className="font-display text-[34px] font-medium">Users &amp; access</h1>
        </div>
      </header>
      <UsersManager
        me={profile}
        canManage={hasFlag(profile, "users")}
        people={(people ?? []) as Profile[]}
        presets={(presets ?? []) as RolePreset[]}
      />
    </>
  );
}
