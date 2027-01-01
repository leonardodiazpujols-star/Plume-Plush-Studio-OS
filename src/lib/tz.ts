/** Venue time zones offered on a booking. */
export const TIMEZONES = [
  { value: "Europe/London", label: "UK / Ireland" },
  { value: "Europe/Paris", label: "France, Germany, Italy, Spain (central Europe)" },
  { value: "Europe/Athens", label: "Greece, Finland (eastern Europe)" },
  { value: "Asia/Dubai", label: "UAE / Oman" },
  { value: "Asia/Riyadh", label: "Saudi Arabia, Kuwait, Qatar, Bahrain" },
];

/** An instant as the clock on the venue's wall: "2027-03-04T10:00". */
export function toWall(iso: string, tz: string): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** The reverse: a wall-clock time at the venue to an instant. */
export function fromWall(wall: string, tz: string): string {
  const want = Date.parse(`${wall.slice(0, 16)}:00Z`);
  let t = want;
  for (let i = 0; i < 2; i++) t += want - Date.parse(`${toWall(new Date(t).toISOString(), tz)}:00Z`);
  return new Date(t).toISOString();
}

export function venueDate(iso: string, tz: string) {
  return new Date(iso).toLocaleDateString("en-GB", { timeZone: tz, weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

/** "10:00 to 16:00", or "from 10:00" without an end time. Includes the end date when it runs over several days. */
export function venueHours(starts: string, ends: string | null, tz: string) {
  const a = toWall(starts, tz);
  if (!ends) return `from ${a.slice(11)}`;
  const b = toWall(ends, tz);
  return `${a.slice(11)} to ${b.slice(11)}${a.slice(0, 10) === b.slice(0, 10) ? "" : ` on ${venueDate(ends, tz)}`}`;
}
