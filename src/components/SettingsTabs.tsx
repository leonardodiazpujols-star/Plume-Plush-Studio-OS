"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/settings/company", label: "Company & bank accounts" },
  { href: "/settings/numbering", label: "Numbering & defaults" },
  { href: "/settings/pipeline", label: "Pipeline stages" },
  { href: "/settings/rates", label: "Rate card & crafts" },
  { href: "/settings/notifications", label: "Messages" },
  { href: "/settings/users", label: "Users & access" },
];

export function SettingsTabs() {
  const path = usePathname();
  return (
    <nav aria-label="Settings sections" className="flex flex-wrap gap-1.5 border-b border-line text-[13px]">
      {ITEMS.map((t) => {
        const on = path.startsWith(t.href);
        return <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined} className={`-mb-px px-3.5 py-2.5 ${on ? "border-b-2 border-onyx font-semibold text-charcoal" : "text-stone hover:text-charcoal"}`}>{t.label}</Link>;
      })}
    </nav>
  );
}
