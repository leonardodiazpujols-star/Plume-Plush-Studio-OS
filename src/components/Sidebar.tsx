"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutGrid, Columns3, CalendarDays, Building2, Feather, FileText, Wallet, BarChart3, Settings, Images,
  ChevronLeft, ChevronRight, LogOut,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const ICONS = {
  dashboard: LayoutGrid, pipeline: Columns3, planning: CalendarDays, clients: Building2, artists: Feather,
  docs: FileText, payments: Wallet, reports: BarChart3, settings: Settings, photos: Images,
} as const;

export type NavItem = { key: keyof typeof ICONS; label: string; href: string };

export function Sidebar({ items, name, roleLabel }: { items: NavItem[]; name: string; roleLabel: string }) {
  const [open, setOpen] = useState(true);
  const path = usePathname();
  const router = useRouter();

  useEffect(() => {
    setOpen(localStorage.getItem("pp-menu") !== "closed");
  }, []);
  function toggle() {
    const next = !open;
    setOpen(next);
    localStorage.setItem("pp-menu", next ? "open" : "closed");
  }
  async function signOut() {
    await createClient().auth.signOut();
    router.replace("/login");
  }

  const main = items.filter((i) => i.key !== "settings");
  const settings = items.find((i) => i.key === "settings");
  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  const link = (i: NavItem) => {
    const Icon = ICONS[i.key];
    const active = isActive(i.href);
    return (
      <Link key={i.key} href={i.href} aria-current={active ? "page" : undefined} title={open ? undefined : i.label}
        className={`flex items-center gap-3 rounded-[10px] px-3.5 py-3 ${active ? "bg-gold/15 font-semibold text-gold" : "text-[#E9E1D6] hover:bg-white/5"}`}>
        <Icon size={18} strokeWidth={1.6} aria-hidden />
        {open && <span>{i.label}</span>}
      </Link>
    );
  };

  return (
    <nav aria-label="Main" className={`flex max-w-full flex-col gap-7 bg-charcoal px-[18px] py-7 text-[#E9E1D6] transition-[flex-basis] ${open ? "flex-[1_1_240px] md:flex-[0_0_260px]" : "flex-[0_0_88px]"}`}>
      <div className="flex items-center gap-3 px-2">
        <div className="flex h-12 w-12 flex-none items-center justify-center overflow-hidden rounded-xl bg-cream">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="Plume & Plush" className="h-11 w-11 object-contain" />
        </div>
        {open && (
          <div className="flex flex-col gap-0.5">
            <span className="font-display text-lg tracking-[.06em] text-cream">Plume &amp; Plush</span>
            <span className="text-[10px] uppercase tracking-[.24em] text-gold">Studio OS</span>
          </div>
        )}
      </div>
      <button onClick={toggle} aria-label={open ? "Collapse menu" : "Expand menu"} aria-expanded={open}
        className="-mt-3 flex h-9 w-9 items-center justify-center self-end rounded-[10px] border border-[#4A4446] text-gold">
        {open ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
      </button>
      <div className="flex flex-col gap-1 text-sm">{main.map(link)}</div>
      <div className="mt-auto flex flex-col gap-2.5 text-sm">
        {settings && link(settings)}
        <div className="flex items-center gap-3 border-t border-[#4A4446] px-1.5 pt-4">
          <div aria-hidden className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-onyx font-display text-[17px] text-white">
            {(name || "?").charAt(0).toUpperCase()}
          </div>
          {open && (
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate font-semibold text-cream">{name}</span>
              <span className="text-xs text-[#A89F94]">{roleLabel}</span>
            </div>
          )}
          <button onClick={signOut} aria-label="Sign out" className="flex h-10 w-10 flex-none items-center justify-center rounded-[10px] hover:bg-white/5">
            <LogOut size={18} strokeWidth={1.6} />
          </button>
        </div>
      </div>
    </nav>
  );
}
