// What a team member sees on the broker pages (Claude Design
// App_Account_Settings, v103): only their chosen properties, and, when their
// role hides them, no amounts (NaN, which the money formatters write as "–")
// and no guest phone numbers or emails. Ossama chose "Dash for now" on
// 2026-12-11 until the other pages get their own designs for this.
//
// Pure functions over the pages' data, so the rules are tested on their own.

import type { BookingsData } from "./booking-data";
import type { CalendarData } from "./calendar-data";
import type { ChannelsData } from "./channel-data";
import type { HomeData } from "./home-data";
import type { TeamAccess } from "./team-rules";

type Scope = Pick<TeamAccess, "propertyIds" | "seesMoney" | "seesContacts">;

const inScope = (ids: string[] | null, id: string | null | undefined) => ids === null || (Boolean(id) && ids.includes(id!));

export function scopeBookings(data: BookingsData, access: Scope): BookingsData {
  const ids = access.propertyIds;
  let bookings = ids === null ? data.bookings : data.bookings.filter((b) => inScope(ids, b.propertyId));
  let requests = ids === null ? data.requests : data.requests.filter((r) => inScope(ids, r.propertyId));
  const guestIds = new Set(bookings.map((b) => b.guestId).filter(Boolean));
  let guests = ids === null ? data.guests : data.guests.filter((g) => guestIds.has(g.id));
  if (!access.seesMoney) {
    bookings = bookings.map((b) => ({
      ...b,
      rate: b.rate === null ? null : NaN,
      nightly: b.nightly.map((n) => ({ ...n, p: NaN })),
      cleaning: NaN,
      tax: NaN,
      total: NaN,
      commission: NaN,
      paid: NaN,
      payments: b.payments.map((p) => ({ ...p, amount: NaN })),
      cancel: b.cancel ? { ...b.cancel, fee: NaN } : null,
      events: b.events.map((e) => ({ ...e, params: hideEventMoney(e) })),
    }));
    requests = requests.map((r) => ({ ...r, total: NaN, payout: NaN }));
  }
  if (!access.seesContacts) guests = guests.map((g) => ({ ...g, phone: "", email: "", emailKind: "" }));
  return {
    ...data,
    bookings,
    requests,
    guests,
    properties: data.properties.filter((p) => inScope(ids, p.id)),
    units: data.units.filter((u) => inScope(ids, u.propertyId)),
  };
}

// Booking history lines that carry an amount: a payment or refund ("a") and
// a rate change ("p").
const MONEY_EVENTS: Record<string, string> = { payment: "a", refund: "a", editRate: "p" };
function hideEventMoney(e: { kind: string; params: Record<string, string | number> }): Record<string, string | number> {
  const key = MONEY_EVENTS[e.kind];
  return key && key in e.params ? { ...e.params, [key]: NaN } : e.params;
}

export function scopeCalendar(data: CalendarData, access: Scope): CalendarData {
  const ids = access.propertyIds;
  let types = ids === null ? data.types : data.types.filter((t) => inScope(ids, t.propertyId));
  const typeIds = new Set(types.map((t) => t.id));
  const keep = <V>(rec: Record<string, V>) => (ids === null ? rec : Object.fromEntries(Object.entries(rec).filter(([k]) => typeIds.has(k.split("|")[0]))));
  let overrides = keep(data.overrides);
  let bookings = ids === null ? data.bookings : data.bookings.filter((b) => inScope(ids, b.propertyId));
  if (!access.seesMoney) {
    types = types.map((t) => ({ ...t, price: NaN, derived: t.derived ? { ...t.derived, value: NaN } : null }));
    overrides = Object.fromEntries(Object.entries(overrides).map(([k, o]) => [k, o.price === undefined || o.price === null ? o : { ...o, price: NaN }]));
    bookings = bookings.map((b) => ({ ...b, total: NaN, rate: b.rate === null ? null : NaN }));
  }
  return {
    ...data,
    properties: data.properties.filter((p) => inScope(ids, p.id)),
    types,
    overrides,
    booked: keep(data.booked),
    notes: keep(data.notes),
    bookings,
    blocks: ids === null ? data.blocks : data.blocks.filter((b) => typeIds.has(b.unitTypeId)),
    closures: keep(data.closures),
  };
}

export function scopeChannels(data: ChannelsData, access: Scope): ChannelsData {
  const ids = access.propertyIds;
  let example = data.example;
  if (!access.seesMoney && example) example = { ...example, price: NaN };
  if (ids === null) return { ...data, example };
  const units = data.units.filter((u) => inScope(ids, u.propertyId));
  const unitIds = new Set(units.map((u) => u.id));
  return {
    ...data,
    example,
    props: data.props.filter((p) => inScope(ids, p.id)),
    conns: data.conns.filter((c) => inScope(ids, c.propertyId)),
    units,
    listings: data.listings.filter((l) => l.propertyId === null || inScope(ids, l.propertyId)),
    links: data.links.filter((l) => unitIds.has(l.unitTypeId)),
    future: Object.fromEntries(Object.entries(data.future).filter(([k]) => unitIds.has(k.split("|")[0]))),
    unlisted: data.unlisted.filter((k) => unitIds.has(k.split("|")[0])),
    ical: data.ical.filter((k) => unitIds.has(k.unitTypeId)),
  };
}

// Home's money tiles (revenue, average price) show a dash.
export function scopeHome(data: HomeData, access: Scope, moneyKeys: string[]): HomeData {
  if (access.seesMoney) return data;
  return { ...data, kpis: data.kpis.map((k) => (moneyKeys.includes(k.k) ? { ...k, v: "–" } : k)) };
}
