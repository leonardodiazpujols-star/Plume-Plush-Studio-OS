import type { Field } from "@/components/RecordForm";
import { CURRENCIES } from "@/lib/format";
import type { Skill } from "@/lib/types";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Names offered under "Blacklisted by": every brand, plus names already used. */
export async function blacklistNames(supabase: SupabaseClient): Promise<string[]> {
  const [{ data: brands }, { data: facets }] = await Promise.all([supabase.from("brands").select("name"), supabase.rpc("artist_facets")]);
  return [...new Set([...(brands ?? []).map((b) => b.name as string), ...((facets?.blacklists ?? []) as string[])])].sort((a, b) => a.localeCompare(b));
}

export function artistFields(skills: Skill[], blacklists: string[]): Field[] {
  return [
    { name: "name", label: "Name", required: true },
    { name: "level", label: "Level", type: "select", placeholder: "Not rated yet", options: [{ value: "vip", label: "VIP (high quality & presentation)" }, { value: "professional", label: "Professional" }, { value: "average", label: "Average" }] },
    { name: "email", label: "Email", type: "email" },
    { name: "phone", label: "Phone", hint: "With country code, e.g. +44" },
    { name: "whatsapp_ok", label: "Agreed to WhatsApp messages", type: "checkbox" },
    { name: "instagram", label: "Instagram" },
    { name: "portfolio_url", label: "Portfolio link", type: "url" },
    { name: "city", label: "City" },
    { name: "country", label: "Country code", hint: "Two letters, e.g. GB, FR, AE" },
    { name: "covers", label: "Also covers", placeholder: "e.g. London, Kent" },
    { name: "skills", label: "Crafts", type: "multi", options: skills.map((s) => ({ value: s.id, label: s.name })) },
    { name: "hourly_rate", label: "Hourly rate (their fee)", type: "number" },
    { name: "day_rate", label: "Day rate (their fee)", type: "number" },
    { name: "rate_currency", label: "Rate currency", type: "select", options: CURRENCIES.map((c) => ({ value: c, label: c })) },
    { name: "rate_note", label: "Rate details", placeholder: "e.g. minimum 4 hours, travel extra" },
    { name: "languages", label: "Languages (comma separated)", type: "tags" },
    { name: "travel", label: "Travels", type: "select", placeholder: "Not known", options: [{ value: "yes", label: "Yes" }, { value: "potentially", label: "Potentially" }, { value: "no", label: "No" }] },
    { name: "blacklisted_by", label: "Blacklisted by", type: "multi", options: blacklists.map((b) => ({ value: b, label: b })) },
    { name: "do_not_book", label: "Do not book for any client", type: "checkbox" },
    { name: "agreement_signed", label: "Agreement signed", type: "checkbox" },
    { name: "self_billing_agreed", label: "Agreed to self-billing", type: "checkbox" },
    { name: "active", label: "Active", type: "checkbox" },
    { name: "notes", label: "Notes", type: "textarea" },
  ];
}

export const DOC_KINDS: Record<string, string> = {
  public_liability: "Public liability insurance",
  agreement: "Signed agreement",
  pat_test: "PAT test",
  work_permit: "Work / event permit",
  other: "Other",
};
