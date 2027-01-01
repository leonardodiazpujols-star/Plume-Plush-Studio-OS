import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, daysBetween, fmtDate, today } from "@/lib/format";
import { entityLabels } from "@/lib/clients";
import type { Profile } from "@/lib/permissions";
import { levelFor } from "@/lib/permissions";

export type Alert = { key: string; tone: "bad" | "warn"; text: string; href: string };

export async function loadAlerts(supabase: SupabaseClient, me: Profile): Promise<Alert[]> {
  const t = today();
  const { data: s } = await supabase.from("app_settings").select("value").eq("key", "alerts").maybeSingle();
  const cfg = { quote_no_reply_days: 5, event_no_artist_days: 7, compliance_open_days: 3, ...(s?.value ?? {}) } as Record<string, number>;
  const out: Alert[] = [];
  const seeDocs = levelFor(me, "docs") !== "none";
  const seePlan = levelFor(me, "planning") !== "none";
  const { label, entities } = await entityLabels(supabase);

  if (seeDocs) {
    const { data: docs } = await supabase.from("documents").select("id,doc_type,number,status,sent_at,pay_by,billing_entity_id").in("status", ["sent", "part_paid", "overdue"]);
    for (const d of docs ?? []) {
      const who = d.billing_entity_id ? label[d.billing_entity_id] : "";
      if (d.doc_type === "quote" && d.sent_at && daysBetween(d.sent_at, t) >= cfg.quote_no_reply_days)
        out.push({ key: `q-${d.id}`, tone: "warn", text: `Quote ${d.number} to ${who}: no reply for ${daysBetween(d.sent_at, t)} days`, href: `/documents/${d.id}` });
      if (d.doc_type === "invoice" && d.pay_by && d.pay_by < t)
        out.push({ key: `i-${d.id}`, tone: "bad", text: `Invoice ${d.number} to ${who} was due ${fmtDate(d.pay_by)}`, href: `/documents/${d.id}` });
    }
  }

  if (seePlan) {
    const horizon = addDays(t, Math.max(cfg.event_no_artist_days, cfg.compliance_open_days));
    const { data: bks } = await supabase.from("bookings").select("id,job_id,starts_at,artist_id,venue,chk_pl_ra,chk_pat,chk_poc_sent,chk_guidelines_sent,chk_test")
      .gte("starts_at", t).lte("starts_at", `${horizon}T23:59:59`);
    for (const b of bks ?? []) {
      const days = daysBetween(t, b.starts_at!);
      if (!b.artist_id && days <= cfg.event_no_artist_days)
        out.push({ key: `a-${b.id}`, tone: "bad", text: `No artist booked for ${b.venue ?? "an event"} on ${fmtDate(b.starts_at)}`, href: `/pipeline/${b.job_id}` });
      const open = [b.chk_pl_ra, b.chk_pat, b.chk_poc_sent, b.chk_guidelines_sent, b.chk_test].filter((x) => !x).length;
      if (open && days <= cfg.compliance_open_days)
        out.push({ key: `c-${b.id}`, tone: "warn", text: `${open} checklist item${open > 1 ? "s" : ""} open for ${b.venue ?? "event"} on ${fmtDate(b.starts_at)}`, href: `/planning` });
    }
  }

  if (levelFor(me, "pipeline") !== "none") {
    // Next actions whose reminder date or deadline has arrived (assigned to me or to nobody)
    const { data: acts } = await supabase.from("job_actions").select("id,job_id,title,due_on,remind_on,assigned_to, jobs(title)")
      .is("done_at", null).or(`due_on.lte.${t},remind_on.lte.${t}`);
    for (const a of (acts ?? []) as unknown as { id: string; job_id: string; title: string; due_on: string | null; remind_on: string | null; assigned_to: string | null; jobs: { title: string } | null }[]) {
      if (a.assigned_to && a.assigned_to !== me.id) continue;
      const overdue = !!a.due_on && a.due_on < t;
      const when = overdue ? `overdue since ${fmtDate(a.due_on)}` : a.due_on === t ? "due today" : a.due_on ? `due ${fmtDate(a.due_on)}` : "reminder";
      out.push({ key: `act-${a.id}`, tone: overdue ? "bad" : "warn", text: `${a.title} (${a.jobs?.title ?? "job"}): ${when}`, href: `/pipeline/${a.job_id}` });
    }
    const { data: stages } = await supabase.from("pipeline_stages").select("id,name");
    const named = (n: string) => (stages ?? []).filter((x) => x.name.toLowerCase().startsWith(n)).map((x) => x.id);
    const acceptedIds = [...named("accepted"), ...named("artist booked"), ...named("event done")];
    const doneIds = named("event done");
    const poEnt = new Set(entities.filter((e) => e.po_required).map((e) => e.id));
    const { data: jobs } = await supabase.from("jobs").select("id,title,stage_id,po_number,billing_entity_id").eq("archived", false);
    for (const j of jobs ?? []) {
      if (acceptedIds.includes(j.stage_id) && j.billing_entity_id && poEnt.has(j.billing_entity_id) && !j.po_number)
        out.push({ key: `po-${j.id}`, tone: "warn", text: `PO missing: ${j.title}`, href: `/pipeline/${j.id}` });
      if (doneIds.includes(j.stage_id))
        out.push({ key: `inv-${j.id}`, tone: "warn", text: `Event done, invoice to create: ${j.title}`, href: `/pipeline/${j.id}` });
    }
  }

  if (levelFor(me, "artists") !== "none") {
    const { data: docs } = await supabase.from("artist_documents").select("id,artist_id,kind,expires_on, artists(name)").lte("expires_on", addDays(t, 30));
    for (const d of (docs ?? []) as unknown as { id: string; artist_id: string; kind: string; expires_on: string; artists: { name: string } | null }[])
      out.push({ key: `d-${d.id}`, tone: d.expires_on < t ? "bad" : "warn", text: `${d.artists?.name ?? "Artist"}: ${d.kind.replace(/_/g, " ")} ${d.expires_on < t ? "expired" : "expires"} ${fmtDate(d.expires_on)}`, href: `/artists/${d.artist_id}` });
  }

  if (levelFor(me, "payments") !== "none") {
    const [{ data: pays }, { data: arch }] = await Promise.all([
      supabase.from("artist_payments").select("id,payment_month").is("paid_on", null).lte("payment_month", t),
      supabase.from("payment_archive_years").select("year"),
    ]);
    const archived = new Set((arch ?? []).map((a) => String(a.year)));
    const due = (pays ?? []).filter((p) => !archived.has(p.payment_month.slice(0, 4))).length;
    if (due) out.push({ key: "pay", tone: "warn", text: `${due} artist payment${due > 1 ? "s" : ""} due`, href: "/payments" });
  }
  return out.sort((a, b) => (a.tone === b.tone ? 0 : a.tone === "bad" ? -1 : 1));
}
