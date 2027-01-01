import { renderToBuffer } from "@react-pdf/renderer";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DocumentPDF } from "@/lib/pdf";
import type { BankAccount, BillingEntity, BusinessEntity, Doc, DocLine } from "@/lib/types";

/** Builds a document's PDF and its file name. Null when the signed-in person can't see it. */
export async function renderDocument(supabase: SupabaseClient, id: string): Promise<{ doc: Doc; pdf: Buffer; fileName: string } | null> {
  const { data: doc } = await supabase.from("documents").select("*").eq("id", id).maybeSingle();
  if (!doc) return null;
  const d = doc as Doc;
  const [{ data: lines }, { data: client }, { data: bank }, { data: entity }] = await Promise.all([
    supabase.from("document_lines").select("*").eq("document_id", id).order("sort"),
    d.billing_entity_id ? supabase.from("billing_entities").select("*").eq("id", d.billing_entity_id).single() : Promise.resolve({ data: null }),
    d.bank_account_id ? supabase.from("bank_accounts").select("*").eq("id", d.bank_account_id).single() : Promise.resolve({ data: null }),
    d.entity_id ? supabase.from("business_entities").select("*").eq("id", d.entity_id).single() : Promise.resolve({ data: null }),
  ]);
  const pdf = await renderToBuffer(
    <DocumentPDF doc={d} lines={(lines ?? []) as DocLine[]} client={client as BillingEntity | null} bank={bank as BankAccount | null} entity={entity as BusinessEntity | null} />,
  );
  const kind = d.doc_type === "quote" ? "Quote" : d.doc_type === "invoice" ? "Invoice" : "Credit note";
  const name = `${kind} ${d.number ?? ""} - PP x ${(client as BillingEntity | null)?.name ?? "Client"}${d.title ? ` - ${d.title}` : ""}`.replace(/[^\w &.,()-]+/g, "_");
  return { doc: d, pdf, fileName: `${name}.pdf` };
}
