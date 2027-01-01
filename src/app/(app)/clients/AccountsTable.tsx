"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Empty, Table } from "@/components/ui";
import { STATUSES, countryName, statusOf, type ClientStatus } from "@/lib/clientStatus";
import { fmtDate, fmtMonth, money } from "@/lib/format";

export type AccountRow = {
  id: string; name: string; brand: string; group: string | null; country: string | null; currency: string;
  poRequired: boolean; supplierRegistered: boolean; outsideVat: boolean;
  status: ClientStatus; byHand: boolean; lastWork: string | null; nextWork: string | null; lastQuote: string | null; openQuotes: number;
  jobs12: number; jobsPrev: number; inv12: number | null; invPrev: number | null;
  poc: string | null; pocCount: number; search: string;
};

const NO_GROUP = "No group";
const VIEWS = [["group", "Group"], ["brand", "Brand"], ["status", "Status"]] as const;
type View = (typeof VIEWS)[number][0];

const selectCls = "h-11 rounded-full border border-line bg-white px-4 text-sm";

function Trend({ now, before }: { now: number; before: number }) {
  if (now === before) return null;
  return now > before
    ? <span className="text-[#2F5A2A]" aria-label="up on the year before">▲</span>
    : <span className="text-[#8A2B2B]" aria-label="down on the year before">▼</span>;
}

export function AccountsTable({ rows, rules, showMoney, initialQuery }: { rows: AccountRow[]; rules: Record<ClientStatus, string>; showMoney: boolean; initialQuery: string }) {
  const [q, setQ] = useState(initialQuery);
  const [status, setStatus] = useState<ClientStatus | null>(null);
  const [group, setGroup] = useState("");
  const [country, setCountry] = useState("");
  const [view, setView] = useState<View>("group");

  const needle = q.trim().toLowerCase();
  const inScope = rows.filter((r) => (!needle || r.search.includes(needle)) && (!group || (r.group ?? NO_GROUP) === group) && (!country || r.country === country));
  const shown = inScope.filter((r) => !status || r.status === status);

  const keyOf = (r: AccountRow) => view === "group" ? r.group ?? NO_GROUP : view === "brand" ? r.brand : r.status;
  const sections = new Map<string, AccountRow[]>();
  for (const r of shown) sections.set(keyOf(r), [...(sections.get(keyOf(r)) ?? []), r]);
  const order = [...sections.keys()].sort((a, b) => {
    if (view === "status") return STATUSES.findIndex((s) => s.key === a) - STATUSES.findIndex((s) => s.key === b);
    if (a === NO_GROUP || b === NO_GROUP) return a === NO_GROUP ? 1 : -1;
    return a.localeCompare(b);
  });

  const groups = [...new Set(rows.map((r) => r.group ?? NO_GROUP))].sort((a, b) => (a === NO_GROUP ? 1 : b === NO_GROUP ? -1 : a.localeCompare(b)));
  const countries = [...new Set(rows.map((r) => r.country).filter((c): c is string => !!c))].sort((a, b) => countryName(a).localeCompare(countryName(b)));
  const head = ["Account", "Group", "Country", "Status", "Last work", "Jobs, 12 months", ...(showMoney ? ["Invoiced, 12 months"] : []), "Point of contact"];

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {STATUSES.map((s) => {
          const of = inScope.filter((r) => r.status === s.key);
          const on = status === s.key;
          return (
            <button key={s.key} type="button" aria-pressed={on} onClick={() => setStatus(on ? null : s.key)}
              className={`flex flex-col items-start gap-2 rounded-[18px] border-2 bg-white p-4 text-left ${on ? "border-charcoal" : "border-transparent hover:border-line"}`}>
              <Badge tone={s.tone}>{s.label}</Badge>
              <span className="font-display text-[30px] leading-none">{of.length}</span>
              <span className="text-xs text-stone">{rules[s.key]}</span>
              {showMoney && s.key !== "prospect" && <span className="text-xs text-stone">{money(of.reduce((t, r) => t + (r.inv12 ?? 0), 0), "GBP", { compact: true })} invoiced in 12 months</span>}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <label className="sr-only" htmlFor="q">Search clients</label>
        <input id="q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search brand, account, group, contact or old spelling" className="h-11 min-w-0 flex-[1_1_280px] rounded-full border border-line bg-white px-4 text-sm" />
        <select aria-label="Group" className={selectCls} value={group} onChange={(e) => setGroup(e.target.value)}>
          <option value="">All groups</option>{groups.map((g) => <option key={g}>{g}</option>)}
        </select>
        <select aria-label="Country" className={selectCls} value={country} onChange={(e) => setCountry(e.target.value)}>
          <option value="">All countries</option>{countries.map((c) => <option key={c} value={c}>{countryName(c)}</option>)}
        </select>
        <select aria-label="Arrange by" className={selectCls} value={view} onChange={(e) => setView(e.target.value as View)}>
          {VIEWS.map(([k, l]) => <option key={k} value={k}>Arrange by {l.toLowerCase()}</option>)}
        </select>
      </div>

      <section className="min-w-0 rounded-[18px] bg-white p-6">
        {shown.length === 0 ? <Empty>{rows.length ? "No accounts match these filters." : "No clients yet. Add your first brand with “New client”."}</Empty> : (
          <Table head={head} minWidth={showMoney ? 1020 : 900}>
            {order.flatMap((k) => {
              const list = sections.get(k)!;
              return [
                <tr key={`h-${k}`} className="bg-cream/60">
                  <td colSpan={head.length}>
                    <span className="font-display text-[15px]">{view === "status" ? statusOf(k).label : k}</span>
                    <span className="ml-3 text-xs text-stone">
                      {list.length} account{list.length > 1 ? "s" : ""}
                      {showMoney && `, ${money(list.reduce((t, r) => t + (r.inv12 ?? 0), 0), "GBP", { compact: true })} invoiced in 12 months`}
                    </span>
                  </td>
                </tr>,
                ...list.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/clients/${r.id}`} className="font-semibold text-charcoal hover:text-onyx-dark">{r.name}</Link>
                      {(r.poRequired || r.supplierRegistered || r.outsideVat) && (
                        <span className="mt-1 block text-xs text-stone">{[r.poRequired && "PO needed", r.supplierRegistered && "Supplier registered", r.outsideVat && "Outside UK VAT"].filter(Boolean).join(" · ")}</span>
                      )}
                    </td>
                    <td>{r.group ?? <span className="text-stone">—</span>}</td>
                    <td>{r.country ? countryName(r.country) : "—"}</td>
                    <td><Badge tone={statusOf(r.status).tone}>{statusOf(r.status).label}</Badge>{r.byHand && <span className="mt-1 block text-xs text-stone">Set by hand</span>}</td>
                    <td className="whitespace-nowrap">
                      {r.nextWork ? `Next: ${fmtMonth(r.nextWork)}` : r.lastWork ? fmtDate(r.lastWork) : "—"}
                      {(r.openQuotes > 0 || (!r.lastWork && r.lastQuote)) && (
                        <span className="mt-1 block text-xs text-stone">{r.openQuotes > 0 ? `${r.openQuotes} quote${r.openQuotes > 1 ? "s" : ""} waiting` : `Quoted ${fmtDate(r.lastQuote)}`}</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap">{r.jobs12} <Trend now={r.jobs12} before={r.jobsPrev} /><span className="mt-1 block text-xs text-stone">{r.jobsPrev} the year before</span></td>
                    {showMoney && (
                      <td className="whitespace-nowrap">{money(r.inv12)} <Trend now={r.inv12 ?? 0} before={r.invPrev ?? 0} /><span className="mt-1 block text-xs text-stone">{money(r.invPrev)} the year before</span></td>
                    )}
                    <td>{r.poc ? <>{r.poc}{r.pocCount > 1 && <span className="text-stone"> +{r.pocCount - 1}</span>}</> : <span className="text-stone">None yet</span>}</td>
                  </tr>
                )),
              ];
            })}
          </Table>
        )}
      </section>
    </>
  );
}
