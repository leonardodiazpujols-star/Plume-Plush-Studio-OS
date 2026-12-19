import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/session";
import { hasFlag } from "@/lib/permissions";
import { loadDocs } from "@/lib/reporting";
import { csvEscape } from "@/lib/format";

export async function GET(req: Request) {
  const me = await requireProfile();
  if (!hasFlag(me, "export")) return new Response("You don't have permission to export.", { status: 403 });
  const url = new URL(req.url);
  const year = url.searchParams.get("year") ?? "";
  const supabase = await createClient();
  const docs = (await loadDocs(supabase)).filter((d) => !year || d.issue_date.startsWith(year)).sort((a, b) => a.issue_date.localeCompare(b.issue_date));
  const head = ["Type", "Number", "Status", "Issue date", "Pay by", "Client", "Brand", "Project", "PO", "Currency", "Net", "VAT", "Total", "FX to GBP", "Net GBP", "Amount paid", "Paid at"];
  const rows = docs.map((d) => [
    d.doc_type, d.number, d.status, d.issue_date, d.pay_by, d.client, d.brand, d.title, d.po_number, d.currency,
    d.sign * Number(d.t.subtotal), d.sign * Number(d.t.vat), d.sign * Number(d.t.total), d.fx_rate_to_base, d.sign * Number(d.t.subtotal_gbp), d.amount_paid, d.paid_at?.slice(0, 10),
  ]);
  const csv = [head, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
  return new Response("\uFEFF" + csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="plume-plush-documents-${year || "all"}.csv"` },
  });
}
