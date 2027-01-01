"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/session";
import { hasFlag } from "@/lib/permissions";
import { toGBPRate } from "@/lib/fx";
import { addDays, today } from "@/lib/format";
import type { Doc, DocLine, DocStatus, DocType } from "@/lib/types";

type R = { error?: string; id?: string };

function perm(msg: string) {
  return msg.includes("row-level") ? "You don't have permission to change quotes and invoices." : msg;
}

export async function createDocument(input: { type: DocType; jobId?: string | null; billingEntityId?: string | null; fromId?: string | null }): Promise<R> {
  await requireProfile();
  const supabase = await createClient();
  let src: Doc | null = null;
  let srcLines: DocLine[] = [];
  if (input.fromId) {
    const { data } = await supabase.from("documents").select("*").eq("id", input.fromId).single();
    src = data as Doc | null;
    const { data: l } = await supabase.from("document_lines").select("*").eq("document_id", input.fromId).order("sort");
    srcLines = (l ?? []) as DocLine[];
  }
  let billingId = input.billingEntityId ?? src?.billing_entity_id ?? null;
  const jobId = input.jobId ?? src?.job_id ?? null;
  let poNumber = src?.po_number ?? null;
  let title = src?.title ?? "";
  if (jobId) {
    const { data: job } = await supabase.from("jobs").select("billing_entity_id,po_number,title").eq("id", jobId).single();
    if (job) { billingId ??= job.billing_entity_id; poNumber ??= job.po_number; title ||= job.title; }
  }
  const { data: be } = billingId ? await supabase.from("billing_entities").select("currency,payment_terms_days").eq("id", billingId).single() : { data: null };
  const currency = src?.currency ?? be?.currency ?? "GBP";
  const { data: entity } = await supabase.from("business_entities").select("id").order("name").limit(1).maybeSingle();
  const { data: banks } = await supabase.from("bank_accounts").select("id,currency,is_default").eq("archived", false);
  const bank = src?.bank_account_id ?? (banks ?? []).find((b) => b.currency === currency)?.id ?? (banks ?? []).find((b) => b.is_default)?.id ?? null;

  const { data: num, error: numErr } = await supabase.rpc("next_document_number", { p_type: input.type });
  if (numErr) return { error: perm(numErr.message) };
  const issue = today();
  const { data: settings } = await supabase.from("app_settings").select("key,value").in("key", ["quote_validity_days", "cancellation_terms"]);
  const setting = Object.fromEntries((settings ?? []).map((s) => [s.key, s.value]));

  const row = {
    doc_type: input.type, number: num as string, job_id: jobId, billing_entity_id: billingId, entity_id: src?.entity_id ?? entity?.id ?? null,
    bank_account_id: bank, related_document_id: src?.id ?? null, issue_date: issue, currency,
    fx_rate_to_base: await toGBPRate(currency, issue),
    valid_until: input.type === "quote" ? addDays(issue, Number(setting.quote_validity_days ?? 30)) : null,
    pay_by: input.type === "invoice" ? addDays(issue, be?.payment_terms_days ?? 30) : null,
    vat_applies: src?.vat_applies ?? false, vat_rate: src?.vat_rate ?? 20, deposit_pct: src?.deposit_pct ?? null,
    stage_label: input.type === "credit_note" ? `Credit against invoice ${src?.number ?? ""}`.trim() : src?.stage_label ?? null,
    po_number: poNumber, title, attention: src?.attention ?? "", client_reference: src?.client_reference ?? "",
    cancellation_terms: src?.cancellation_terms ?? (input.type === "quote" ? String(setting.cancellation_terms ?? "") : ""),
    notes: src?.notes ?? "", status: "draft" as DocStatus,
  };
  const { data: doc, error } = await supabase.from("documents").insert(row).select("id").single();
  if (error) return { error: perm(error.message) };
  if (srcLines.length) {
    await supabase.from("document_lines").insert(srcLines.map((l, i) => ({
      document_id: doc.id, sort: i, description: l.description, quantity: l.quantity, unit_price: l.unit_price, unit_cost: l.unit_cost, is_admin_fee: l.is_admin_fee,
    })));
  }
  revalidatePath("/", "layout");
  return { id: doc.id };
}

export type LineInput = { description: string; quantity: number; unit_price: number; unit_cost: number | null; is_admin_fee: boolean };

export async function saveDocument(id: string, header: Partial<Doc>, lines: LineInput[]): Promise<R> {
  await requireProfile();
  const supabase = await createClient();
  const { data: before } = await supabase.from("documents").select("currency,issue_date,fx_rate_to_base").eq("id", id).single();
  const h: Record<string, unknown> = { ...header };
  for (const k of ["id", "doc_type", "number", "status", "created_at", "sent_at", "paid_at", "related_document_id"]) delete h[k];
  if (before && (header.currency !== before.currency || header.issue_date !== before.issue_date || before.fx_rate_to_base == null)) {
    h.fx_rate_to_base = await toGBPRate(String(header.currency ?? before.currency), String(header.issue_date ?? before.issue_date));
  }
  const { error } = await supabase.from("documents").update(h).eq("id", id);
  if (error) return { error: perm(error.message) };
  const { error: delErr } = await supabase.from("document_lines").delete().eq("document_id", id);
  if (delErr) return { error: perm(delErr.message) };
  if (lines.length) {
    const { error: insErr } = await supabase.from("document_lines").insert(lines.map((l, i) => ({ ...l, document_id: id, sort: i })));
    if (insErr) return { error: perm(insErr.message) };
  }
  revalidatePath("/", "layout");
  return { id };
}

const STAGE_FOR: Partial<Record<DocType, Partial<Record<DocStatus, string[]>>>> = {
  quote: { sent: ["quote sent"], accepted: ["accepted, artist to book", "accepted"], rejected: ["rejected"] },
  invoice: { sent: ["invoice sent"], overdue: ["to chase"], paid: ["paid"] },
};

export async function setDocumentStatus(id: string, status: DocStatus, amountPaid?: number, receivedOn?: string): Promise<R> {
  const me = await requireProfile();
  if ((status === "paid" || status === "part_paid") && !hasFlag(me, "paid")) return { error: "You don't have permission to mark invoices paid." };
  if (status === "sent" && !hasFlag(me, "send")) return { error: "You don't have permission to send documents." };
  const supabase = await createClient();
  const { data: d } = await supabase.from("documents").select("doc_type,job_id").eq("id", id).single();
  if (!d) return { error: "Not found" };
  const patch: Record<string, unknown> = { status };
  if (status === "sent") patch.sent_at = new Date().toISOString();
  if (status === "paid" || status === "part_paid") patch.paid_at = receivedOn ? `${receivedOn}T12:00:00Z` : new Date().toISOString();
  if (amountPaid !== undefined) patch.amount_paid = amountPaid;
  if (status === "paid" && amountPaid === undefined) {
    const { data: t } = await supabase.from("document_totals").select("total").eq("document_id", id).single();
    patch.amount_paid = t?.total ?? 0;
  }
  const { error } = await supabase.from("documents").update(patch).eq("id", id);
  if (error) return { error: perm(error.message) };

  // Move the job along the pipeline to match
  const names = STAGE_FOR[d.doc_type as DocType]?.[status];
  if (d.job_id && names) {
    const { data: stages } = await supabase.from("pipeline_stages").select("id,name");
    const stage = (stages ?? []).find((s) => names.includes(s.name.toLowerCase()));
    if (stage) await supabase.from("jobs").update({ stage_id: stage.id, stage_changed_at: new Date().toISOString() }).eq("id", d.job_id);
  }
  revalidatePath("/", "layout");
  return { id };
}

/** Correct the day a client payment arrived, without changing anything else. */
export async function setReceivedDate(id: string, date: string): Promise<R> {
  const me = await requireProfile();
  if (!hasFlag(me, "paid")) return { error: "You don't have permission to change payments received." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Choose a date." };
  const supabase = await createClient();
  const { error } = await supabase.from("documents").update({ paid_at: `${date}T12:00:00Z` }).eq("id", id);
  if (error) return { error: perm(error.message) };
  revalidatePath("/", "layout");
  return { id };
}
