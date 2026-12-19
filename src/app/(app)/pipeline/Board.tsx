"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { DndContext, PointerSensor, KeyboardSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { saveRecord } from "@/app/actions/records";
import { Badge } from "@/components/ui";

export type CardData = {
  id: string; title: string; client: string; ref: string | null; value: string | null; month: string | null;
  stageId: string | null; flags: { label: string; tone: "warn" | "bad" | "pink" }[];
};
export type Column = { id: string; name: string; color: string; side: boolean };

function JobCard({ c, canEdit }: { c: CardData; canEdit: boolean }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: c.id, disabled: !canEdit });
  const style = transform ? { transform: `translate(${transform.x}px, ${transform.y}px)`, zIndex: 50 } : undefined;
  return (
    <div ref={setNodeRef} style={style} {...listeners} {...attributes}
      className={`flex flex-col gap-1.5 rounded-[10px] bg-white p-3 shadow-[0_1px_3px_rgba(44,44,44,.08)] ${canEdit ? "cursor-grab touch-none" : ""} ${isDragging ? "opacity-80 shadow-lg" : ""}`}>
      {c.ref && <span className="text-[11px] text-stone">{c.ref}</span>}
      <Link href={`/pipeline/${c.id}`} className="text-[13px] font-semibold leading-snug text-charcoal hover:text-onyx-dark" onPointerDown={(e) => e.stopPropagation()}>{c.client}</Link>
      <span className="text-xs text-stone">{c.title}{c.month ? ` · ${c.month}` : ""}</span>
      {c.value && <span className="text-[13px] font-semibold">{c.value}</span>}
      {c.flags.length > 0 && <div className="flex flex-wrap gap-1">{c.flags.map((f) => <Badge key={f.label} tone={f.tone}>{f.label}</Badge>)}</div>}
    </div>
  );
}

function Lane({ col, cards, canEdit }: { col: Column; cards: CardData[]; canEdit: boolean }) {
  const router = useRouter();
  const { setNodeRef, isOver } = useDroppable({ id: col.id });
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(col.name);
  async function rename() {
    setEditing(false);
    if (name.trim() && name !== col.name) {
      await saveRecord("pipeline_stages", { name: name.trim() }, col.id);
      router.refresh();
    }
  }
  return (
    <div ref={setNodeRef} className={`flex w-[230px] flex-none flex-col gap-2.5 rounded-[14px] p-3 ${isOver ? "bg-onyx-soft" : "bg-[#EFE7DF]"}`}>
      <div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-[.06em]">
        <span aria-hidden className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: col.color }} />
        {editing ? (
          <input autoFocus aria-label="Stage name" value={name} onChange={(e) => setName(e.target.value)} onBlur={rename}
            onKeyDown={(e) => { if (e.key === "Enter") rename(); if (e.key === "Escape") { setName(col.name); setEditing(false); } }}
            className="min-w-0 flex-1 rounded border border-line bg-white px-1.5 py-1 text-xs normal-case" />
        ) : (
          <button type="button" disabled={!canEdit} onClick={() => setEditing(true)} title={canEdit ? "Click to rename" : undefined} className="flex-1 text-left uppercase">{col.name}</button>
        )}
        <span className="text-stone">{cards.length}</span>
      </div>
      {cards.map((c) => <JobCard key={c.id} c={c} canEdit={canEdit} />)}
    </div>
  );
}

export function Board({ columns, cards: initial, canEdit }: { columns: Column[]; cards: CardData[]; canEdit: boolean }) {
  const router = useRouter();
  const [cards, setCards] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  useEffect(() => setCards(initial), [initial]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));

  function onDragEnd(e: DragEndEvent) {
    const to = e.over?.id as string | undefined;
    const id = e.active.id as string;
    const card = cards.find((c) => c.id === id);
    if (!to || !card || card.stageId === to) return;
    setCards(cards.map((c) => (c.id === id ? { ...c, stageId: to } : c)));
    start(async () => {
      const res = await saveRecord("jobs", { stage_id: to, stage_changed_at: new Date().toISOString() }, id);
      if (res.error) { setError(res.error); setCards(initial); }
      router.refresh();
    });
  }

  const main = columns.filter((c) => !c.side);
  const side = columns.filter((c) => c.side);
  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      {error && <p role="alert" className="text-sm text-onyx-dark">{error}</p>}
      <div className="flex gap-3.5 overflow-x-auto pb-3">
        {main.map((col) => <Lane key={col.id} col={col} cards={cards.filter((c) => c.stageId === col.id)} canEdit={canEdit} />)}
      </div>
      {side.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-[.1em] text-stone">Side lane</span>
          <div className="flex gap-3.5 overflow-x-auto pb-3">
            {side.map((col) => <Lane key={col.id} col={col} cards={cards.filter((c) => c.stageId === col.id)} canEdit={canEdit} />)}
          </div>
        </div>
      )}
    </DndContext>
  );
}
