"use client";

import { Lock, LockOpen } from "lucide-react";

/** Padlock button. Locked = details can't be edited and the job can't be deleted. */
export function LockToggle({ locked, onToggle, disabled, size = "sm", label }: {
  locked: boolean; onToggle: () => void; disabled?: boolean; size?: "sm" | "md"; label?: string;
}) {
  const Icon = locked ? Lock : LockOpen;
  const text = locked ? "Locked. Click to unlock and edit or delete" : "Unlocked. Click to lock";
  return (
    <button type="button" disabled={disabled} onClick={(e) => { e.stopPropagation(); onToggle(); }}
      onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}
      aria-pressed={locked} aria-label={label ? `${label}: ${text}` : text} title={text}
      className={`inline-flex items-center gap-1.5 rounded-full ${size === "md" ? "h-9 border border-line bg-white px-3.5 text-xs" : "p-1.5"} ${locked ? "text-stone hover:bg-cream hover:text-charcoal" : "bg-[#F6E9C8] text-[#6B4E00]"} disabled:cursor-default disabled:opacity-60`}>
      <Icon size={size === "md" ? 14 : 13} aria-hidden />
      {size === "md" && (locked ? "Locked" : "Unlocked")}
    </button>
  );
}
