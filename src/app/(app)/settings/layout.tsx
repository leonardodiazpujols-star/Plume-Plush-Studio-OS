import { PageHeader } from "@/components/ui";
import { SettingsTabs } from "@/components/SettingsTabs";
import { requireArea } from "@/lib/session";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  await requireArea("settings");
  return (
    <>
      <PageHeader eyebrow="Studio OS" title="Settings" />
      <SettingsTabs />
      {children}
    </>
  );
}
