export const AREAS = [
  { key: "dashboard", label: "Dashboard", hint: "Headline figures", href: "/" },
  { key: "pipeline", label: "Pipeline", hint: "Jobs and stages", href: "/pipeline" },
  { key: "planning", label: "Planning", hint: "Calendar and bookings", href: "/planning" },
  { key: "clients", label: "Clients", hint: "Brands, entities, contacts", href: "/clients" },
  { key: "artists", label: "Artists", hint: "Profiles and compliance docs", href: "/artists" },
  { key: "docs", label: "Quotes & Invoices", hint: "Create and edit documents", href: "/documents" },
  { key: "payments", label: "Artist Payments", hint: "What we owe artists", href: "/payments" },
  { key: "reports", label: "Reports", hint: "Revenue and margins", href: "/reports" },
  { key: "settings", label: "Settings", hint: "Bank accounts, numbering, users", href: "/settings" },
] as const;

export const FLAGS = [
  { key: "bank", label: "See artist bank details", hint: "Needed to pay artists" },
  { key: "margin", label: "See costs and margins", hint: "Artist rates and our profit" },
  { key: "send", label: "Send quotes and invoices", hint: "Email documents to clients" },
  { key: "paid", label: "Mark invoices paid", hint: "Record money received" },
  { key: "del", label: "Delete records", hint: "Otherwise they can only archive" },
  { key: "export", label: "Export data", hint: "CSV downloads for the accountant" },
  { key: "users", label: "Manage users", hint: "Invite, edit and remove people" },
] as const;

export type AreaKey = (typeof AREAS)[number]["key"];
export type FlagKey = (typeof FLAGS)[number]["key"];
export type Level = "none" | "view" | "edit";
export type Areas = Record<AreaKey, Level>;
export type Flags = Record<FlagKey, boolean>;

export type Profile = {
  id: string;
  email: string;
  full_name: string;
  role_key: string | null;
  is_super_admin: boolean;
  areas: Partial<Areas>;
  flags: Partial<Flags>;
  access_ends: string | null;
  active: boolean;
  last_seen_at: string | null;
};

export type RolePreset = {
  key: string;
  label: string;
  description: string;
  advice: string;
  areas: Areas;
  flags: Flags;
  sort: number;
};

export function levelFor(p: Profile, area: AreaKey): Level {
  if (p.is_super_admin) return "edit";
  return (p.areas?.[area] as Level) ?? "none";
}

export function hasFlag(p: Profile, flag: FlagKey): boolean {
  return p.is_super_admin || !!p.flags?.[flag];
}
