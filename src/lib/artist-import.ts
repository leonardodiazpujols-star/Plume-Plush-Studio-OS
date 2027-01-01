import { CURRENCIES } from "./format";
import type { Artist, Level } from "./types";

export type ImportRow = Pick<Artist, "name" | "email" | "phone" | "instagram" | "portfolio_url" | "country" | "city" | "covers" | "travel" | "hourly_rate" | "day_rate" | "rate_note" | "languages" | "do_not_book" | "blacklisted_by" | "notes"> & {
  level: Level | null; rate_currency: string | null; crafts: string[];
};

export const IMPORT_COLUMNS = ["name", "email", "phone", "instagram", "portfolio_url", "country", "city", "covers", "crafts", "level", "travel",
  "hourly_rate", "day_rate", "rate_currency", "rate_note", "languages", "do_not_book", "blacklisted_by", "notes"] as const;

/** Splits CSV text into rows, allowing quoted cells with commas and line breaks. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const t = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

/** Reads an artist file. Lists inside a cell (crafts, languages, blacklisted_by) are separated by ";". */
export function readArtistFile(text: string): { rows: ImportRow[]; error?: string } {
  const [head, ...body] = parseCsv(text);
  const cols = (head ?? []).map((h) => h.trim().toLowerCase());
  const missing = IMPORT_COLUMNS.filter((c) => !cols.includes(c));
  if (missing.length) return { rows: [], error: `This doesn't look like an artist import file. Missing columns: ${missing.join(", ")}.` };
  const rows = body.map((r) => {
    const g = (c: (typeof IMPORT_COLUMNS)[number]) => (r[cols.indexOf(c)] ?? "").trim() || null;
    const list = (c: (typeof IMPORT_COLUMNS)[number]) => (g(c) ?? "").split(";").map((x) => x.trim()).filter(Boolean);
    const num = (c: (typeof IMPORT_COLUMNS)[number]) => { const n = Number(g(c)); return g(c) && Number.isFinite(n) ? n : null; };
    const one = <T extends string>(v: string | null, allowed: readonly T[]) => (allowed as readonly string[]).includes(v ?? "") ? (v as T) : null;
    return {
      name: g("name") ?? "", email: g("email"), phone: g("phone"), instagram: g("instagram"), portfolio_url: g("portfolio_url"),
      country: /^[A-Za-z]{2}$/.test(g("country") ?? "") ? g("country")!.toUpperCase() : null, city: g("city"), covers: g("covers"), crafts: list("crafts"),
      level: one(g("level"), ["vip", "professional", "average"] as const), travel: one(g("travel"), ["yes", "potentially", "no"] as const),
      hourly_rate: num("hourly_rate"), day_rate: num("day_rate"), rate_currency: one(g("rate_currency"), CURRENCIES), rate_note: g("rate_note"),
      languages: list("languages"), do_not_book: g("do_not_book") === "yes", blacklisted_by: list("blacklisted_by"), notes: g("notes") ?? "",
    };
  }).filter((r) => r.name);
  return { rows };
}
