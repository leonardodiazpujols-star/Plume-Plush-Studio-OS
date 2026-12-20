"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { DndContext, PointerSensor, KeyboardSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { Plus, Trash2, X } from "lucide-react";
import { deleteRecord, saveRecord } from "@/app/actions/records";
import { LockToggle } from "@/components/LockToggle";
import { Badge, btn } from "@/components/ui";
import { RecordForm, inputCls, labelCls } from "@/components/RecordForm";
import { JobActions } from "@/components/JobActions";
import { actionState, nextAction, type JobAction } from "@/lib/actions";
import type { Job } from "@/lib/types";
import { jobFields } from "./fields";

export type CardData = {
  id: string; title: string; client: string; ref: string | null; value: string | null; month: string | null;
  stageId: string | null; flags: { label: string; tone: "warn" | "bad" | "pink" }[]; locked: boolean;
};
export type Column = { id: string; name: string; color: string; side: boolean };
type Opt = { value: string; label: string };
type Person = { id: string; full_name: string };
type Ctx = {
  canEdit: boolean; jobs: Record<string, Job>; actions: JobAction[]; entities: Opt[]; stages: Opt[]; people: Person[]; profileId: string;
  open: (p: Panel) => void; justDragged: () => boolean;
  isLocked: (id: string) => boolean; setLocked: (id: string, v: boolean) => void; remove: (id: string) => void;
};
type Panel = { mode: "edit"; id: string } | { mode: "new"; stageId: string };

const ACTION_TONE = { overdue: "bad", due: "warn", remind: "warn", later: "neutral", none: "neutral" } as const;

function JobCard({ c, ctx }: { c: CardData; ctx: Ctx }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: c.id, disabled: !ctx.canEdit });
  const style = transform ? { transform: `translate(${transform.x}px, ${transform.y}px)`, zIndex: 50 } : undefined;
  const next = nextAction(ctx.actions.filter((a) => a.job_id === c.id));
  const st = next ? actionState(next) : null;
  const openCount = ctx.actions.filter((a) => a.job_id === c.id && !a.done_at).length;
  return (
    <div ref={setNodeRef} style={style} {...listeners} {...attributes} onClick={() => { if (!ctx.justDragged()) ctx.open({ mode: "edit", id: c.id }); }}
      className={`group relative flex cursor-pointer flex-col gap-1.5 rounded-[10px] bg-white p-3 text-left shadow-[0_1px_3px_rgba(44,44,44,.08)] hover:shadow-[0_2px_8px_rgba(44,44,44,.14)] ${ctx.canEdit ? "touch-none" : ""} ${isDragging ? "opacity-80 shadow-lg" : ""}`}>
      <span className="absolute right-2 top-2">
        <LockToggle locked={c.locked} disabled={!ctx.canEdit} label={c.client} onToggle={() => ctx.setLocked(c.id, !c.locked)} />
      </span>
      {c.ref && <span className="pr-6 text-[11px] text-stone">{c.ref}</span>}
      <span className="pr-6 text-[13px] font-semibold leading-snug text-charcoal">{c.client}</span>
      <span className="text-xs text-stone">{c.title}{c.month ? ` · ${c.month}` : ""}</span>
      {c.value && <span className="text-[13px] font-semibold">{c.value}</span>}
      {next && st && (
        <div className="mt-0.5 flex flex-col gap-1 border-t border-line pt-1.5">
          <span className="text-xs text-charcoal">Next: {next.title}{openCount > 1 ? ` (+${openCount - 1})` : ""}</span>
          <span><Badge tone={ACTION_TONE[st.key]}>{st.key === "overdue" ? "Overdue" : st.label}</Badge></span>
        </div>
      )}
      {c.flags.length > 0 && <div className="flex flex-wrap gap-1">{c.flags.map((f) => <Badge key={f.label} tone={f.tone}>{f.label}</Badge>)}</div>}
    </div>
  );
}

function Lane({ col, cards, ctx, first }: { col: Column; cards: CardData[]; ctx: Ctx; first: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: col.id });
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(col.name);
  async function rename() {
    setEditing(false);
    if (name.trim() && name !== col.name) {
      await saveRecord("pipeline_stages", { name: name.trim() }, col.id);
    }
  }
  const addCard = ctx.canEdit && first && (
    <button type="button" onClick={() => ctx.open({ mode: "new", stageId: col.id })}
      className="flex items-center justify-center gap-1.5 rounded-[10px] border border-dashed border-[#CDBBAE] bg-white/50 p-3 text-[13px] font-semibold text-onyx-dark hover:bg-white">
      <Plus size={15} aria-hidden /> Add new request
    </button>
  );
  return (
    <div ref={setNodeRef} className={`flex w-[230px] flex-none flex-col gap-2.5 rounded-[14px] p-3 ${isOver ? "bg-onyx-soft" : "bg-[#EFE7DF]"}`}>
      <div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-[.06em]">
        <span aria-hidden className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: col.color }} />
        {editing ? (
          <input autoFocus aria-label="Stage name" value={name} onChange={(e) => setName(e.target.value)} onBlur={rename}
            onKeyDown={(e) => { if (e.key === "Enter") rename(); if (e.key === "Escape") { setName(col.name); setEditing(false); } }}
            className="min-w-0 flex-1 rounded border border-line bg-white px-1.5 py-1 text-xs normal-case" />
        ) : (
          <button type="button" disabled={!ctx.canEdit} onClick={() => setEditing(true)} title={ctx.canEdit ? "Click to rename" : undefined} className="flex-1 text-left uppercase">{col.name}</button>
        )}
        <span className="text-stone">{cards.length}</span>
      </div>
      {addCard}
      {cards.map((c) => <JobCard key={c.id} c={c} ctx={ctx} />)}
    </div>
  );
}

function NewRequest({ stageId, ctx, onCreated }: { stageId: string; ctx: Ctx; onCreated: (id: string) => void }) {
  const [v, setV] = useState({ title: "", client: "", month: "", est: "", cur: "GBP", notes: "", action: "Send quote", due: "", remind: "" });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await saveRecord("jobs", {
        title: v.title.trim(), billing_entity_id: v.client || null, stage_id: stageId, owner_id: ctx.profileId,
        event_month: v.month ? `${v.month}-01` : null, est_value: v.est ? Number(v.est) : null, est_currency: v.cur, notes: v.notes,
      });
      if (res.error || !res.id) return setError(res.error ?? "Could not create the request.");
      if (v.action.trim()) {
        const r2 = await saveRecord("job_actions", { job_id: res.id, title: v.action.trim(), due_on: v.due || null, remind_on: v.remind || null });
        if (r2.error) setError(`Request created, but the action wasn't saved: ${r2.error}`);
      }
      onCreated(res.id);
    });
  }
  const field = (id: string, label: string, el: React.ReactNode, wide = false) => (
    <div className={`flex flex-col gap-1.5 ${wide ? "sm:col-span-2" : ""}`}><label htmlFor={id} className={labelCls}>{label}</label>{el}</div>
  );
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <fieldset disabled={pending} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {field("nr-title", "What's the request? *", <input id="nr-title" required autoFocus className={inputCls} value={v.title} onChange={set("title")} placeholder="e.g. Engraving x2 days, Harrods" />, true)}
        {field("nr-client", "Client", <select id="nr-client" className={inputCls} value={v.client} onChange={set("client")}><option value="">Not sure yet</option>{ctx.entities.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>, true)}
        {field("nr-month", "Event month", <input id="nr-month" type="month" className={inputCls} value={v.month} onChange={set("month")} />)}
        <div className="grid grid-cols-[1fr_90px] gap-2">
          {field("nr-est", "Estimated value", <input id="nr-est" type="number" step="any" className={inputCls} value={v.est} onChange={set("est")} />)}
          {field("nr-cur", "Currency", <select id="nr-cur" className={inputCls} value={v.cur} onChange={set("cur")}>{["GBP", "EUR", "USD", "AED", "SAR", "KWD", "QAR", "CHF"].map((c) => <option key={c}>{c}</option>)}</select>)}
        </div>
        {field("nr-notes", "Notes", <textarea id="nr-notes" rows={2} className={`${inputCls} h-auto py-2.5`} value={v.notes} onChange={set("notes")} />, true)}
      </fieldset>
      <fieldset disabled={pending} className="grid grid-cols-1 gap-3 rounded-xl bg-cream/60 p-3 sm:grid-cols-2">
        <legend className="sr-only">First action</legend>
        {field("nr-action", "First action", <input id="nr-action" className={inputCls} value={v.action} onChange={set("action")} />, true)}
        {field("nr-due", "Deadline", <input id="nr-due" type="date" className={inputCls} value={v.due} onChange={set("due")} />)}
        {field("nr-remind", "Remind me on", <input id="nr-remind" type="date" className={inputCls} value={v.remind} max={v.due || undefined} onChange={set("remind")} />)}
      </fieldset>
      <div className="flex items-center gap-3">
        <button className={btn.primary} disabled={pending || !v.title.trim()}>{pending ? "Saving…" : "Add request"}</button>
        {error && <span role="alert" className="text-sm text-onyx-dark">{error}</span>}
      </div>
    </form>
  );
}

function PanelView({ panel, ctx, onClose, setPanel }: { panel: Panel; ctx: Ctx; onClose: () => void; setPanel: (p: Panel) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    ref.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const job = panel.mode === "edit" ? ctx.jobs[panel.id] : null;
  const locked = job ? ctx.isLocked(job.id) : false;
  const [delError, setDelError] = useState<string | null>(null);
  const [deleting, startDelete] = useTransition();
  function del() {
    if (!job || !confirm(`Delete "${job.title}"? Its bookings and actions are deleted too. This can't be undone.`)) return;
    setDelError(null);
    startDelete(async () => {
      const res = await deleteRecord("jobs", job.id);
      if (res.error) return setDelError(res.error.includes("used elsewhere")
        ? "This job has quotes or invoices, so it can't be deleted. Tick \"Archived\" instead to hide it from the board."
        : res.error);
      ctx.remove(job.id);
      onClose();
    });
  }
  const title = panel.mode === "new" ? "New request" : job?.title ?? "Job";
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-charcoal/30" onClick={onClose}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-[560px] flex-col gap-5 overflow-y-auto bg-[#FBF8F4] p-6 shadow-2xl outline-none">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <span className="text-[11px] uppercase tracking-[.14em] text-stone">{panel.mode === "new" ? "Pipeline" : "Edit job"}</span>
            <h2 className="font-display text-2xl font-medium leading-tight text-charcoal">{title}</h2>
          </div>
          <div className="flex items-center gap-1">
            {job && <LockToggle size="md" locked={locked} disabled={!ctx.canEdit} onToggle={() => ctx.setLocked(job.id, !locked)} />}
            <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-2 text-stone hover:bg-cream hover:text-charcoal"><X size={18} aria-hidden /></button>
          </div>
        </div>
        {panel.mode === "new" ? (
          <NewRequest stageId={panel.stageId} ctx={ctx} onCreated={(id) => setPanel({ mode: "edit", id })} />
        ) : !job ? (
          <p className="text-sm text-stone">Loading…</p>
        ) : (
          <>
            <section className="flex flex-col gap-3">
              <h3 className="text-xs font-semibold uppercase tracking-[.1em] text-stone">Next actions</h3>
              <JobActions jobId={job.id} actions={ctx.actions.filter((a) => a.job_id === job.id)} people={ctx.people} canEdit={ctx.canEdit} />
            </section>
            <section className="flex flex-col gap-3">
              <h3 className="text-xs font-semibold uppercase tracking-[.1em] text-stone">Details</h3>
              {locked && ctx.canEdit && <p className="text-xs text-stone">This job is locked. Open the padlock at the top to edit or delete it.</p>}
              <RecordForm key={`${job.id}-${locked}`} table="jobs" id={job.id} initial={job} readOnly={!ctx.canEdit || locked} cols={2}
                fields={jobFields(ctx.entities, ctx.stages)} submitLabel="Save changes" />
            </section>
            {ctx.canEdit && !locked && (
              <div className="flex flex-col gap-2 border-t border-line pt-4">
                <button type="button" onClick={del} disabled={deleting} className={`${btn.danger} self-start gap-1.5`}>
                  <Trash2 size={13} aria-hidden /> {deleting ? "Deleting…" : "Delete this job"}
                </button>
                {delError && <p role="alert" className="text-sm text-onyx-dark">{delError}</p>}
              </div>
            )}
            <Link href={`/pipeline/${job.id}`} className="text-sm text-onyx-dark underline">Open full job page (bookings and documents)</Link>
          </>
        )}
      </div>
    </div>
  );
}

export function Board({ columns, cards: initial, canEdit, jobs, actions, entities, stages, people, profileId }: {
  columns: Column[]; cards: CardData[]; canEdit: boolean; jobs: Record<string, Job>; actions: JobAction[];
  entities: Opt[]; stages: Opt[]; people: Person[]; profileId: string;
}) {
  const [cards, setCards] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [, start] = useTransition();
  useEffect(() => setCards(initial), [initial]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));
  const dragging = useRef(false);
  const lockOf = (id: string) => cards.find((c) => c.id === id)?.locked ?? true;
  function setLocked(id: string, v: boolean) {
    setCards((cur) => cur.map((c) => (c.id === id ? { ...c, locked: v } : c)));
    start(async () => {
      const res = await saveRecord("jobs", { locked: v }, id);
      if (res.error) { setError(res.error); setCards((cur) => cur.map((c) => (c.id === id ? { ...c, locked: !v } : c))); }
    });
  }
  const ctx: Ctx = {
    canEdit, jobs, actions, entities, stages, people, profileId, open: setPanel, justDragged: () => dragging.current,
    isLocked: lockOf, setLocked, remove: (id) => setCards((cur) => cur.filter((c) => c.id !== id)),
  };
  const close = useCallback(() => setPanel(null), []);

  function onDragEnd(e: DragEndEvent) {
    setTimeout(() => { dragging.current = false; }, 50);
    const to = e.over?.id as string | undefined;
    const id = e.active.id as string;
    const card = cards.find((c) => c.id === id);
    if (!to || !card || card.stageId === to) return;
    setCards(cards.map((c) => (c.id === id ? { ...c, stageId: to } : c)));
    start(async () => {
      const res = await saveRecord("jobs", { stage_id: to, stage_changed_at: new Date().toISOString() }, id);
      if (res.error) { setError(res.error); setCards(initial); }
    });
  }

  const main = columns.filter((c) => !c.side);
  const side = columns.filter((c) => c.side);
  return (
    <DndContext sensors={sensors} onDragStart={() => { dragging.current = true; }} onDragEnd={onDragEnd} onDragCancel={() => { dragging.current = false; }}>
      {error && <p role="alert" className="text-sm text-onyx-dark">{error}</p>}
      <div className="flex gap-3.5 overflow-x-auto pb-3">
        {main.map((col, i) => <Lane key={col.id} col={col} first={i === 0} cards={cards.filter((c) => c.stageId === col.id)} ctx={ctx} />)}
      </div>
      {side.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-[.1em] text-stone">Side lane</span>
          <div className="flex gap-3.5 overflow-x-auto pb-3">
            {side.map((col) => <Lane key={col.id} col={col} first={false} cards={cards.filter((c) => c.stageId === col.id)} ctx={ctx} />)}
          </div>
        </div>
      )}
      {panel && <PanelView panel={panel} ctx={ctx} onClose={close} setPanel={setPanel} />}
    </DndContext>
  );
}
