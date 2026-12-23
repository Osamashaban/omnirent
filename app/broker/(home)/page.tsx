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
import { homeReviews } from "@/lib/review-data";
import { REVIEW_DICTS } from "@/lib/review-i18n";
import { HomeApp, type HomeReviewsCard } from "./HomeApp";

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
  // Design v105: the Reviews card, for plans with Reviews and roles that see Guests.
  const hr = data.live ? await homeReviews(current).catch(() => null) : null;
  const r = REVIEW_DICTS[lang];
  const revs: HomeReviewsCard | null = hr && {
    title: r.title,
    all: r.homeAll,
    cards: hr.cards,
    line:
      hr.need && hr.guests
        ? r.homeNeed.replace("{r}", String(hr.need)).replace("{g}", String(hr.guests))
        : hr.need
          ? r.homeNeedR.replace("{r}", String(hr.need))
          : hr.guests
            ? r.homeNeedG.replace("{g}", String(hr.guests))
            : "",
  };
  return (
    <>
      <BrokerMenuBar current={current} lang={lang} p={PROPERTY_DICTS[lang]} title={HOME_DICTS[lang].title} section="home" />
      <HomeApp data={data} att={att} revs={revs} />
      {params.new === "1" ? <BrokerToast closeLabel={HOME_DICTS[lang].close}>{BROKER_DICTS[lang].accountReady}</BrokerToast> : null}
    </>
  );
}
