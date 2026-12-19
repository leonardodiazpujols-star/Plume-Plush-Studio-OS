import { money } from "@/lib/format";

/** Simple horizontal bar list (label, value in GBP). */
export function HBars({ rows, max }: { rows: [string, number][]; max?: number }) {
  const top = max ?? Math.max(1, ...rows.map((r) => Math.abs(r[1])));
  if (rows.length === 0) return <p className="text-sm text-stone">No data yet.</p>;
  return (
    <ul className="flex flex-col gap-2.5 text-[13px]">
      {rows.map(([label, v]) => (
        <li key={label} className="grid grid-cols-[minmax(120px,200px)_1fr_auto] items-center gap-3">
          <span className="truncate">{label}</span>
          <span className="h-3 rounded-full bg-cream"><span className="block h-3 rounded-full bg-onyx" style={{ width: `${Math.max(2, (Math.abs(v) / top) * 100)}%` }} /></span>
          <span className="w-24 text-right font-semibold">{money(v, "GBP", { compact: true })}</span>
        </li>
      ))}
    </ul>
  );
}

/** Vertical month bars. */
export function MonthBars({ data, label }: { data: { month: string; value: number; highlight?: boolean }[]; label: string }) {
  const top = Math.max(1, ...data.map((d) => d.value));
  return (
    <div role="img" aria-label={label} className="flex flex-col gap-2">
      <div className="flex h-[220px] items-end gap-2 border-b border-line px-1">
        {data.map((d) => (
          <div key={d.month} className="flex flex-1 flex-col items-center justify-end gap-1.5">
            <span className={`text-[10px] ${d.highlight ? "font-semibold text-onyx-dark" : "text-stone"}`}>{d.value ? money(d.value, "GBP", { compact: true }).replace(".0k", "k") : ""}</span>
            <div className={`w-full rounded-t-md ${d.highlight ? "bg-onyx" : "bg-onyx-soft"}`} style={{ height: `${Math.max(d.value ? 3 : 0, (d.value / top) * 180)}px` }} />
          </div>
        ))}
      </div>
      <div className="flex gap-2 px-1 text-center text-[11px] text-stone">
        {data.map((d) => <span key={d.month} className="flex-1">{new Date(`${d.month}-15`).toLocaleDateString("en-GB", { month: "short" })}</span>)}
      </div>
    </div>
  );
}
