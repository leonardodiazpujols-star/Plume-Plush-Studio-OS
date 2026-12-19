import { renderToBuffer } from "@react-pdf/renderer";
import { createClient } from "@/lib/supabase/server";
import { requireArea } from "@/lib/session";
import { DocumentPDF } from "@/lib/pdf";
import type { BankAccount, BillingEntity, BusinessEntity, Doc, DocLine } from "@/lib/types";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireArea("docs");
  const { id } = await params;
  const supabase = await createClient();
  const { data: doc } = await supabase.from("documents").select("*").eq("id", id).single();
  if (!doc) return new Response("Not found", { status: 404 });
  const d = doc as Doc;
  const [{ data: lines }, { data: client }, { data: bank }, { data: entity }] = await Promise.all([
    supabase.from("document_lines").select("*").eq("document_id", id).order("sort"),
    d.billing_entity_id ? supabase.from("billing_entities").select("*").eq("id", d.billing_entity_id).single() : Promise.resolve({ data: null }),
    d.bank_account_id ? supabase.from("bank_accounts").select("*").eq("id", d.bank_account_id).single() : Promise.resolve({ data: null }),
    d.entity_id ? supabase.from("business_entities").select("*").eq("id", d.entity_id).single() : Promise.resolve({ data: null }),
  ]);
  const buf = await renderToBuffer(
    <DocumentPDF doc={d} lines={(lines ?? []) as DocLine[]} client={client as BillingEntity | null} bank={bank as BankAccount | null} entity={entity as BusinessEntity | null} />,
  );
  const kind = d.doc_type === "quote" ? "Quote" : d.doc_type === "invoice" ? "Invoice" : "Credit note";
  const name = `${kind} ${d.number ?? ""} - PP x ${(client as BillingEntity | null)?.name ?? "Client"}${d.title ? ` - ${d.title}` : ""}`.replace(/[^\w &.,()-]+/g, "_");
  return new Response(new Uint8Array(buf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${name}.pdf"` },
  });
}
