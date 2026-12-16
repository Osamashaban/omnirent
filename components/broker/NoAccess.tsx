// "You don't have access to this section" (design App_Account_Settings, v103),
// shown on any broker page the person's role doesn't include.

import type { CurrentBroker } from "@/lib/broker-auth";
import type { Lang } from "@/lib/i18n";
import { TEAM_DICTS, fill } from "@/lib/team-i18n";
import { roleName } from "@/lib/team-rules";
import { prisma } from "@/lib/db";
import { PROPERTY_DICTS } from "@/lib/property-i18n";
import { BrokerMenuBar, type BrokerSection } from "@/components/broker/BrokerShell";
import { NoAccessPanel } from "./NoAccessPanel";

export { NoAccessPanel };

export async function NoAccess({ current, lang, page = false }: { current: CurrentBroker; lang: Lang; page?: boolean }) {
  const t = TEAM_DICTS[lang];
  const owner = await prisma.brokerUser.findFirst({ where: { brokerId: current.broker.id, role: { kind: "owner" } }, select: { name: true } });
  return <NoAccessPanel title={t.noAccessTitle} text={fill(page ? t.pageNoAccess : t.noAccess, { r: roleName(current.access.roleName, t), n: owner?.name ?? "" })} />;
}

// A whole broker page the person's role doesn't include: the phone menu bar
// and the panel.
export async function NoAccessPage({ current, lang, title, section }: { current: CurrentBroker; lang: Lang; title: string; section: BrokerSection }) {
  return (
    <>
      <BrokerMenuBar current={current} lang={lang} p={PROPERTY_DICTS[lang]} title={title} section={section} />
      <main className="flex w-full min-w-0 max-w-[1100px] flex-1 flex-col p-4 min-[900px]:px-9 min-[900px]:pb-9 min-[900px]:pt-6">
        <NoAccess current={current} lang={lang} page />
      </main>
    </>
  );
}
