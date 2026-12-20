import Link from "next/link";
import { requireArea } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { levelFor } from "@/lib/permissions";
import { entityLabels } from "@/lib/clients";
import { Badge, Card, Empty, LinkButton, PageHeader, Table, Tabs } from "@/components/ui";
import { fmtMonth, money } from "@/lib/format";
import type { Doc, DocTotals, Job, Stage } from "@/lib/types";
import { actionState, nextAction, type JobAction } from "@/lib/actions";
import { Board, type CardData } from "./Board";

export default async function PipelinePage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { profile, canEdit } = await requireArea("pipeline");
  const { view = "board" } = await searchParams;
  const seeDocs = levelFor(profile, "docs") !== "none";
  const supabase = await createClient();
  const [{ data: stages }, { data: jobs }, ents, { data: docs }, { data: totals }, { data: acts }, { data: people }] = await Promise.all([
    supabase.from("pipeline_stages").select("*").order("sort"),
    supabase.from("jobs").select("*").eq("archived", false).order("stage_changed_at", { ascending: false }),
    entityLabels(supabase),
    seeDocs ? supabase.from("documents").select("id,job_id,doc_type,number,currency,status,created_at").neq("status", "void").order("created_at") : Promise.resolve({ data: [] }),
    seeDocs ? supabase.from("document_totals").select("document_id,total") : Promise.resolve({ data: [] }),
    supabase.from("job_actions").select("*").order("created_at"),
    supabase.from("profiles").select("id,full_name,email").eq("active", true).order("full_name"),
  ]);
  const actions = (acts ?? []) as JobAction[];
  const totalBy = Object.fromEntries(((totals ?? []) as DocTotals[]).map((t) => [t.document_id, t.total]));
  const latestDoc: Record<string, Doc> = {};
  for (const d of (docs ?? []) as Doc[]) if (d.job_id) latestDoc[d.job_id] = d;
  const poNeeded = new Set(ents.entities.filter((e) => e.po_required).map((e) => e.id));
  const stageList = (stages ?? []) as Stage[];
  const firstStage = stageList[0]?.id ?? null;

  const cards: CardData[] = ((jobs ?? []) as Job[]).map((j) => {
    const d = latestDoc[j.id];
    const flags: CardData["flags"] = [];
    if (j.billing_entity_id && poNeeded.has(j.billing_entity_id) && !j.po_number) flags.push({ label: "PO missing", tone: "warn" });
    return {
      id: j.id, title: j.title,
      client: j.billing_entity_id ? ents.label[j.billing_entity_id] ?? "Client" : "No client yet",
      ref: d ? `${d.doc_type === "quote" ? "Q" : d.doc_type === "invoice" ? "INV" : "CN"} ${d.number ?? "draft"}` : null,
      value: d ? money(totalBy[d.id], d.currency) : j.est_value ? `~${money(j.est_value, j.est_currency)}` : null,
      month: j.event_month ? fmtMonth(j.event_month) : null,
      stageId: j.stage_id ?? firstStage, flags, locked: j.locked ?? true,
    };
  });

  return (
    <>
      <PageHeader eyebrow="Jobs" title="Pipeline">
        {canEdit && <LinkButton href="/pipeline/new">+ New job</LinkButton>}
      </PageHeader>
      <Tabs current={view} items={[{ key: "board", label: "Board", href: "/pipeline" }, { key: "table", label: "Table", href: "/pipeline?view=table" }]} />
      {view === "table" ? (
        <Card>
          {cards.length === 0 ? <Empty>No jobs yet.</Empty> : (
            <Table head={["Client", "Job", "Event month", "Stage", "Latest document", "Value", "Next action"]}>
              {cards.map((c) => (
                <tr key={c.id}>
                  <td><Link href={`/pipeline/${c.id}`} className="font-semibold text-charcoal">{c.client}</Link></td>
                  <td>{c.title}</td>
                  <td>{c.month ?? "—"}</td>
                  <td><Badge>{stageList.find((s) => s.id === c.stageId)?.name ?? "—"}</Badge></td>
                  <td>{c.ref ?? "—"}</td>
                  <td>{c.value ?? "—"}</td>
                  <td>{(() => { const n = nextAction(actions.filter((a) => a.job_id === c.id)); return n ? `${n.title} · ${actionState(n).label}` : "—"; })()}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      ) : (
        <>
          <p className="text-xs text-stone">{canEdit ? "Click a card to edit it or add a next action. Drag a card to move it. Click a stage name to rename it." : "You can view the board but not move cards."}</p>
          <Board canEdit={canEdit} cards={cards} actions={actions} profileId={profile.id}
            people={((people ?? []) as { id: string; full_name: string; email: string }[]).map((p) => ({ id: p.id, full_name: p.full_name || p.email.split("@")[0] }))}
            jobs={Object.fromEntries(((jobs ?? []) as Job[]).map((j) => [j.id, j]))}
            entities={Object.entries(ents.label).map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label))}
            stages={stageList.map((s) => ({ value: s.id, label: s.name }))} columns={stageList.map((s) => ({ id: s.id, name: s.name, color: s.color, side: s.is_side_lane }))} />
        </>
      )}
    </>
  );
}
