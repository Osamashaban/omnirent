import type { Metadata } from "next";
import { requireBroker } from "@/lib/broker-auth";
import { getLang } from "@/lib/lang";
import { PROPERTY_DICTS } from "@/lib/property-i18n";
import { CHANNEL_DICTS } from "@/lib/channel-i18n";
import { V110_DICTS } from "@/lib/v110-i18n";
import { loadImport } from "@/lib/import-data";
import { NoAccessPage } from "@/components/broker/NoAccess";
import { BrokerMenuBar } from "@/components/broker/BrokerShell";
import { ImportApp } from "./ImportApp";

export const metadata: Metadata = { title: "Omnirent · Bookings you already have" };

// "Bookings you already have" (Claude Design v110, board ImportBookings):
// before going live, the broker brings in the upcoming bookings already on
// their platforms, fixes or skips each one, and saves. Opened from Home's
// "Check before going live".
export default async function ExistingBookingsPage() {
  const current = await requireBroker();
  const lang = await getLang();
  if (current.access.areas.chan !== "edit") return <NoAccessPage current={current} lang={lang} title={CHANNEL_DICTS[lang].channels} section="channels" />;
  const data = await loadImport(current.broker.id, lang);
  return (
    <>
      <BrokerMenuBar current={current} lang={lang} p={PROPERTY_DICTS[lang]} title={V110_DICTS[lang].imp.title} section="channels" />
      <ImportApp lang={lang} initial={data} />
    </>
  );
}
