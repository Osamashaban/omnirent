// Sending alert messages on WhatsApp (design v104, AlertMessages): through
// Meta's WhatsApp Business Platform (Cloud API), from Omnirent's own
// business number, using Meta-approved "utility" templates in the reader's
// language. Plain fetch, no extra library. Server only.
//
// Without WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID nothing is sent and
// the result says "notSetUp": email still goes out, and Ops sees it.
//
// The templates must be created and approved in Meta's WhatsApp Manager
// with exactly these names, one Arabic (ar) and one English (en) each:
//   omnirent_alert           body: "🔴 {{1}}\n{{2}}\n{{3}}", one URL button
//                            "Fix it now" to https://app.getomnirent.com/alerts?open={{1}}
//   omnirent_alert_reminder  body: "⏰ {{1}}\n{{2}}\n{{3}}", same button

import { createHmac, timingSafeEqual } from "node:crypto";

//   omnirent_payment_receipt body: "{{1}}\n{{2}}\n{{3}}", one URL button
//                            "View receipt" to https://app.getomnirent.com/receipt/{{1}}
//                            (design v106: sent only when Ops turns it on)
//   omnirent_code            category "Authentication" (Meta's fixed text:
//                            "{{1}} is your verification code."), with the
//                            security note and a "Copy code" button. Used for
//                            sign-up and ownership transfer codes.

export const TEMPLATES = { alert: "omnirent_alert", reminder: "omnirent_alert_reminder", receipt: "omnirent_payment_receipt", code: "omnirent_code" } as const;

export type WaResult = { status: "sent"; id: string } | { status: "failed"; error: string } | { status: "notSetUp" };

export function whatsappConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

// Design v106 (Samer's audit): staging must never message real people. Only
// production (Vercel's production deployment) sends to the real number;
// everywhere else every message goes to WHATSAPP_TEST_NUMBER, or nowhere
// when that isn't set.
export function deliverTo(to: string, env: Record<string, string | undefined> = process.env): string | null {
  if (env.VERCEL_ENV === "production") return to.replace(/\D/g, "");
  const test = (env.WHATSAPP_TEST_NUMBER ?? "").replace(/\D/g, "");
  return test.length >= 8 ? test : null;
}

// The number messages come from, as shown to owners.
export const ALERTS_SENDER_DISPLAY = "+966 50 152 1242";

// Meta allows at most 1024 characters per value and no new lines or tabs.
function clean(s: string): string {
  return s.replace(/[\n\t]+/g, " ").replace(/ {5,}/g, "    ").slice(0, 1000);
}

export async function sendTemplate(o: {
  to: string;
  template: Exclude<(typeof TEMPLATES)[keyof typeof TEMPLATES], "omnirent_code">;
  lang: "ar" | "en";
  lines: [string, string, string];
  alertId: string;
}): Promise<WaResult> {
  if (!whatsappConfigured()) return { status: "notSetUp" };
  if (o.to.replace(/\D/g, "").length < 8) return { status: "failed", error: "no mobile" };
  const to = deliverTo(o.to);
  if (!to) return { status: "notSetUp" };
  return post({
    messaging_product: "whatsapp",
    to,
    type: "template",
    template: {
      name: o.template,
      language: { code: o.lang },
      components: [
        { type: "body", parameters: o.lines.map((text) => ({ type: "text", text: clean(text) || "-" })) },
        { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: o.alertId }] },
      ],
    },
  });
}

// A sign-up / transfer code, as Meta's authentication template: the code
// fills the body and the "Copy code" button. Same staging rule as alerts.
export async function sendCodeTemplate(o: { to: string; code: string; lang?: "ar" | "en" }): Promise<WaResult> {
  if (!whatsappConfigured()) return { status: "notSetUp" };
  if (o.to.replace(/\D/g, "").length < 8) return { status: "failed", error: "no mobile" };
  const to = deliverTo(o.to);
  if (!to) return { status: "notSetUp" };
  return post({
    messaging_product: "whatsapp",
    to,
    type: "template",
    template: {
      name: TEMPLATES.code,
      language: { code: o.lang ?? "en" },
      components: [
        { type: "body", parameters: [{ type: "text", text: o.code }] },
        { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: o.code }] },
      ],
    },
  });
}

async function post(payload: unknown): Promise<WaResult> {
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = (await res.json().catch(() => null)) as { messages?: { id?: string }[]; error?: { message?: string } } | null;
    const id = body?.messages?.[0]?.id;
    if (!res.ok || !id) return { status: "failed", error: (body?.error?.message ?? `HTTP ${res.status}`).slice(0, 200) };
    return { status: "sent", id };
  } catch (e) {
    return { status: "failed", error: e instanceof Error ? e.message.slice(0, 200) : "failed" };
  }
}

// Status updates Meta sends to our webhook: sent, delivered, read, failed.
export function statusUpdates(body: unknown): { id: string; status: string }[] {
  const out: { id: string; status: string }[] = [];
  const entries = (body as { entry?: unknown[] } | null)?.entry;
  if (!Array.isArray(entries)) return out;
  for (const e of entries) {
    const changes = (e as { changes?: unknown[] })?.changes;
    if (!Array.isArray(changes)) continue;
    for (const c of changes) {
      const statuses = (c as { value?: { statuses?: unknown[] } })?.value?.statuses;
      if (!Array.isArray(statuses)) continue;
      for (const s of statuses) {
        const x = s as { id?: unknown; status?: unknown };
        if (typeof x.id === "string" && typeof x.status === "string") out.push({ id: x.id.slice(0, 200), status: x.status });
      }
    }
  }
  return out;
}

// Meta signs every webhook call with the app secret (X-Hub-Signature-256).
export function signatureOk(raw: string, header: string | null, secret: string | undefined): boolean {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const want = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex"));
  const got = Buffer.from(header.slice(7));
  return want.length === got.length && timingSafeEqual(want, got);
}
