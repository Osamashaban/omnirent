import type { Metadata } from "next";
import { requireBroker } from "@/lib/broker-auth";
import { getLang } from "@/lib/lang";
import { PROPERTY_DICTS } from "@/lib/property-i18n";
import { REVIEW_DICTS } from "@/lib/review-i18n";
import { loadReviews } from "@/lib/review-data";
import { NoAccessPage } from "@/components/broker/NoAccess";
import { BrokerMenuBar } from "@/components/broker/BrokerShell";
import { ReviewsApp } from "./ReviewsApp";

export const metadata: Metadata = { title: "Omnirent · Reviews" };

// The broker Reviews page (Claude Design App_Reviews, v105). Opened by the
// same role area as Guests: view to read, edit to reply and review guests.
export default async function BrokerReviewsPage() {
  const current = await requireBroker();
  const lang = await getLang();
  const t = REVIEW_DICTS[lang];
  if (current.access.areas.guests === "none") return <NoAccessPage current={current} lang={lang} title={t.title} section="reviews" />;
  const data = await loadReviews(current, lang);
  return (
    <>
      <BrokerMenuBar current={current} lang={lang} p={PROPERTY_DICTS[lang]} title={t.title} section="reviews" />
      <ReviewsApp lang={lang} data={data} />
    </>
  );
}
