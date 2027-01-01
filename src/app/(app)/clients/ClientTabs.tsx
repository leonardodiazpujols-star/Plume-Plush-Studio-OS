import { Tabs } from "@/components/ui";

export function ClientTabs({ current }: { current: "accounts" | "contacts" | "groups" }) {
  return <Tabs current={current} items={[
    { key: "accounts", label: "Accounts", href: "/clients" },
    { key: "contacts", label: "Points of contact", href: "/clients/contacts" },
    { key: "groups", label: "Groups", href: "/clients/groups" },
  ]} />;
}
