import Link from "next/link";
import type { TaskList } from "@/lib/urgent";

const SHOWN = 5;

export function UrgentTasks({ lists }: { lists: TaskList[] }) {
  if (lists.length === 0) return null;
  return (
    <section aria-label="Urgent tasks" className="grid grid-cols-[repeat(auto-fit,minmax(250px,1fr))] gap-4">
      {lists.map((l) => (
        <div key={l.key} className="flex min-w-0 flex-col gap-3 rounded-[18px] bg-white p-5">
          <div className="flex items-center gap-3">
            <h2 className="flex-auto font-display text-[19px] font-medium">{l.title}</h2>
            <span className={`font-display text-[28px] leading-none ${l.tasks.length ? "text-onyx-dark" : "text-stone"}`}>{l.tasks.length}</span>
          </div>
          {l.tasks.length === 0 ? <p className="text-sm text-stone">{l.empty}</p> : (
            <ul className="flex flex-col divide-y divide-[#F1E9E2]">
              {l.tasks.slice(0, SHOWN).map((t) => (
                <li key={t.key}>
                  <Link href={t.href} className="flex flex-col gap-0.5 py-2 text-charcoal">
                    <span className="truncate text-sm font-semibold">{t.title}</span>
                    <span className={`truncate text-xs ${t.late ? "font-semibold text-[#8A2B2B]" : "text-stone"}`}>{t.detail}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {l.tasks.length > SHOWN && <Link href={l.href} className="mt-auto text-xs text-onyx-dark">See all {l.tasks.length} →</Link>}
        </div>
      ))}
    </section>
  );
}
