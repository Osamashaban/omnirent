// ---------------------------------------------------------------------------
// Sending email (password reset, invites, "your password was changed").
//
// Sent through Resend's web API with a plain fetch, so no extra library is
// needed. Without RESEND_API_KEY nothing is sent: outside production the
// message (including its link) is written to the server log instead, so the
// flows can still be tried on staging; in production the failure is logged
// without the link.
//
// Like WhatsApp (design v106), staging must never email real people: outside
// production an email is only sent when its address is on
// EMAIL_TEST_ALLOWLIST (comma separated addresses, or "@domain" for a whole
// domain). Anything else is written to the server log instead, as above.
// ---------------------------------------------------------------------------

export type Email = {
  to: string;
  subject: string;
  html: string;
  text: string;
  from?: string;
  replyTo?: string;
  // Files Resend fetches itself from a link (used when forwarding mail).
  attachments?: { filename: string; path: string }[];
};

const DEFAULT_FROM = "Omnirent <no-reply@getomnirent.com>";

export function emailAllowed(to: string, env: Record<string, string | undefined> = process.env): boolean {
  if (env.VERCEL_ENV === "production") return true;
  const address = to.trim().toLowerCase();
  const at = address.lastIndexOf("@");
  if (at < 1) return false;
  const list = (env.EMAIL_TEST_ALLOWLIST ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  return list.some((entry) => (entry.startsWith("@") ? address.slice(at) === entry : address === entry));
}

export async function sendEmail(email: Email): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (apiKey && !emailAllowed(email.to)) {
    console.log(`[email] (not sent, staging and ${email.to} is not on EMAIL_TEST_ALLOWLIST) subject="${email.subject}"\n${email.text}`);
    return;
  }
  if (!apiKey) {
    if (process.env.VERCEL_ENV === "production") {
      console.error(`[email] RESEND_API_KEY is not set; could not send "${email.subject}" to ${email.to}`);
    } else {
      console.log(`[email] (not sent, no RESEND_API_KEY) to=${email.to} subject="${email.subject}"\n${email.text}`);
    }
    return;
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: email.from || process.env.EMAIL_FROM || DEFAULT_FROM,
      to: [email.to],
      subject: email.subject,
      html: email.html,
      text: email.text,
      ...(email.replyTo ? { reply_to: email.replyTo } : {}),
      ...(email.attachments?.length ? { attachments: email.attachments } : {}),
    }),
  });
  if (!response.ok) {
    console.error(`[email] Resend refused "${email.subject}" to ${email.to}: ${response.status} ${await response.text()}`);
  }
}
