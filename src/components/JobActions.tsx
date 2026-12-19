"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteRecord, saveRecord } from "@/app/actions/records";
import { btn } from "./ui";
import { inputCls, labelCls } from "./RecordForm";
import { actionState, type JobAction } from "@/lib/actions";
import { fmtDate } from "@/lib/format";

const TONE = { overdue: "text-[#8A2B2B]", due: "text-[#6B4E00]", remind: "text-[#6B4E00]", later: "text-stone", none: "text-stone" };

export function JobActions({ jobId, actions, people, canEdit, onChange }: {
  jobId: string; actions: JobAction[]; people: { id: string; full_name: string }[]; canEdit: boolean; onChange?: () => void;
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [remind, setRemind] = useState("");
  const [who, setWho] = useState("");
  const [showDone, setShowDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const name = Object.fromEntries(people.map((p) => [p.id, p.full_name]));

  const open = actions.filter((a) => !a.done_at).sort((a, b) => (a.due_on ?? "9999").localeCompare(b.due_on ?? "9999"));
  const done = actions.filter((a) => a.done_at);

  function refresh() { onChange?.(); router.refresh(); }

  function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setError(null);
    start(async () => {
      const res = await saveRecord("job_actions", {
        job_id: jobId, title: title.trim(), due_on: due || null, remind_on: remind || null, assigned_to: who || null,
      });
      if (res.error) return setError(res.error);
      setTitle(""); setDue(""); setRemind(""); setWho("");
      refresh();
    });
  }
  function toggle(a: JobAction) {
    start(async () => {
      const res = await saveRecord("job_actions", { done_at: a.done_at ? null : new Date().toISOString() }, a.id);
      if (res.error) return setError(res.error);
      refresh();
    });
  }
  function remove(a: JobAction) {
    if (!confirm(`Delete "${a.title}"?`)) return;
    start(async () => {
      const res = await deleteRecord("job_actions", a.id);
      if (res.error) return setError(res.error);
      refresh();
    });
  }

  const row = (a: JobAction) => {
    const s = actionState(a);
    return (
      <li key={a.id} className="flex items-start gap-3 border-b border-line py-2.5 last:border-0">
        <input type="checkbox" aria-label={`Mark "${a.title}" done`} disabled={!canEdit || pending} checked={!!a.done_at} onChange={() => toggle(a)}
          className="mt-0.5 h-[18px] w-[18px] flex-none accent-onyx-dark" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={`text-sm ${a.done_at ? "text-stone line-through" : "text-charcoal"}`}>{a.title}</span>
          <span className={`text-xs ${a.done_at ? "text-stone" : TONE[s.key]}`}>
            {a.done_at ? `Done ${fmtDate(a.done_at)}` : s.label}
            {!a.done_at && a.remind_on && s.key !== "remind" && s.key !== "overdue" && s.key !== "due" ? ` · reminder ${fmtDate(a.remind_on)}` : ""}
            {a.assigned_to && name[a.assigned_to] ? ` · ${name[a.assigned_to]}` : ""}
          </span>
        </div>
        {canEdit && <button type="button" onClick={() => remove(a)} className="text-xs text-stone hover:text-onyx-dark" aria-label={`Delete "${a.title}"`}>Delete</button>}
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      {open.length === 0 ? <p className="text-sm text-stone">No open actions.</p> : <ul className="flex flex-col">{open.map(row)}</ul>}
      {done.length > 0 && (
        <div>
          <button type="button" onClick={() => setShowDone(!showDone)} className="text-xs text-stone underline">{showDone ? "Hide" : "Show"} {done.length} done</button>
          {showDone && <ul className="mt-1 flex flex-col">{done.map(row)}</ul>}
        </div>
      )}
      {canEdit && (
        <form onSubmit={add} className="grid grid-cols-1 gap-3 rounded-xl bg-cream/60 p-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label htmlFor={`act-${jobId}`} className={labelCls}>New action</label>
            <input id={`act-${jobId}`} className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Chase PO from client" />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`due-${jobId}`} className={labelCls}>Deadline</label>
            <input id={`due-${jobId}`} type="date" className={inputCls} value={due}
              onChange={(e) => setDue(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`rem-${jobId}`} className={labelCls}>Remind me on</label>
            <input id={`rem-${jobId}`} type="date" className={inputCls} value={remind} max={due || undefined} onChange={(e) => setRemind(e.target.value)} />
          </div>
          {people.length > 1 && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`who-${jobId}`} className={labelCls}>Who</label>
              <select id={`who-${jobId}`} className={inputCls} value={who} onChange={(e) => setWho(e.target.value)}>
                <option value="">Anyone</option>
                {people.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
              </select>
            </div>
          )}
          <div className="flex items-end gap-3">
            <button className={btn.primary} disabled={pending || !title.trim()}>{pending ? "Saving…" : "Add action"}</button>
          </div>
          {error && <p role="alert" className="text-sm text-onyx-dark sm:col-span-2">{error}</p>}
        </form>
      )}
    </div>
  );
}
