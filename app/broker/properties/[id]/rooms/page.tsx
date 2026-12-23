import { NoAccessPage } from "@/components/broker/NoAccess";
import { propertyVisible } from "@/lib/team-rules";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireBroker } from "@/lib/broker-auth";
import { getLang } from "@/lib/lang";
import { PROPERTY_DICTS } from "@/lib/property-i18n";
import { ROOMS_DICTS } from "@/lib/rooms-i18n";
import { loadRooms } from "@/lib/rooms-data";
import { BrokerMenuBar } from "@/components/broker/BrokerShell";
import { RoomsApp } from "./RoomsApp";

export const metadata: Metadata = { title: "Omnirent · Rooms and beds" };

type Props = { params: Promise<{ id: string }> };

// A hostel's Rooms and beds page (Claude Design App_Hostel_Rooms, v95): its
// dorms (sold by the bed) and private rooms (sold as a whole room), each with
// how many identical ones there are and a base price. Opened from Home, set-up
// step 2. Only for hostel owners' own properties.
export default async function RoomsPage({ params }: Props) {
  const current = await requireBroker();
  const [{ id }, lang] = await Promise.all([params, getLang()]);
  if (!propertyVisible(current.access, id)) notFound();
  if (current.access.areas.props !== "edit") return <NoAccessPage current={current} lang={lang} title={PROPERTY_DICTS[lang].properties} section="properties" />;
  const data = await loadRooms(current.broker.id, id, lang);
  if (!data) notFound();
  return (
    <>
      <BrokerMenuBar current={current} lang={lang} p={PROPERTY_DICTS[lang]} title={ROOMS_DICTS[lang].title} />
      <RoomsApp initial={data} />
    </>
  );
}
