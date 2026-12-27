import type { Metadata } from "next";
import { requireBroker } from "@/lib/broker-auth";
import { getLang } from "@/lib/lang";
import { PROPERTY_DICTS } from "@/lib/property-i18n";
import { TEAM_DICTS } from "@/lib/team-i18n";
import { loadSettings } from "@/lib/team-data";
import { BrokerMenuBar } from "@/components/broker/BrokerShell";
import { prisma } from "@/lib/db";
import { readPrefs } from "@/lib/alert-rules";
import { ALERTS_SENDER_DISPLAY } from "@/lib/whatsapp";
import { emailChangeView } from "@/lib/email-change";
import { waAllowedOrReset } from "@/lib/alert-data";
import { SettingsApp } from "./SettingsApp";

export const metadata: Metadata = { title: "Omnirent · Settings" };

// The broker Account settings page (Claude Design App_Account_Settings,
// v102 + v103): Team, Roles and access, Plan and billing, My profile.
export default async function BrokerSettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const current = await requireBroker();
  const lang = await getLang();
  const t = TEAM_DICTS[lang];
  const data = await loadSettings(current, lang);
  const tab = (await searchParams).tab;
  // Design v104: My profile › Alerts.
  // Design v109: WhatsApp switches only on plans that include WhatsApp. Runs
  // first because, without WhatsApp, it turns the saved switches off.
  const waPlan = await waAllowedOrReset(current.broker);
  const [me, emailChange] = await Promise.all([
    prisma.brokerUser.findUnique({ where: { id: current.user.id }, select: { alertPrefs: true } }),
    // Design v108: My profile › Sign-in email.
    emailChangeView(current.user.id),
  ]);
  return (
    <>
      <BrokerMenuBar current={current} lang={lang} p={PROPERTY_DICTS[lang]} title={t.settings} section="settings" />
      <SettingsApp lang={lang} initial={data} startTab={tab === "roles" || tab === "billing" || tab === "profile" ? tab : "team"} alertPrefs={readPrefs(me?.alertPrefs)} waFrom={ALERTS_SENDER_DISPLAY} waPlan={waPlan} emailChange={emailChange} />
    </>
  );
}
