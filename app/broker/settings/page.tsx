import type { Metadata } from "next";
import { requireBroker } from "@/lib/broker-auth";
import { getLang } from "@/lib/lang";
import { PROPERTY_DICTS } from "@/lib/property-i18n";
import { TEAM_DICTS } from "@/lib/team-i18n";
import { loadSettings } from "@/lib/team-data";
import { BrokerMenuBar } from "@/components/broker/BrokerShell";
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
  return (
    <>
      <BrokerMenuBar current={current} lang={lang} p={PROPERTY_DICTS[lang]} title={t.settings} section="settings" />
      <SettingsApp lang={lang} initial={data} startTab={tab === "roles" || tab === "billing" || tab === "profile" ? tab : "team"} />
    </>
  );
}
