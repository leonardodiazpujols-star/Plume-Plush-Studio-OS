"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteRecord, saveRecord } from "@/app/actions/records";
import { btn } from "./ui";
import { fromWall, toWall } from "@/lib/tz";

export type Field = {
  name: string;
  label: string;
  type?: "text" | "number" | "date" | "datetime" | "month" | "select" | "checkbox" | "textarea" | "email" | "url" | "tags" | "multi";
  options?: { value: string; label: string }[];
  placeholder?: string;
  required?: boolean;
  wide?: boolean;
  hint?: string;
  tzField?: string; // datetime only: the field holding the venue's time zone, so times are typed and shown in local time there
};

type Values = Record<string, unknown>;

export const inputCls = "h-[44px] w-full rounded-xl border border-[#DCCFC5] bg-white px-3.5 text-sm text-charcoal disabled:bg-cream";
export const labelCls = "text-xs font-semibold uppercase tracking-[.08em] text-stone";

function toInput(f: Field, v: unknown, all: Values = {}): string {
  if (v === null || v === undefined) return "";
  if (f.type === "datetime" && typeof v === "string") {
    const tz = f.tzField ? all[f.tzField] : null;
    if (tz) return toWall(v, String(tz));
    const d = new Date(v);
    const off = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - off).toISOString().slice(0, 16);
  }
  if (f.type === "month" && typeof v === "string") return v.slice(0, 7);
  if (f.type === "tags" && Array.isArray(v)) return v.join(", ");
  return String(v);
}

function fromInput(f: Field, raw: unknown, all: Values = {}): unknown {
  if (f.type === "checkbox") return !!raw;
  if (f.type === "multi") return raw ?? [];
  const s = String(raw ?? "").trim();
  if (s === "") return f.type === "tags" ? [] : null;
  if (f.type === "number") return Number(s);
  if (f.type === "datetime" && f.tzField && all[f.tzField]) return fromWall(s, String(all[f.tzField]));
  if (f.type === "datetime") return new Date(s).toISOString();
  if (f.type === "month") return `${s}-01`;
  if (f.type === "tags") return s.split(",").map((t) => t.trim()).filter(Boolean);
  return s;
}

export function RecordForm({
  table, fields, initial = {}, id, fixed = {}, submitLabel = "Save", onSaved, redirectTo, deletable, readOnly, cols = 3, idKey = "id",
}: {
  table: Parameters<typeof saveRecord>[0];
  fields: Field[];
  initial?: Values;
  id?: string;
  fixed?: Values;
  submitLabel?: string;
  onSaved?: (id: string) => void;
  redirectTo?: string; // use {id} for the new record's id
  deletable?: { redirectTo: string; label?: string };
  readOnly?: boolean;
  cols?: number;
  idKey?: string;
}) {
  const router = useRouter();
  const [vals, setVals] = useState<Values>(() => Object.fromEntries(fields.map((f) => [f.name, f.type === "checkbox" ? !!initial[f.name] : f.type === "multi" ? (initial[f.name] ?? []) : toInput(f, initial[f.name], initial)])));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    const payload: Values = { ...fixed };
    for (const f of fields) {
      const v = fromInput(f, vals[f.name], vals);
      // Empty text stays empty text where the database doesn't accept "nothing"; on a new record its own defaults apply
      if (v === null && !id) continue;
      payload[f.name] = v === null && (f.type === "textarea" || initial[f.name] === "") ? "" : v;
    }
    start(async () => {
      const res = await saveRecord(table, payload, id, idKey);
      if (res.error) return setError(res.error);
      setSaved(true);
      if (onSaved && res.id) onSaved(res.id);
      if (redirectTo && res.id) router.push(redirectTo.replace("{id}", res.id));
      if (!id && !redirectTo) setVals(Object.fromEntries(fields.map((f) => [f.name, f.type === "checkbox" ? false : f.type === "multi" ? [] : ""])));
    });
  }

  function remove() {
    if (!id || !deletable) return;
    if (!confirm(deletable.label ?? "Delete this? This can't be undone.")) return;
    start(async () => {
      const res = await deleteRecord(table, id);
      if (res.error) return setError(res.error);
      router.push(deletable.redirectTo);
    });
  }

  const grid = cols === 1 ? "grid-cols-1" : cols === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3";

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <fieldset disabled={readOnly || pending} className={`grid grid-cols-1 gap-4 ${grid}`}>
        {fields.map((f) => {
          const fid = `${table}-${f.name}-${id ?? "new"}`;
          const span = f.wide || f.type === "textarea" || f.type === "multi" ? "sm:col-span-full" : "";
          if (f.type === "checkbox") {
            return (
              <label key={f.name} className={`flex min-h-[44px] items-center gap-2.5 self-end text-sm ${span}`}>
                <input type="checkbox" className="h-[18px] w-[18px] accent-onyx-dark" checked={!!vals[f.name]} onChange={(e) => setVals({ ...vals, [f.name]: e.target.checked })} />
                {f.label}
              </label>
            );
          }
          if (f.type === "multi") {
            const sel = (vals[f.name] as string[]) ?? [];
            return (
              <div key={f.name} className={`flex flex-col gap-2 ${span}`}>
                <span className={labelCls}>{f.label}</span>
                <div className="flex flex-wrap gap-2">
                  {f.options?.map((o) => {
                    const on = sel.includes(o.value);
                    return (
                      <button type="button" key={o.value} aria-pressed={on}
                        onClick={() => setVals({ ...vals, [f.name]: on ? sel.filter((s) => s !== o.value) : [...sel, o.value] })}
                        className={`h-9 rounded-full border px-3.5 text-xs ${on ? "border-charcoal bg-charcoal text-cream" : "border-line bg-white"}`}>
                        {o.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          }
          return (
            <div key={f.name} className={`flex flex-col gap-2 ${span}`}>
              <label htmlFor={fid} className={labelCls}>{f.label}{f.required && " *"}</label>
              {f.type === "select" ? (
                <select id={fid} required={f.required} className={inputCls} value={vals[f.name] as string} onChange={(e) => setVals({ ...vals, [f.name]: e.target.value })}>
                  <option value="">{f.placeholder ?? "Choose…"}</option>
                  {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              ) : f.type === "textarea" ? (
                <textarea id={fid} rows={3} placeholder={f.placeholder} className={`${inputCls} h-auto py-2.5`} value={vals[f.name] as string} onChange={(e) => setVals({ ...vals, [f.name]: e.target.value })} />
              ) : (
                <input id={fid} required={f.required} placeholder={f.placeholder} step={f.type === "number" ? "any" : undefined}
                  type={f.type === "datetime" ? "datetime-local" : f.type === "tags" ? "text" : f.type ?? "text"}
                  className={inputCls} value={vals[f.name] as string} onChange={(e) => setVals({ ...vals, [f.name]: e.target.value })} />
              )}
              {f.hint && <span className="text-xs text-stone">{f.hint}</span>}
            </div>
          );
        })}
      </fieldset>
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-3">
          <button className={btn.primary} disabled={pending}>{pending ? "Saving…" : submitLabel}</button>
          {saved && !error && <span role="status" className="text-sm text-stone">Saved</span>}
          {error && <span role="alert" className="text-sm text-onyx-dark">{error}</span>}
          {deletable && id && <button type="button" onClick={remove} className={`${btn.danger} ml-auto`}>Delete</button>}
        </div>
      )}
    </form>
  );
}
