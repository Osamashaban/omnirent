import type { Metadata } from "next";
import { requireBroker } from "@/lib/broker-auth";
import { getLang } from "@/lib/lang";
import { PROPERTY_DICTS } from "@/lib/property-i18n";
import { CALENDAR_DICTS } from "@/lib/calendar-i18n";
import { loadCalendar } from "@/lib/calendar-data";
import { scopeCalendar } from "@/lib/team-scope";
import { NoAccessPage } from "@/components/broker/NoAccess";
import { BrokerMenuBar } from "@/components/broker/BrokerShell";
import { CalendarApp } from "./CalendarApp";
import { loadSyncBoard } from "@/lib/sync-status-data";
import { combineSync } from "@/lib/sync-status";

export const metadata: Metadata = { title: "Omnirent · Calendar" };

// The broker Calendar (design App_Calendar, version 64, bookings as in v1.1):
// prices, units open and stay rules for every night of every unit type,
// edited one range at a time or in bulk, and sent to the channels; bookings
// as bars on their apartments.
export default async function BrokerCalendarPage({ searchParams }: { searchParams: Promise<{ booking?: string | string[] }> }) {
  const current = await requireBroker();
  const lang = await getLang();
  const t = CALENDAR_DICTS[lang];
  if (current.access.areas.cal === "none") return <NoAccessPage current={current} lang={lang} title={t.calendar} section="calendar" />;
  const data = scopeCalendar(await loadCalendar(current.broker.id, lang), current.access);
  // "In Calendar" on a booking opens the Calendar on that booking.
  const booking = (await searchParams).booking;
  const focus = typeof booking === "string" ? booking : null;
  // Which channels a calendar save reaches now (design v106).
  const board = await loadSyncBoard(current.broker.id);
  const props = Object.values(board.properties);
  const sent = [...new Set(props.flatMap((x) => x.live))];
  const failed = [...new Set(props.filter((x) => x.state === "error" && x.platform).map((x) => x.platform!))].filter((n) => !sent.includes(n));
  return (
    <>
      <BrokerMenuBar current={current} lang={lang} p={PROPERTY_DICTS[lang]} title={t.calendar} section="calendar" />
      <CalendarApp key={focus ?? ""} lang={lang} data={data} focus={focus} readOnly={current.access.areas.cal !== "edit"} channels={{ live: board.live, sent, failed, overall: combineSync(props) }} />
    </>
  );
}
