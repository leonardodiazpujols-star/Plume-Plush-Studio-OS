import { Sidebar, type NavItem } from "@/components/Sidebar";
import { AREAS, levelFor } from "@/lib/permissions";
import { requireProfile } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireProfile();
  const supabase = await createClient();
  let roleLabel = "Custom access";
  if (profile.is_super_admin) roleLabel = "Super admin";
  else if (profile.role_key) {
    const { data } = await supabase.from("role_presets").select("label").eq("key", profile.role_key).single();
    if (data) roleLabel = data.label;
  }
  // Areas set to "No access" are hidden from the menu
  const items: NavItem[] = AREAS.filter((a) => levelFor(profile, a.key) !== "none").map((a) => ({ key: a.key, label: a.label, href: a.href }));

  const plan = items.findIndex((i) => i.key === "planning");
  if (plan >= 0) items.splice(plan + 1, 0, { key: "photos", label: "Event Photos", href: "/photos" });

  return (
    <div className="flex min-h-screen flex-wrap">
      <Sidebar items={items} name={profile.full_name || profile.email} roleLabel={roleLabel} />
      <main className="flex min-w-0 flex-[999_1_560px] flex-col gap-6 px-9 pb-12 pt-7">{children}</main>
    </div>
  );
}
