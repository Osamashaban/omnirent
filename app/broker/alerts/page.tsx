import type { Metadata } from "next";
import { requireBroker } from "@/lib/broker-auth";
import { getLang } from "@/lib/lang";
import { PROPERTY_DICTS } from "@/lib/property-i18n";
import { ALERT_DICTS } from "@/lib/alert-i18n";
import { loadAlerts } from "@/lib/alert-data";
import { BrokerMenuBar } from "@/components/broker/BrokerShell";
import { AlertsApp } from "./AlertsApp";

export const metadata: Metadata = { title: "Omnirent · Alerts" };

// The broker Alerts page (Claude Design App_Alerts, v104). Everyone on the
// team can open it; each person sees the alerts for the areas and
// properties their role opens. ?open=<id> (from WhatsApp, email or Home)
// opens that alert's fix.
export default async function BrokerAlertsPage({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  const current = await requireBroker();
  const lang = await getLang();
  const data = await loadAlerts(current, lang);
  const open = (await searchParams).open;
  return (
    <>
      <BrokerMenuBar current={current} lang={lang} p={PROPERTY_DICTS[lang]} title={ALERT_DICTS[lang].title} section="alerts" />
      <AlertsApp lang={lang} initial={data} live={Boolean(current.broker.liveAt)} openId={typeof open === "string" && open.length <= 40 ? open : null} />
    </>
  );
}
