// Forwarding mail sent to Omnirent's own addresses (info@getomnirent.com)
// to an inbox the owner already reads. Resend receives the mail for
// getomnirent.com and calls our webhook (/api/email/inbound); we fetch the
// message from Resend and send it on from no-reply@, with "Reply" going back
// to the original sender. Server only. No extra library.
//
// Needs RESEND_RECEIVING_API_KEY (reading received mail needs a full-access
// key; the sending key can't), RESEND_INBOUND_WEBHOOK_SECRET (Resend signs
// each call) and FORWARD_TO_EMAIL. Without them nothing is forwarded.

import { createHmac, timingSafeEqual } from "node:crypto";
import { sendEmail } from "./email.ts";

export const DEFAULT_FORWARD_ADDRESSES = "info@getomnirent.com";
const MAX_AGE_SECONDS = 5 * 60;

// Resend signs webhooks the Svix way: HMAC-SHA256 over "id.timestamp.body"
// with the base64 secret after "whsec_"; the header holds one or more
// "v1,<base64>" signatures separated by spaces.
export function webhookSignatureOk(
  raw: string,
  h: { id: string | null; timestamp: string | null; signature: string | null },
  secret: string | undefined,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): boolean {
  if (!secret || !h.id || !h.timestamp || !h.signature) return false;
  const ts = Number(h.timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSeconds - ts) > MAX_AGE_SECONDS) return false;
  const key = Buffer.from(secret.startsWith("whsec_") ? secret.slice(6) : secret, "base64");
  if (key.length === 0) return false;
  const want = Buffer.from(createHmac("sha256", key).update(`${h.id}.${h.timestamp}.${raw}`).digest("base64"));
  return h.signature.split(" ").some((part) => {
    const [version, sig] = part.split(",");
    if (version !== "v1" || !sig) return false;
    const got = Buffer.from(sig);
    return got.length === want.length && timingSafeEqual(got, want);
  });
}

function addressOf(s: string): string {
  const m = s.match(/<([^>]+)>/);
  return (m ? m[1] : s).trim().toLowerCase();
}

// The received email's id, when it was sent to one of our forwarded
// addresses; otherwise null (other events, other addresses).
export function forwardableId(event: unknown, addresses: string = DEFAULT_FORWARD_ADDRESSES): string | null {
  const e = event as { type?: unknown; data?: { email_id?: unknown; to?: unknown } } | null;
  if (e?.type !== "email.received") return null;
  const id = e.data?.email_id;
  if (typeof id !== "string" || !/^[\w-]{1,100}$/.test(id)) return null;
  const wanted = addresses.split(",").map((a) => a.trim().toLowerCase()).filter(Boolean);
  const to = Array.isArray(e.data?.to) ? e.data.to : [];
  return to.some((t) => typeof t === "string" && wanted.includes(addressOf(t))) ? id : null;
}

type Received = { from?: string; subject?: string | null; html?: string | null; text?: string | null };
type Attachment = { filename?: string; download_url?: string };

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
}

// The forwarded message: same subject (with "Fwd:"), a one-line note saying
// who wrote, the original text/HTML, and "Reply" going to the sender.
export function buildForward(mail: Received, files: Attachment[], to: string) {
  const sender = (mail.from ?? "").slice(0, 300);
  const subject = (mail.subject || "(no subject)").replace(/[\r\n]+/g, " ").slice(0, 300);
  const note = `Forwarded from ${DEFAULT_FORWARD_ADDRESSES.split(",")[0]}. From: ${sender}`;
  const text = mail.text || (mail.html ? mail.html.replace(/<[^>]+>/g, " ") : "");
  return {
    to,
    subject: subject.startsWith("Fwd:") ? subject : `Fwd: ${subject}`,
    text: `${note}\n\n${text}`,
    html: `<p style="font-family:Arial,sans-serif;font-size:13px;color:#6B7280">${escapeHtml(note)}</p><hr>${mail.html || `<pre>${escapeHtml(text)}</pre>`}`,
    replyTo: sender.includes("@") ? sender : undefined,
    attachments: files
      .filter((f) => f.filename && f.download_url?.startsWith("https://"))
      .slice(0, 20)
      .map((f) => ({ filename: f.filename as string, path: f.download_url as string })),
  };
}

export async function forwardReceived(id: string): Promise<"forwarded" | "notSetUp" | "failed"> {
  const key = process.env.RESEND_RECEIVING_API_KEY;
  const to = process.env.FORWARD_TO_EMAIL;
  if (!key || !to) return "notSetUp";
  const get = (path: string) => fetch(`https://api.resend.com${path}`, { headers: { Authorization: `Bearer ${key}` } });
  const res = await get(`/emails/receiving/${id}`);
  if (!res.ok) {
    console.error(`[forward] could not read received email ${id}: ${res.status}`);
    return "failed";
  }
  const mail = (await res.json()) as Received;
  const att = await get(`/emails/receiving/${id}/attachments`).catch(() => null);
  const files = att?.ok ? (((await att.json()) as { data?: Attachment[] }).data ?? []) : [];
  await sendEmail(buildForward(mail, files, to));
  return "forwarded";
}
