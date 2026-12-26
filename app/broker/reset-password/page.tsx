import type { Metadata } from "next";
import { getBrokerDict } from "@/lib/broker-lang";
import { findUsableBrokerToken } from "@/lib/broker-tokens";
import { resetPageState } from "@/lib/reset-link";
import { BrokerAuthShell } from "@/components/broker/BrokerAuthShell";
import { ResetLinkState } from "@/components/broker/ResetLinkState";
import { ResetForm } from "./ResetForm";

export const metadata: Metadata = { title: "Omnirent · Set a new password" };

type Props = { searchParams: Promise<{ token?: string }> };

// Where the reset email's button lands. A link that can't be used says why
// (Claude Design OwnerResetLink): expired or replaced by a newer one (send a
// new link), already used to change the password, or broken (type your
// email and we send a new one).
export default async function BrokerResetPage({ searchParams }: Props) {
  const [{ lang, b }, { token }] = await Promise.all([getBrokerDict(), searchParams]);
  const secret = typeof token === "string" ? token : "";
  const back = `/broker/reset-password?token=${encodeURIComponent(secret)}`;
  const found = await findUsableBrokerToken(secret, "RESET");
  if (found) {
    return (
      <BrokerAuthShell lang={lang} b={b} back={back}>
        <ResetForm lang={lang} token={secret} email={found.brokerUser.email} />
      </BrokerAuthShell>
    );
  }
  const link = await resetPageState(secret);
  const shown = link.state === "form" ? "expired" : link.state;
  return (
    <BrokerAuthShell lang={lang} b={b} back={back}>
      <ResetLinkState lang={lang} initial={shown} token={secret} email={link.email} closeLabel={b.close} />
    </BrokerAuthShell>
  );
}
