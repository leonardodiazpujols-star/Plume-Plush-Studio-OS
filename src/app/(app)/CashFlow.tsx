import Link from "next/link";
import type { cashByAccount } from "@/lib/cash";
import { Card, Table } from "@/components/ui";
import { money } from "@/lib/format";

/** Zeros are shown as a dash so the accounts with movement stand out. */
const amt = (n: number, c: string, minus = false) => (Math.abs(n) < 0.005 ? <span className="text-stone">–</span> : `${minus ? "−" : ""}${money(n, c)}`);

export function CashFlow({ cash, period, years, seePay }: { cash: ReturnType<typeof cashByAccount>; period: string; years: string[]; seePay: boolean }) {
  const { rows, total, undated, noRate } = cash;
  const head = ["Account", "Gross in", "VAT", ...(seePay ? ["Paid to artists", "Net"] : []), "Still to come in", "Of which overdue"];
  return (
    <Card title="Cash flow by account" aside={
      <nav aria-label="Cash flow period" className="flex flex-wrap gap-1.5">
        {[...years.map((y) => ({ key: y, label: y })), { key: "", label: "All time" }].map((y) => (
          <Link key={y.label} href={`/?cash=${y.key || "all"}`} scroll={false} aria-current={y.key === period ? "true" : undefined}
            className={`inline-flex h-8 items-center rounded-full border px-3 text-xs ${y.key === period ? "border-charcoal bg-charcoal text-cream" : "border-line bg-white text-charcoal"}`}>{y.label}</Link>
        ))}
      </nav>
    }>
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
        {([["Gross in", total.gross], ...(seePay ? [["Net", total.net]] : []), ["Still to come in", total.due], ["Overdue", total.overdue]] as [string, number][]).map(([l, v]) => (
          <div key={l} className="flex flex-col gap-1.5 rounded-xl bg-cream px-4 py-3.5">
            <dt className="text-[11px] font-semibold uppercase tracking-[.1em] text-stone">{l}</dt>
            <dd className={`font-display text-[26px] leading-none ${l === "Overdue" && v > 0 ? "text-[#8A2B2B]" : ""}`}>{money(v, "GBP", { compact: true })}</dd>
          </div>
        ))}
      </dl>
      <Table head={head} minWidth={seePay ? 820 : 620}>
        {rows.map((r) => (
          <tr key={r.key}>
            <td className="whitespace-nowrap font-semibold">{r.label}</td>
            <td>{amt(r.gross, r.currency)}</td>
            <td>{amt(r.vat, r.currency, true)}</td>
            {seePay && <td>{amt(r.artists, r.currency, true)}</td>}
            {seePay && <td className="font-semibold">{amt(r.net, r.currency)}</td>}
            <td>{amt(r.due, r.currency)}</td>
            <td className={r.overdue > 0 ? "font-semibold text-[#8A2B2B]" : ""}>{amt(r.overdue, r.currency)}</td>
          </tr>
        ))}
        <tr className="font-semibold">
          <td>Total in GBP</td><td>{amt(total.gross, "GBP")}</td><td>{amt(total.vat, "GBP", true)}</td>
          {seePay && <td>{amt(total.artists, "GBP", true)}</td>}{seePay && <td>{amt(total.net, "GBP")}</td>}
          <td>{amt(total.due, "GBP")}</td><td>{amt(total.overdue, "GBP")}</td>
        </tr>
      </Table>
      <p className="text-xs text-stone">
        Gross is what clients paid in{period ? ` during ${period}` : ""}.{seePay ? " Net is gross minus VAT and what was paid to artists." : ""} Still to come in covers every unpaid invoice, whatever the year.
        {undated > 0 && ` ${undated} paid invoice${undated > 1 ? "s have" : " has"} no payment date, so the invoice date is used. Open the invoice to set it.`}
        {noRate.length > 0 && ` No exchange rate available for ${noRate.join(", ")}, so the GBP total leaves it out.`}
      </p>
    </Card>
  );
}
