import Link from "next/link";

export function PageHeader({ eyebrow, title, children }: { eyebrow: string; title: string; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end gap-4">
      <div className="flex flex-[1_1_260px] flex-col gap-1">
        <span className="text-xs uppercase tracking-[.18em] text-onyx-dark">{eyebrow}</span>
        <h1 className="font-display text-[34px] font-medium leading-tight">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2.5">{children}</div>}
    </header>
  );
}

export function Card({ title, aside, children, className = "" }: { title?: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`flex min-w-0 flex-col gap-4 rounded-[18px] bg-white p-6 ${className}`}>
      {(title || aside) && (
        <div className="flex flex-wrap items-center gap-3">
          {title && <h2 className="flex-auto font-display text-[22px] font-medium">{title}</h2>}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

export const btn = {
  primary: "inline-flex h-11 items-center justify-center rounded-full bg-charcoal px-5 text-[13px] font-semibold tracking-[.04em] text-cream disabled:opacity-50",
  ghost: "inline-flex h-11 items-center justify-center rounded-full border border-line bg-white px-5 text-[13px] text-charcoal disabled:opacity-50",
  small: "inline-flex h-9 items-center justify-center rounded-full border border-line bg-white px-3.5 text-xs text-charcoal disabled:opacity-50",
  danger: "inline-flex h-9 items-center justify-center rounded-full border border-line bg-white px-3.5 text-xs text-onyx-dark disabled:opacity-50",
};

export function LinkButton({ href, children, kind = "primary" }: { href: string; children: React.ReactNode; kind?: keyof typeof btn }) {
  return <Link href={href} className={btn[kind]}>{children}</Link>;
}

const TONES = {
  neutral: "bg-cream text-charcoal",
  dark: "bg-charcoal text-gold",
  pink: "bg-onyx-soft text-onyx-dark",
  good: "bg-[#E3EEDF] text-[#2F5A2A]",
  warn: "bg-[#F6E9C8] text-[#6B4E00]",
  bad: "bg-[#F4D9D9] text-[#8A2B2B]",
};
export type Tone = keyof typeof TONES;

export function Badge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: Tone }) {
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${TONES[tone]}`}>{children}</span>;
}

export function statusTone(s: string): Tone {
  if (s === "paid" || s === "accepted") return "good";
  if (s === "overdue" || s === "rejected" || s === "void") return "bad";
  if (s === "sent" || s === "part_paid") return "warn";
  return "neutral";
}

export function Table({ head, children, minWidth = 680 }: { head: React.ReactNode[]; children: React.ReactNode; minWidth?: number }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]" style={{ minWidth }}>
        <thead>
          <tr className="border-b border-line text-left text-[11px] uppercase tracking-[.08em] text-stone">
            {head.map((h, i) => <th key={i} className="px-3 py-2.5 font-semibold">{h}</th>)}
          </tr>
        </thead>
        <tbody className="[&>tr]:border-b [&>tr]:border-[#F1E9E2] [&>tr:last-child]:border-0 [&_td]:px-3 [&_td]:py-3 [&_td]:align-middle">{children}</tbody>
      </table>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-cream px-4 py-6 text-center text-sm text-stone">{children}</p>;
}

export function Stat({ label, value, sub, dark }: { label: string; value: React.ReactNode; sub?: React.ReactNode; dark?: boolean }) {
  return (
    <div className={`flex flex-col gap-2.5 rounded-[18px] p-[22px] ${dark ? "bg-charcoal text-cream" : "bg-white"}`}>
      <span className={`text-xs font-semibold uppercase tracking-[.1em] ${dark ? "text-gold" : "text-stone"}`}>{label}</span>
      <span className="font-display text-[34px] leading-none">{value}</span>
      {sub && <span className={`text-xs ${dark ? "text-[#CFC6BB]" : "text-stone"}`}>{sub}</span>}
    </div>
  );
}

export function Tabs({ items, current }: { items: { key: string; label: string; href: string }[]; current: string }) {
  return (
    <nav className="flex flex-wrap gap-1.5 border-b border-line text-[13px]">
      {items.map((t) => (
        <Link key={t.key} href={t.href} aria-current={t.key === current ? "page" : undefined}
          className={`-mb-px px-3.5 py-2.5 ${t.key === current ? "border-b-2 border-onyx font-semibold text-charcoal" : "text-stone hover:text-charcoal"}`}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
