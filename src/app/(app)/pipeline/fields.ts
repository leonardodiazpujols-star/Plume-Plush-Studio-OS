import type { Field } from "@/components/RecordForm";
import { CURRENCIES } from "@/lib/format";
import { TIMEZONES } from "@/lib/tz";

const cur = CURRENCIES.map((c) => ({ value: c, label: c }));

export function jobFields(entities: { value: string; label: string }[], stages: { value: string; label: string }[]): Field[] {
  return [
    { name: "title", label: "Job / project", required: true, placeholder: "e.g. Monogram Rouge KOL cards" },
    { name: "billing_entity_id", label: "Client (billing entity)", type: "select", options: entities },
    { name: "stage_id", label: "Stage", type: "select", options: stages },
    { name: "event_month", label: "Event month", type: "month" },
    { name: "po_number", label: "PO number" },
    { name: "est_value", label: "Estimated value", type: "number", hint: "Until a quote exists" },
    { name: "est_currency", label: "Currency", type: "select", options: cur },
    { name: "archived", label: "Archived (hide from board)", type: "checkbox" },
    { name: "notes", label: "Notes", type: "textarea" },
  ];
}

export function bookingFields(artists: { value: string; label: string }[], skills: { value: string; label: string }[], showFees: boolean): Field[] {
  const f: Field[] = [
    { name: "venue", label: "Venue / store" },
    { name: "city", label: "City" },
    { name: "timezone", label: "Venue time zone", type: "select", options: TIMEZONES, hint: "Times below are local time at the venue" },
    { name: "starts_at", label: "Starts", type: "datetime", tzField: "timezone" },
    { name: "ends_at", label: "Ends", type: "datetime", tzField: "timezone" },
    { name: "poc_name", label: "Contact on the day", placeholder: "Who the artist asks for" },
    { name: "poc_phone", label: "Contact's phone" },
    { name: "hours", label: "Hours", type: "number" },
    { name: "artist_id", label: "Artist", type: "select", options: artists, placeholder: "Not booked yet" },
    { name: "skill_id", label: "Craft", type: "select", options: skills },
  ];
  if (showFees) {
    f.push(
      { name: "artist_rate", label: "Artist fee (total)", type: "number" },
      { name: "travel_fees", label: "Travel fees", type: "number" },
      { name: "artist_currency", label: "Fee currency", type: "select", options: cur },
    );
  }
  f.push(
    { name: "chk_pl_ra", label: "PL / risk assessment", type: "checkbox" },
    { name: "chk_pat", label: "PAT", type: "checkbox" },
    { name: "chk_poc_sent", label: "POC sent", type: "checkbox" },
    { name: "chk_guidelines_sent", label: "Guidelines sent", type: "checkbox" },
    { name: "chk_test", label: "Test done", type: "checkbox" },
    { name: "notes", label: "Notes", type: "textarea" },
  );
  return f;
}

export const CHECKS = [
  ["chk_pl_ra", "PL/RA"], ["chk_pat", "PAT"], ["chk_poc_sent", "POC"], ["chk_guidelines_sent", "Guidelines"], ["chk_test", "Test"],
] as const;
