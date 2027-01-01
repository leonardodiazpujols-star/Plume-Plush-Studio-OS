"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Empty, Table } from "@/components/ui";
import { fmtDate } from "@/lib/format";
import type { Contact } from "@/lib/types";

export type ContactRow = Contact & { account: string; group: string | null; search: string };

export function ContactsTable({ rows }: { rows: ContactRow[] }) {
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<"" | "commercial" | "billing">("");
  const [past, setPast] = useState(false);
  const needle = q.trim().toLowerCase();
  const shown = rows.filter((r) => (past || r.active) && (!needle || r.search.includes(needle)) && (!only || (only === "commercial" ? r.is_commercial : r.is_billing)));
  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        <label className="sr-only" htmlFor="cq">Search contacts</label>
        <input id="cq" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, account, group or email" className="h-11 min-w-0 flex-[1_1_280px] rounded-full border border-line bg-white px-4 text-sm" />
        <select aria-label="Type of contact" className="h-11 rounded-full border border-line bg-white px-4 text-sm" value={only} onChange={(e) => setOnly(e.target.value as typeof only)}>
          <option value="">All contacts</option><option value="commercial">Commercial</option><option value="billing">Billing</option>
        </select>
        <label className="flex h-11 items-center gap-2.5 text-sm"><input type="checkbox" className="h-[18px] w-[18px] accent-onyx-dark" checked={past} onChange={(e) => setPast(e.target.checked)} />Show people who left</label>
      </div>
      <section className="min-w-0 rounded-[18px] bg-white p-6">
        {shown.length === 0 ? <Empty>{rows.length ? "No contacts match." : "No contacts yet. Add them on an account’s page."}</Empty> : (
          <Table head={["Name", "Account", "Group", "Email", "Phone", "Last contact"]} minWidth={860}>
            {shown.map((c) => (
              <tr key={c.id}>
                <td>
                  <span className="font-semibold">{c.name}</span>{c.role && <span className="mt-1 block text-xs text-stone">{c.role}</span>}
                  <span className="mt-1 flex flex-wrap gap-1.5">{c.is_primary && <Badge tone="dark">Main</Badge>}{c.is_billing && <Badge tone="pink">Billing</Badge>}{!c.active && <Badge tone="bad">Left</Badge>}</span>
                </td>
                <td>{c.billing_entity_id ? <Link href={`/clients/${c.billing_entity_id}#contacts`} className="font-semibold text-charcoal hover:text-onyx-dark">{c.account}</Link> : c.account}</td>
                <td>{c.group ?? "—"}</td>
                <td>{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : "—"}</td>
                <td>{c.phone ? <a href={`tel:${c.phone}`}>{c.phone}</a> : "—"}</td>
                <td className="whitespace-nowrap">{fmtDate(c.last_contact_on)}</td>
              </tr>
            ))}
          </Table>
        )}
      </section>
    </>
  );
}
