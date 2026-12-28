import type { Metadata } from "next";
import { headers } from "next/headers";
import { getBrokerDict } from "@/lib/broker-lang";
import { confirmLinkState } from "@/lib/email-change";
import { BrokerAuthShell } from "@/components/broker/BrokerAuthShell";
import { EmailConfirmState } from "@/components/broker/EmailConfirmState";

export const metadata: Metadata = { title: "Omnirent · Sign-in email" };

type Props = { searchParams: Promise<{ token?: string; stop?: string }> };

// Where the email-change links land (Claude Design EmailConfirm, v108):
// "Confirm my new email" (?token=) from the new address, and "This wasn't
// me, cancel it" (?stop=) from the old one.
export default async function ConfirmEmailPage({ searchParams }: Props) {
  const [{ lang, b }, q, h] = await Promise.all([getBrokerDict(), searchParams, headers()]);
  const stop = typeof q.stop === "string" ? q.stop : "";
  const token = typeof q.token === "string" ? q.token : "";
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").toLowerCase();
  const root = host.startsWith("app.") ? "" : "/broker";
  const back = stop ? `/broker/confirm-email?stop=${encodeURIComponent(stop)}` : `/broker/confirm-email?token=${encodeURIComponent(token)}`;
  // A stop link is checked and used after the page loads. A confirmation
  // link that can't be used says why straight away.
  const state = stop ? "run" : await confirmLinkState(token);
  return (
    <BrokerAuthShell lang={lang} b={b} back={back}>
      <EmailConfirmState lang={lang} initial={state === "ok" ? "run" : state} token={stop || token} stop={!!stop} root={root} />
    </BrokerAuthShell>
  );
}
