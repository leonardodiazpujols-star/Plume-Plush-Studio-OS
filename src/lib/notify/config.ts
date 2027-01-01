import type { SupabaseClient } from "@supabase/supabase-js";

export type NotifySettings = {
  mode: "off" | "test" | "live"; test_email: string; test_phone: string; cc_documents: string; reply_to: string;
  whatsapp: boolean; artist_paid: boolean; reminder_hours: number; followup_hours: number;
};
export const NOTIFY_DEFAULTS: NotifySettings = {
  mode: "off", test_email: "", test_phone: "", cc_documents: "", reply_to: "", whatsapp: false, artist_paid: true, reminder_hours: 72, followup_hours: 18,
};

export async function loadNotifySettings(supabase: SupabaseClient): Promise<NotifySettings> {
  const { data } = await supabase.from("app_settings").select("value").eq("key", "notifications").maybeSingle();
  return { ...NOTIFY_DEFAULTS, ...((data?.value ?? {}) as Partial<NotifySettings>) };
}

export const EMAIL_RE = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
/** Splits "a@x.com, b@y.com". Returns null when any address looks wrong. */
export function parseEmails(s: string): string[] | null {
  const list = s.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);
  return list.every((x) => EMAIL_RE.test(x)) ? [...new Set(list)] : null;
}

/** Digits with country code, as WhatsApp needs them. Null when the number has no clear country code. */
export function waNumber(phone: string | null | undefined): string | null {
  const raw = (phone ?? "").trim();
  const d = raw.replace(/\(0\)/g, "").replace(/\D/g, "").replace(/^00/, "");
  if (d.length < 9 || d.length > 15 || d.startsWith("0")) return null;
  // "+44…", "0044…", or a number long enough to already include its country code
  return raw.startsWith("+") || raw.startsWith("00") || d.length >= 11 ? d : null;
}
