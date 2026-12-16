import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireBroker } from "@/lib/broker-auth";
import { getLang } from "@/lib/lang";
import { PROPERTY_DICTS } from "@/lib/property-i18n";
import { BROKER_DICTS } from "@/lib/broker-i18n";
import { HOME_DICTS } from "@/lib/home-i18n";
import { loadHome } from "@/lib/home-data";
import { firstAllowedPath } from "@/lib/team-rules";
import { scopeHome } from "@/lib/team-scope";
import { BrokerMenuBar } from "@/components/broker/BrokerShell";
import { BrokerToast } from "@/components/broker/BrokerToast";
import { homeAttention } from "@/lib/alert-data";
import { HomeApp } from "./HomeApp";

export const metadata: Metadata = { title: "Omnirent · Home" };

type Props = { searchParams: Promise<{ new?: string }> };

// The broker Home page (app.getomnirent.com), design App_Home v94: the
// set-up checklist until the company goes live, then the daily dashboard.
// Signed-out visitors go to sign in.
export default async function BrokerHome({ searchParams }: Props) {
  const current = await requireBroker();
  const [lang, params] = await Promise.all([getLang(), searchParams]);
  // A role without Home opens on the first page it has.
  if (current.access.areas.home === "none") redirect(firstAllowedPath(current.access.areas));
  const h = HOME_DICTS[lang];
  const data = scopeHome(await loadHome(current.broker.id, current.user.name, lang, undefined, current.access.propertyIds), current.access, [h.kRevenue, h.kAvg, h.kAvgBed]);
  // Design v104: the "Needs attention" card on the live dashboard.
  const att = data.live ? await homeAttention(current, lang).catch(() => null) : null;
  return (
    <>
      <BrokerMenuBar current={current} lang={lang} p={PROPERTY_DICTS[lang]} title={HOME_DICTS[lang].title} section="home" />
      <HomeApp data={data} att={att} />
      {params.new === "1" ? <BrokerToast closeLabel={HOME_DICTS[lang].close}>{BROKER_DICTS[lang].accountReady}</BrokerToast> : null}
    </>
  );
}
