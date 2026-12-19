import { daysBetween, fmtDate, today } from "./format";

export type JobAction = {
  id: string; job_id: string; title: string; due_on: string | null; remind_on: string | null;
  assigned_to: string | null; done_at: string | null; created_at: string;
};

export type ActionKey = "overdue" | "due" | "remind" | "later" | "none";

/** Where an open action stands today: overdue, due today, reminder reached, later, or no date. */
export function actionState(a: Pick<JobAction, "due_on" | "remind_on">, t = today()): { key: ActionKey; label: string } {
  if (a.due_on && a.due_on < t) {
    const d = daysBetween(a.due_on, t);
    return { key: "overdue", label: `Overdue by ${d} day${d > 1 ? "s" : ""} (was due ${fmtDate(a.due_on)})` };
  }
  if (a.due_on === t) return { key: "due", label: "Due today" };
  if (a.remind_on && a.remind_on <= t) return { key: "remind", label: a.due_on ? `Reminder · due ${fmtDate(a.due_on)}` : "Reminder" };
  if (a.due_on) return { key: "later", label: `Due ${fmtDate(a.due_on)}` };
  return { key: "none", label: "No deadline" };
}

/** The open action that matters most: overdue first, then the nearest deadline. */
export function nextAction(list: JobAction[]): JobAction | null {
  const open = list.filter((a) => !a.done_at);
  if (!open.length) return null;
  return open.sort((a, b) => (a.due_on ?? "9999").localeCompare(b.due_on ?? "9999") || a.created_at.localeCompare(b.created_at))[0];
}
