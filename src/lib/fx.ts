// Exchange rates from Frankfurter (free, no key). https://frankfurter.dev
const API = "https://api.frankfurter.dev/v2";

type Rate = { date: string; base: string; quote: string; rate: number };

/** Today's rates from £1 into the given currencies. Cached for 6 hours. */
export async function latestFromGBP(quotes: string[]): Promise<Rate[]> {
  try {
    const res = await fetch(`${API}/rates?base=GBP&quotes=${quotes.join(",")}`, { next: { revalidate: 21600 } });
    if (!res.ok) return [];
    return (await res.json()) as Rate[];
  } catch {
    return [];
  }
}

/** How many GBP one unit of `currency` was worth on `date`. Used to lock the rate on a document. */
export async function toGBPRate(currency: string, date: string): Promise<number | null> {
  if (currency === "GBP") return 1;
  try {
    const res = await fetch(`${API}/rate/${currency}/GBP?date=${date}`, { next: { revalidate: 86400 } });
    if (!res.ok) return null;
    const r = (await res.json()) as Rate;
    return r.rate;
  } catch {
    return null;
  }
}
