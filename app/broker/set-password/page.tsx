import type { Metadata } from "next";
import { getBrokerDict } from "@/lib/broker-lang";
import { findUsableBrokerToken } from "@/lib/broker-tokens";
import { passwordLinkState } from "@/lib/password-link";
import { supportWhatsapp, whatsappLink } from "@/lib/support";
import { getSiteSettings } from "@/lib/site-settings";
import { whatsappDisplay } from "@/lib/trial-plans-rules";
import { BrokerAuthShell } from "@/components/broker/BrokerAuthShell";
import { InviteExpired } from "@/components/broker/InviteExpired";
import { PasswordLinkState } from "@/components/broker/PasswordLinkState";
import { SetPasswordForm } from "./SetPasswordForm";

export const metadata: Metadata = { title: "Omnirent · Set your password" };

type Props = { searchParams: Promise<{ token?: string }> };

// Where the invite email's "Set my password" button lands, and the same
// button in the email an owner gets after signing up on the landing page.
// When the link can't be used, the v96 screens say why: expired (send a new
// one), already used, broken, or too many new links in an hour. An Ops
// invite that ran out keeps its "ask us on WhatsApp" screen.
export default async function BrokerSetPasswordPage({ searchParams }: Props) {
  const [{ lang, b }, { token }] = await Promise.all([getBrokerDict(), searchParams]);
  const secret = typeof token === "string" ? token : "";
  const found = (await findUsableBrokerToken(secret, "INVITE")) ?? (await findUsableBrokerToken(secret, "SETUP"));
  const back = `/broker/set-password?token=${encodeURIComponent(secret)}`;

  if (!found) {
    const link = await passwordLinkState(secret);
    if (link.state !== "inviteExpired" && link.state !== "form") {
      const whatsapp = whatsappDisplay(await getSiteSettings()) || supportWhatsapp() || "";
      return <PasswordLinkState lang={lang} initial={link.state} token={secret} email={link.email} whatsapp={whatsapp} />;
    }
  }

  return (
    <BrokerAuthShell lang={lang} b={b} back={back}>
      {found ? (
        <SetPasswordForm
          lang={lang}
          token={secret}
          firstName={found.brokerUser.name.split(" ")[0]}
          company={found.brokerUser.broker.companyName}
          email={found.brokerUser.email}
          whatsapp={whatsappLink(b.whatsappMessage)}
        />
      ) : (
        <InviteExpired b={b} whatsapp={whatsappLink(b.whatsappMessage)} />
      )}
    </BrokerAuthShell>
  );
}
