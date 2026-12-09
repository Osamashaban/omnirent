import type { Metadata } from "next";
import { requireBroker } from "@/lib/broker-auth";
import { getLang } from "@/lib/lang";
import { PROPERTY_DICTS } from "@/lib/property-i18n";
import { BROKER_DICTS } from "@/lib/broker-i18n";
import { HOME_DICTS } from "@/lib/home-i18n";
import { loadHome } from "@/lib/home-data";
import { BrokerMenuBar } from "@/components/broker/BrokerShell";
import { BrokerToast } from "@/components/broker/BrokerToast";
import { HomeApp } from "./HomeApp";

export const metadata: Metadata = { title: "Omnirent · Home" };

type Props = { searchParams: Promise<{ new?: string }> };

// The broker Home page (app.getomnirent.com), design App_Home v94: the
// set-up checklist until the company goes live, then the daily dashboard.
// Signed-out visitors go to sign in.
export default async function BrokerHome({ searchParams }: Props) {
  const current = await requireBroker();
  const [lang, params] = await Promise.all([getLang(), searchParams]);
  const data = await loadHome(current.broker.id, current.user.name, lang);
  return (
    <>
      <BrokerMenuBar current={current} lang={lang} p={PROPERTY_DICTS[lang]} title={HOME_DICTS[lang].title} section="home" />
      <HomeApp data={data} />
      {params.new === "1" ? <BrokerToast closeLabel={HOME_DICTS[lang].close}>{BROKER_DICTS[lang].accountReady}</BrokerToast> : null}
    </>
  );
}
