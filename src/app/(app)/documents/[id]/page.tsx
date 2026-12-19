import { notFound } from "next/navigation";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { hasFlag } from "@/lib/permissions";
import { entityLabels } from "@/lib/clients";
import { PageHeader } from "@/components/ui";
import { DOC_LABEL } from "@/lib/format";
import type { BankAccount, Doc, DocLine, RateCardItem } from "@/lib/types";
import { DocEditor } from "./DocEditor";

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { profile, canEdit } = await requireArea("docs");
  const supabase = await createClient();
  const { data } = await supabase.from("documents").select("*").eq("id", id).single();
  if (!data) notFound();
  const doc = data as Doc;
  const [{ data: lines }, { data: banks }, { label }, { data: jobs }, { data: rc }, { data: minM }, { data: related }] = await Promise.all([
    supabase.from("document_lines").select("*").eq("document_id", id).order("sort"),
    supabase.from("bank_accounts").select("*").eq("archived", false).order("label"),
    entityLabels(supabase),
    supabase.from("jobs").select("id,title,billing_entity_id").eq("archived", false).order("created_at", { ascending: false }).limit(300),
    supabase.from("rate_card").select("*").order("sort"),
    supabase.from("app_settings").select("value").eq("key", "min_margin_pct").maybeSingle(),
    supabase.from("documents").select("id,doc_type,number").or(`related_document_id.eq.${id}${doc.related_document_id ? `,id.eq.${doc.related_document_id}` : ""}`),
  ]);
  const clients = Object.entries(label).map(([value, l]) => ({ value, label: l })).sort((a, b) => a.label.localeCompare(b.label));
  const jobOpts = (jobs ?? []).filter((j) => !doc.billing_entity_id || j.billing_entity_id === doc.billing_entity_id || j.id === doc.job_id)
    .map((j) => ({ value: j.id, label: j.title }));

  return (
    <>
      <PageHeader eyebrow={DOC_LABEL[doc.doc_type]} title={`${DOC_LABEL[doc.doc_type]} ${doc.number ?? ""}`} />
      <DocEditor doc={doc} lines={(lines ?? []) as DocLine[]} banks={(banks ?? []) as BankAccount[]} clients={clients} jobs={jobOpts}
        rateCard={(rc ?? []) as RateCardItem[]} canEdit={canEdit} canSeeMargin={hasFlag(profile, "margin")}
        canSend={hasFlag(profile, "send")} canMarkPaid={hasFlag(profile, "paid")} minMargin={Number(minM?.value ?? 30)}
        related={(related ?? []).map((r) => ({ id: r.id, label: `${DOC_LABEL[r.doc_type]} ${r.number}` }))} />
    </>
  );
}
