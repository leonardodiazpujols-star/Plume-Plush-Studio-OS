import nodemailer from "nodemailer";

/** Keys live in the server's environment only, never in the database or the browser. */
export const emailReady = () => !!(process.env.SMTP_USER && process.env.SMTP_PASSWORD);
export const whatsappReady = () => !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
export const senderAddress = () => process.env.SMTP_FROM || process.env.SMTP_USER || "";

/** retry = the message certainly did not leave, so trying again can't send it twice. */
export class SendError extends Error {
  constructor(message: string, public retry: boolean) { super(message); }
}

export type Email = {
  to: string[]; cc?: string[]; replyTo?: string; subject: string; html: string; text: string;
  attachments?: { filename: string; content: Buffer; contentType: string }[];
};

export async function sendEmail(e: Email): Promise<string> {
  if (!emailReady()) throw new SendError("The email account isn't connected yet.", true);
  const port = Number(process.env.SMTP_PORT || 465);
  const t = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com", port, secure: port === 465, requireTLS: port !== 465 && process.env.SMTP_HOST !== "127.0.0.1",
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }, connectionTimeout: 10000, socketTimeout: 20000,
  });
  try {
    const r = await t.sendMail({ from: { name: "Plume & Plush", address: senderAddress() }, to: e.to, cc: e.cc, replyTo: e.replyTo || undefined, subject: e.subject, html: e.html, text: e.text, attachments: e.attachments });
    return r.messageId;
  } catch (err) {
    const x = err as { code?: string; responseCode?: number; message?: string };
    if (x.code === "EAUTH") throw new SendError("The email account refused the sign-in. Check its app password.", true);
    const before = ["ECONNECTION", "EDNS", "ETLS"].includes(x.code ?? "") || (!!x.responseCode && x.responseCode >= 400 && x.responseCode < 500);
    throw new SendError(x.message ?? "The email could not be sent.", before);
  } finally { t.close(); }
}

/** Sends an approved WhatsApp template. Businesses can only start a conversation with one. */
export async function sendWhatsApp(to: string, template: string, params: string[]): Promise<string> {
  if (!whatsappReady()) throw new SendError("WhatsApp isn't connected yet.", true);
  const base = process.env.WHATSAPP_API_BASE || "https://graph.facebook.com/v24.0";
  const res = await fetch(`${base}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST", signal: AbortSignal.timeout(20000),
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp", to, type: "template",
      template: { name: template, language: { code: "en_GB" }, components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }] },
    }),
  }).catch((e: Error) => { throw new SendError(`WhatsApp didn't answer: ${e.message}`, false); });
  const j = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message: string } };
  if (!res.ok) throw new SendError(j.error?.message ?? `WhatsApp error ${res.status}`, res.status === 429 || res.status === 401);
  return j.messages?.[0]?.id ?? "";
}
