// "You don't have access to this section" (design App_Account_Settings, v103),
// shown on any broker page the person's role doesn't include.

import type { CurrentBroker } from "@/lib/broker-auth";
import type { Lang } from "@/lib/i18n";
import { TEAM_DICTS, fill } from "@/lib/team-i18n";
import { roleName } from "@/lib/team-rules";
import { prisma } from "@/lib/db";
import { PROPERTY_DICTS } from "@/lib/property-i18n";
import { BrokerMenuBar, type BrokerSection } from "@/components/broker/BrokerShell";

export async function NoAccess({ current, lang, page = false }: { current: CurrentBroker; lang: Lang; page?: boolean }) {
  const t = TEAM_DICTS[lang];
  const owner = await prisma.brokerUser.findFirst({ where: { brokerId: current.broker.id, role: { kind: "owner" } }, select: { name: true } });
  return <NoAccessPanel title={t.noAccessTitle} text={fill(page ? t.pageNoAccess : t.noAccess, { r: roleName(current.access.roleName, t), n: owner?.name ?? "" })} />;
}

export function NoAccessPanel({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-white px-6 py-11 text-center">
      <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#F3F4F6] text-[#374151]">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      </span>
      <h2 className="m-0 text-[19px] font-bold">{title}</h2>
      <p className="m-0 max-w-[460px] text-[15px] leading-[1.6] text-[#4B5563]">{text}</p>
    </div>
  );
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
