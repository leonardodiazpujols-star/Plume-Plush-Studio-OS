import type { Field } from "@/components/RecordForm";
import { CURRENCIES } from "@/lib/format";
import type { Skill } from "@/lib/types";

export function artistFields(skills: Skill[]): Field[] {
  return [
    { name: "name", label: "Name", required: true },
    { name: "city", label: "City" },
    { name: "country", label: "Country code" },
    { name: "skills", label: "Crafts", type: "multi", options: skills.map((s) => ({ value: s.id, label: s.name })) },
    { name: "hourly_rate", label: "Hourly rate (their fee)", type: "number" },
    { name: "day_rate", label: "Day rate (their fee)", type: "number" },
    { name: "rate_currency", label: "Rate currency", type: "select", options: CURRENCIES.map((c) => ({ value: c, label: c })) },
    { name: "languages", label: "Languages (comma separated)", type: "tags" },
    { name: "email", label: "Email", type: "email" },
    { name: "phone", label: "Phone", hint: "With country code, e.g. +44" },
    { name: "whatsapp_ok", label: "Agreed to WhatsApp messages", type: "checkbox" },
    { name: "instagram", label: "Instagram" },
    { name: "portfolio_url", label: "Portfolio link", type: "url" },
    { name: "willing_to_travel", label: "Willing to travel", type: "checkbox" },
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
