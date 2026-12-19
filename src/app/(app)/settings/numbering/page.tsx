import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui";
import { RecordForm } from "@/components/RecordForm";
import { DOC_LABEL } from "@/lib/format";
import { AppSettingsForm } from "./AppSettingsForm";

export default async function NumberingSettings() {
  const { canEdit } = await requireArea("settings");
  const supabase = await createClient();
  const [{ data: nums }, { data: settings }] = await Promise.all([
    supabase.from("numbering").select("*").order("doc_type"),
    supabase.from("app_settings").select("*"),
  ]);
  const s = Object.fromEntries((settings ?? []).map((x) => [x.key, x.value]));
  const yy = String(new Date().getFullYear()).slice(2);
  return (
    <>
      <Card title="Document numbers">
        <p className="text-sm text-stone">Pattern codes: <code>{"{YY}"}</code> = year ({yy}), <code>{"{SEQ4}"}</code> = running number with 4 digits. Your existing documents use year + 4 digits, e.g. quote 250260, invoice 260314. “Next number” is the running part of the next document.</p>
        {(nums ?? []).map((n) => (
          <div key={n.doc_type} className="flex flex-col gap-2 border-t border-line pt-4">
            <span className="font-semibold">{DOC_LABEL[n.doc_type]} · next will be {n.pattern.replace("{YY}", yy).replace("{SEQ4}", String(n.next_seq).padStart(4, "0"))}</span>
            <RecordForm table="numbering" id={n.doc_type} idKey="doc_type" initial={n} readOnly={!canEdit} cols={2}
              fields={[{ name: "pattern", label: "Pattern", required: true }, { name: "next_seq", label: "Next number", type: "number", required: true }]} />
          </div>
        ))}
      </Card>
      <Card title="Defaults and alerts">
        <AppSettingsForm canEdit={canEdit} initial={{
          min_margin_pct: Number(s.min_margin_pct ?? 30), quote_validity_days: Number(s.quote_validity_days ?? 30),
          cancellation_terms: String(s.cancellation_terms ?? ""), vat_threshold_gbp: Number(s.vat_threshold_gbp ?? 90000),
          vat_warning_gbp: Number(s.vat_warning_gbp ?? 75000),
          alerts: { quote_no_reply_days: 5, event_no_artist_days: 7, compliance_open_days: 3, ...(s.alerts ?? {}) },
        }} />
      </Card>
    </>
  );
}
