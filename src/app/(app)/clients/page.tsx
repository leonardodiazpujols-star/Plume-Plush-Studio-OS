import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { LinkButton, PageHeader } from "@/components/ui";
import { DEFAULT_RULES, countryName, groupIdOf, ruleText, type Activity, type StatusRules } from "@/lib/clientStatus";
import { levelFor } from "@/lib/permissions";
import type { BillingEntity, Brand, Contact, Group } from "@/lib/types";
import { AccountsTable, type AccountRow } from "./AccountsTable";
import { ClientTabs } from "./ClientTabs";
import { StatusRulesForm } from "./StatusRulesForm";

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { profile, canEdit } = await requireArea("clients");
  const { q = "" } = await searchParams;
  const supabase = await createClient();
  const [{ data: groups }, { data: brands }, { data: entities }, { data: activity }, { data: contacts }, { data: setting }] = await Promise.all([
    supabase.from("client_groups").select("*"),
    supabase.from("brands").select("*"),
    supabase.from("billing_entities").select("*").order("name"),
    supabase.rpc("client_activity"),
    supabase.from("contacts").select("*").eq("active", true).order("is_primary", { ascending: false }).order("is_commercial", { ascending: false }).order("name"),
    supabase.from("app_settings").select("value").eq("key", "client_status").maybeSingle(),
  ]);
  const rules: StatusRules = { ...DEFAULT_RULES, ...(setting?.value ?? {}) };
  const groupName = Object.fromEntries(((groups ?? []) as Group[]).map((g) => [g.id, g.name]));
  const brandBy = Object.fromEntries(((brands ?? []) as Brand[]).map((b) => [b.id, b]));
  const actBy = Object.fromEntries(((activity ?? []) as Activity[]).map((a) => [a.billing_entity_id, a]));
  const people: Record<string, Contact[]> = {};
  for (const c of (contacts ?? []) as Contact[]) if (c.billing_entity_id) (people[c.billing_entity_id] ??= []).push(c);
  const showMoney = levelFor(profile, "docs") !== "none";

  const rows: AccountRow[] = ((entities ?? []) as BillingEntity[]).map((e) => {
    const b = brandBy[e.brand_id];
    const a = actBy[e.id] as Activity | undefined;
    const group = groupName[groupIdOf(e, b) ?? ""] ?? null;
    const poc = people[e.id] ?? [];
    return {
      id: e.id, name: e.name, brand: b?.name ?? e.name, group, country: e.country, currency: e.currency,
      poRequired: e.po_required, supplierRegistered: e.supplier_registered, outsideVat: !e.uk_vat_taxable,
      status: a?.status ?? "prospect", byHand: !!e.status_override, lastWork: a?.last_work ?? null, nextWork: a?.next_work ?? null,
      lastQuote: a?.last_quote ?? null, openQuotes: a?.open_quotes ?? 0, jobs12: a?.jobs_12m ?? 0, jobsPrev: a?.jobs_prev_12m ?? 0,
      inv12: a?.invoiced_12m ?? null, invPrev: a?.invoiced_prev_12m ?? null,
      poc: poc[0]?.name ?? null, pocCount: poc.length,
      search: [b?.name, e.name, e.legal_name, group, e.country && countryName(e.country), ...(e.aliases ?? []), ...poc.map((c) => c.name)].filter(Boolean).join(" ").toLowerCase(),
    };
  });

  return (
    <>
      <PageHeader eyebrow="CRM" title="Clients">
        {canEdit && <LinkButton href="/clients/new">+ New client</LinkButton>}
      </PageHeader>
      <ClientTabs current="accounts" />
      <AccountsTable rows={rows} rules={ruleText(rules)} showMoney={showMoney} initialQuery={q} />
      <details className="rounded-[18px] bg-white p-6">
        <summary className="cursor-pointer text-sm font-semibold">How the status is worked out</summary>
        <div className="flex flex-col gap-4 pt-4 text-sm text-stone">
          <p>The status follows the time since the last confirmed work: a job past the quote stage, or an invoice that was issued. Rejected, cancelled and postponed jobs don’t count. You can set a status by hand on an account’s page.</p>
          {levelFor(profile, "settings") === "edit" && <StatusRulesForm initial={rules} />}
        </div>
      </details>
    </>
  );
}
