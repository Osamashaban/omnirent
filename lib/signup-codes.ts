// Sends the 6-digit sign-up (and ownership transfer) code.
//
// The code goes on WhatsApp through Meta's Cloud API, as the approved
// "authentication" template omnirent_code (see lib/whatsapp.ts). There is no
// SMS provider yet, so a request for an SMS code is also sent on WhatsApp
// when WhatsApp is set up, and fails in production when it is not.
//
// Staging and preview links stay in test mode: the code is handed back so the
// page can show it in its yellow test note, exactly like the design's
// prototype, and the WhatsApp message (when set up) only ever goes to
// WHATSAPP_TEST_NUMBER, never to the number typed. Production never shows the
// code: if it can't be sent, the page shows "couldn't send, try again".

import { sendCodeTemplate, whatsappConfigured } from "./whatsapp.ts";

export type CodeChannel = "whatsapp" | "sms";

export function codeTestMode(): boolean {
  return process.env.VERCEL_ENV !== "production";
}

export async function deliverCode(phone: string, channel: CodeChannel, code: string, lang: "ar" | "en" = "en"): Promise<{ testCode?: string }> {
  const masked = `${phone.slice(0, -4)}****`;
  if (codeTestMode()) {
    if (whatsappConfigured()) {
      const r = await sendCodeTemplate({ to: phone, code, lang });
      console.log(`[signup] test mode: code for ${masked} by ${channel}: WhatsApp to test number ${r.status}${r.status === "failed" ? ` (${r.error})` : ""}`);
    } else {
      console.log(`[signup] test mode: code for ${masked} by ${channel} not sent`);
    }
    return { testCode: code };
  }
  if (!whatsappConfigured()) throw new Error("No WhatsApp or SMS provider is set up for sign-up codes");
  const r = await sendCodeTemplate({ to: phone, code, lang });
  if (r.status !== "sent") throw new Error(`WhatsApp code not sent: ${r.status === "failed" ? r.error : r.status}`);
  return {};
}
