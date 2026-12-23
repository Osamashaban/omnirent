// Sends the 6-digit sign-up code by WhatsApp or SMS.
//
// No WhatsApp or SMS provider is connected yet (see PROJECT-STATE.md). Until
// one is, staging and preview links run in test mode: nothing is sent and the
// API hands the code back so the page can show it in its yellow test note,
// exactly like the design's prototype. Production never shows the code: there
// the send fails until a provider is set up, and the page shows its "couldn't
// send, try again" message.

export type CodeChannel = "whatsapp" | "sms";

export function codeTestMode(): boolean {
  return process.env.VERCEL_ENV !== "production";
}

export async function deliverCode(phone: string, channel: CodeChannel, code: string): Promise<{ testCode?: string }> {
  // A provider goes here (e.g. WhatsApp Cloud API template + SMS fallback).
  if (codeTestMode()) {
    console.log(`[signup] test mode: code for ${phone.slice(0, -4)}**** by ${channel} not sent`);
    return { testCode: code };
  }
  throw new Error("No WhatsApp or SMS provider is set up for sign-up codes");
}
