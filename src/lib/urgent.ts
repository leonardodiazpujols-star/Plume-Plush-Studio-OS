import type { SupabaseClient } from "@supabase/supabase-js";
import { daysBetween, fmtDate, money } from "@/lib/format";
import { outstanding } from "@/lib/cash";
import { levelFor, type Profile } from "@/lib/permissions";
import type { DocRow } from "@/lib/reporting";

export type Task = { key: string; title: string; detail: string; href: string; late?: boolean };
export type TaskList = { key: string; title: string; empty: string; href: string; tasks: Task[] };

type JobLite = { id: string; title: string; stage_id: string | null; billing_entity_id: string | null; event_month: string | null };

/** The four to-do lists at the top of the dashboard. Areas the person can't see are left out. */
export async function loadUrgent(supabase: SupabaseClient, me: Profile, docs: DocRow[], clientOf: Record<string, string>, t: string): Promise<TaskList[]> {
  const sees = (a: Parameters<typeof levelFor>[1]) => levelFor(me, a) !== "none";
  const [{ data: stageRows }, { data: jobRows }, { data: open }] = await Promise.all([
    sees("pipeline") ? supabase.from("pipeline_stages").select("id,name,is_side_lane") : Promise.resolve({ data: [] }),
    sees("pipeline") ? supabase.from("jobs").select("id,title,stage_id,billing_entity_id,event_month").eq("archived", false) : Promise.resolve({ data: [] }),
    sees("planning") ? supabase.from("bookings").select("id,job_id,venue,starts_at,jobs(title,billing_entity_id,archived,stage_id)").is("artist_id", null).gte("starts_at", t).order("starts_at") : Promise.resolve({ data: [] }),
  ]);
  const stages = (stageRows ?? []) as { id: string; name: string; is_side_lane: boolean }[];
  const jobs = (jobRows ?? []) as JobLite[];
  const inStage = (...names: string[]) => {
    const ids = stages.filter((s) => names.some((n) => s.name.toLowerCase().startsWith(n))).map((s) => s.id);
    return jobs.filter((j) => j.stage_id && ids.includes(j.stage_id));
  };
  const client = (id: string | null | undefined) => (id ? clientOf[id] ?? "" : "");
  const jobTask = (j: JobLite): Task => ({
    key: j.id, title: client(j.billing_entity_id) || j.title, href: `/pipeline/${j.id}`,
    detail: [client(j.billing_entity_id) ? j.title : "", j.event_month ? new Date(`${j.event_month}T12:00:00`).toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : ""].filter(Boolean).join(" · "),
  });
  const lists: TaskList[] = [];

  if (sees("planning") || sees("pipeline")) {
    const side = new Set(stages.filter((s) => s.is_side_lane).map((s) => s.id));
    const bks = ((open ?? []) as unknown as { id: string; job_id: string; venue: string | null; starts_at: string; jobs: { title: string; billing_entity_id: string | null; archived: boolean; stage_id: string | null } | null }[])
      .filter((b) => !b.jobs?.archived && !(b.jobs?.stage_id && side.has(b.jobs.stage_id)));
    const dated = bks.map((b): Task => {
      const days = daysBetween(t, b.starts_at);
      return { key: b.id, title: client(b.jobs?.billing_entity_id) || b.jobs?.title || "Event", href: `/pipeline/${b.job_id}`, late: days <= 7,
        detail: [fmtDate(b.starts_at), b.venue, days === 0 ? "today" : `in ${days} day${days === 1 ? "" : "s"}`].filter(Boolean).join(" · ") };
    });
    const covered = new Set(bks.map((b) => b.job_id));
    lists.push({ key: "artists", title: "Artists to book", empty: "Every confirmed event has its artist.", href: sees("pipeline") ? "/pipeline" : "/planning",
      tasks: [...dated, ...inStage("accepted").filter((j) => !covered.has(j.id)).map(jobTask)] });
  }

  if (sees("docs") || sees("pipeline")) {
    const drafts = docs.filter((d) => d.doc_type === "quote" && d.status === "draft");
    const covered = new Set(drafts.map((d) => d.job_id));
    lists.push({ key: "quotes", title: "Quotes to prepare", empty: "No requests waiting for a quote.", href: sees("docs") ? "/documents?type=quote&status=open" : "/pipeline",
      tasks: [...inStage("request").filter((j) => !covered.has(j.id)).map(jobTask),
        ...drafts.map((d): Task => ({ key: d.id, title: d.client === "—" ? `Quote ${d.number}` : d.client, detail: [`Draft ${d.number}`, d.title].filter(Boolean).join(" · "), href: `/documents/${d.id}` }))] });
  }

  if (sees("docs")) {
    const unpaid = docs.filter((d) => d.doc_type === "invoice" && ["sent", "overdue", "part_paid"].includes(d.status));
    const late = unpaid.filter((d) => d.status === "overdue" || (d.pay_by && d.pay_by < t)).sort((a, b) => (a.pay_by ?? "").localeCompare(b.pay_by ?? ""));
    lists.push({ key: "chase", title: "Invoices to chase", empty: "No invoice is overdue.", href: "/documents?type=invoice&status=open",
      tasks: late.map((d) => {
        const days = d.pay_by ? daysBetween(d.pay_by, t) : 0;
        return { key: d.id, title: d.client === "—" ? `Invoice ${d.number}` : d.client, href: `/documents/${d.id}`, late: days > 30,
          detail: [d.number, outstanding(d) ? money(outstanding(d), d.currency) : "amount missing", days > 0 ? `${days} day${days === 1 ? "" : "s"} late` : ""].filter(Boolean).join(" · ") };
      }) });
  }

  if (sees("pipeline") && sees("docs")) {
    lists.push({ key: "create", title: "Invoices to create", empty: "Every finished event is invoiced.", href: "/pipeline", tasks: inStage("event done", "invoice to create").map(jobTask) });
  }
  return lists;
}
