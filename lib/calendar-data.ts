// Reading and writing the broker Calendar. Server only. Every function takes
// the signed-in broker company's id and only ever touches that company's own
// properties.

import { aptNamesOf } from "./unit-names";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { OPS_TIME_ZONE } from "./dates";
import { channexConfigured } from "./channex";
import { buildAriDelta } from "./ari-queue-rules";
import { bookedNights } from "./channel-rules";
import { initials, platformById } from "./channel-catalog";
import { DIRECT, canEdit, canMove, stageOf } from "./booking-rules";
import { BOOKING_DICTS } from "./booking-i18n";
import type { Lang } from "./i18n";
import {
  BLOCK_REASONS,
  addDays,
  buildAri,
  dateRange,
  isEmptyOverride,
  linkedClosed,
  nightOf,
  overrideKey,
  todayIn,
  type AriValues,
  type BlockReason,
  type CalType,
  type ChannexIds,
  type Override,
} from "./calendar-rules";

export type CalProperty = {
  id: string;
  name: string;
  cityId: string | null;
  cityName: string;
  currency: string;
  timezone: string;
};

// A unit type as the screens show it: the rules' CalType plus how the
// non-refundable rate follows the standard one.
export type CalTypeView = CalType & {
  // Design v110: names of the identical units (empty = "Apartment n").
  aptNames: string[];
  derived: { adjustment: string; value: number } | null;
};

// A booking as the Calendar draws it: a bar on its apartment's row.
export type CalBooking = {
  id: string;
  unitTypeId: string;
  apt: number;
  arrival: string;
  departure: string;
  guest: string;
  code: string;
  platform: string;
  platformName: string;
  color: string;
  ini: string;
  guests: number;
  total: number;
  currency: string;
  rooms: number;
  // Only stays that haven't started can change apartment (Bookings rule).
  movable: boolean;
  // Design v88: direct bookings change dates here (drag or "Change dates");
  // a split stay moves to apartment splitApt from splitAt.
  editable: boolean;
  propertyId: string;
  rate: number | null;
  splitAt: string | null;
  splitApt: number | null;
};

export type CalendarData = {
  today: string;
  properties: CalProperty[];
  types: CalTypeView[];
  overrides: Record<string, Override>;
  // Units already taken by bookings (platform and direct, not cancelled),
  // keyed like overrides ("unitTypeId|date"), from today on.
  booked: Record<string, number>;
  bookings: CalBooking[];
  // Team notes on days (design v88), keyed like overrides. Never sent to
  // the platforms.
  notes: Record<string, string>;
  // The platform filter: the broker's connected platforms, plus any other
  // platform (or Direct) that has a booking here.
  platforms: { id: string; name: string }[];
  // Saves that didn't reach the channels yet.
  failed: number;
  // Saves waiting in the queue (held for a few seconds, then sent together).
  queued: number;
  // Design v111: dates a calendar link marks as taken (grey "Blocked by …"
  // bars, no guest and no amount; departure = the day after the last night).
  blocks: { id: string; unitTypeId: string; arrival: string; departure: string; platform: string }[];
  // Design v111: nights closed on some platforms only, keyed like overrides,
  // with the platforms' names.
  closures: Record<string, { id: string; name: string }[]>;
};

// "Today" for the calendar is Cairo's date, where brokers work today (an
// assumption to revisit when properties in other time zones arrive).
export function calendarToday(now = new Date()) {
  return todayIn(OPS_TIME_ZONE, now);
}

const typeInclude = {
  rates: { orderBy: { createdAt: "asc" } },
  property: { select: { id: true, rentMode: true } },
} satisfies Prisma.UnitTypeInclude;

type TypeRow = Prisma.UnitTypeGetPayload<{ include: typeof typeInclude }>;

// Unit types without a standard rate yet (a draft that stopped before the
// Pricing step) have no price to show, so the calendar leaves them out.
function toCalType(u: TypeRow): CalTypeView | null {
  const standard = u.rates.find((r) => !r.parentId);
  if (!standard) return null;
  const derived = u.rates.find((r) => r.parentId === standard.id && r.adjustment && r.adjustValue !== null);
  return {
    id: u.id,
    propertyId: u.propertyId,
    name: u.name,
    count: Math.max(1, u.count),
    aptNames: aptNamesOf(u.unitNames, u),
    price: Number(standard.price),
    minStay: Math.max(1, standard.minStay),
    maxStay: Math.max(0, standard.maxStay),
    closedToArrival: standard.closedToArrival,
    link: u.property.rentMode === "BOTH" ? (u.kind === "WHOLE" ? "whole" : "room") : null,
    derived: derived ? { adjustment: derived.adjustment!, value: Number(derived.adjustValue) } : null,
  };
}

export function rowToOverride(r: {
  price: Prisma.Decimal | null;
  unitsOpen: number | null;
  minStay: number | null;
  maxStay: number | null;
  closedToArrival: boolean | null;
  closedToDeparture: boolean | null;
  stopSell: boolean | null;
  blockReason: string | null;
}): Override {
  const o: Override = {};
  if (r.price !== null) o.price = Number(r.price);
  if (r.unitsOpen !== null) o.unitsOpen = r.unitsOpen;
  if (r.minStay !== null) o.minStay = r.minStay;
  if (r.maxStay !== null) o.maxStay = r.maxStay;
  if (r.closedToArrival !== null) o.cta = r.closedToArrival;
  if (r.closedToDeparture !== null) o.ctd = r.closedToDeparture;
  if (r.stopSell !== null) o.stop = r.stopSell;
  if (r.blockReason !== null && BLOCK_REASONS.includes(r.blockReason as BlockReason)) o.block = r.blockReason as BlockReason;
  return o;
}

export function overrideToRow(o: Override) {
  return {
    price: o.price ?? null,
    unitsOpen: o.unitsOpen ?? null,
    minStay: o.minStay ?? null,
    maxStay: o.maxStay ?? null,
    closedToArrival: o.cta ?? null,
    closedToDeparture: o.ctd ?? null,
    stopSell: o.stop ?? null,
    blockReason: o.block ?? null,
  };
}

// Everything the Calendar screens need: the broker's properties (archived
// ones left out), their unit types, and every changed night from today on.
// Changed nights are few, so they're all sent at once and the screens work
// out any range without asking again.
export async function loadCalendar(brokerId: string, lang: Lang): Promise<CalendarData> {
  const today = calendarToday();
  const [props, failed, queued] = await Promise.all([
    prisma.property.findMany({
      where: { brokerId, archivedAt: null },
      orderBy: { createdAt: "asc" },
      include: {
        city: { select: { nameAr: true, nameEn: true } },
        unitTypes: { orderBy: { sortOrder: "asc" }, include: typeInclude },
      },
    }),
    prisma.calendarChange.count({ where: { brokerId, status: "FAILED" } }),
    prisma.calendarChange.count({ where: { brokerId, status: "SENDING" } }),
  ]);
  const types = props.flatMap((p) => p.unitTypes.map(toCalType).filter((t): t is CalTypeView => t !== null));
  const withTypes = new Set(types.map((t) => t.propertyId));
  const days = types.length
    ? await prisma.calendarDay.findMany({ where: { unitTypeId: { in: types.map((t) => t.id) }, date: { gte: new Date(today) } } })
    : [];
  const overrides: Record<string, Override> = {};
  for (const d of days) overrides[overrideKey(d.unitTypeId, d.date.toISOString().slice(0, 10))] = rowToOverride(d);
  // Bookings that aren't cancelled and end this month or later (the month
  // view starts on the 1st; the grid starts today).
  const monthStart = `${today.slice(0, 7)}-01`;
  const rows = types.length
    ? await prisma.channelBooking.findMany({
        where: { brokerId, unitTypeId: { in: types.map((t) => t.id) }, status: { not: "cancelled" }, departure: { gt: new Date(monthStart) } },
        orderBy: { arrival: "asc" },
        include: { guestProfile: { select: { name: true, deletedAt: true } } },
      })
    : [];
  const countOf = new Map(types.map((t) => [t.id, t.count]));
  const propOf = new Map(types.map((t) => [t.id, t.propertyId]));
  const noteRows = types.length
    ? await prisma.calendarNote.findMany({ where: { unitTypeId: { in: types.map((t) => t.id) }, date: { gte: new Date(monthStart) } }, select: { unitTypeId: true, date: true, text: true } })
    : [];
  const notes: Record<string, string> = {};
  for (const r of noteRows) notes[overrideKey(r.unitTypeId, r.date.toISOString().slice(0, 10))] = r.text;
  const bt = BOOKING_DICTS[lang];
  const directName = bt.direct;
  const bookings: CalBooking[] = rows.map((r) => {
    const arrival = r.arrival.toISOString().slice(0, 10);
    const departure = r.departure.toISOString().slice(0, 10);
    const p = r.platform === DIRECT ? null : platformById(r.platform);
    const platformName = r.platform === DIRECT ? directName : (p?.name ?? "-");
    const count = countOf.get(r.unitTypeId!) ?? 1;
    return {
      id: r.id,
      unitTypeId: r.unitTypeId!,
      apt: Math.min(Math.max(1, r.apt), count),
      arrival,
      departure,
      guest: r.guestProfile?.deletedAt ? bt.deletedGuest : r.guestProfile?.name || r.guest || "-",
      code: r.code,
      platform: r.platform,
      platformName,
      color: r.platform === DIRECT ? "#54821C" : (p?.color ?? "#6B7280"),
      ini: r.platform === DIRECT ? directName.charAt(0) : p ? initials(p.name) : "?",
      guests: r.adults + r.children,
      total: Number(r.total),
      currency: r.currency,
      rooms: r.rooms,
      movable: canMove({ cancelled: false, stage: stageOf({ arrival, departure, cancelled: false }, today) }, count) && !r.splitAt,
      editable: canEdit({ platform: r.platform, cancelled: false, stage: stageOf({ arrival, departure, cancelled: false }, today) }),
      propertyId: propOf.get(r.unitTypeId!) ?? "",
      rate: r.rate === null ? null : Number(r.rate),
      splitAt: r.splitAt ? r.splitAt.toISOString().slice(0, 10) : null,
      splitApt: r.splitApt ? Math.min(Math.max(1, r.splitApt), count) : null,
    };
  });
  const [accounts, connections] = await Promise.all([
    prisma.channelAccount.findMany({ where: { brokerId, state: { in: ["CONNECTED", "ATTENTION"] } }, select: { platform: true } }),
    prisma.channelConnection.findMany({ where: { brokerId, state: { in: ["CONNECTED", "ATTENTION"] } }, select: { platform: true } }),
  ]);
  const platformNames = new Map<string, string>();
  for (const { platform } of [...accounts, ...connections]) {
    const p = platformById(platform);
    if (p) platformNames.set(p.id, p.name);
  }
  for (const b of bookings) if (!platformNames.has(b.platform) && b.platformName !== "-") platformNames.set(b.platform, b.platformName);
  const platforms = [...platformNames].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  const typeIds = types.map((t) => t.id);
  const [blockRows, closureRows] = typeIds.length
    ? await Promise.all([
        prisma.icalBlock.findMany({ where: { unitTypeId: { in: typeIds }, end: { gt: new Date(monthStart) } }, orderBy: { start: "asc" }, select: { id: true, unitTypeId: true, start: true, end: true, link: { select: { platform: true } } } }),
        prisma.channelClosure.findMany({ where: { unitTypeId: { in: typeIds }, date: { gte: new Date(today) } }, select: { unitTypeId: true, platform: true, date: true } }),
      ])
    : [[], []];
  const blocks = blockRows.map((b) => ({ id: b.id, unitTypeId: b.unitTypeId, arrival: b.start.toISOString().slice(0, 10), departure: b.end.toISOString().slice(0, 10), platform: b.link.platform }));
  const closures: Record<string, { id: string; name: string }[]> = {};
  for (const c of closureRows) (closures[overrideKey(c.unitTypeId, c.date.toISOString().slice(0, 10))] ??= []).push({ id: c.platform, name: platformById(c.platform)?.name ?? c.platform });
  const booked = Object.fromEntries(
    bookedNights([
      ...bookings.map((b) => ({ unitTypeId: b.unitTypeId, arrival: b.arrival, departure: b.departure, status: "new", rooms: b.rooms })),
      ...blocks.map((b) => ({ unitTypeId: b.unitTypeId, arrival: b.arrival, departure: b.departure, status: "new", rooms: 1 })),
    ]),
  );
  return {
    today,
    properties: props
      .filter((p) => withTypes.has(p.id))
      .map((p) => ({
        id: p.id,
        name: p.nickname,
        cityId: p.cityId,
        cityName: p.city ? (lang === "ar" ? p.city.nameAr : p.city.nameEn) : "",
        currency: p.currency,
        timezone: p.timezone,
      })),
    types,
    overrides,
    booked,
    bookings,
    notes,
    platforms,
    failed,
    queued,
    blocks,
    closures,
  };
}

// How many units of each type are booked on a night (for bulk and quick edit,
// which skip fully booked nights).
export async function bookedLookup(typeIds: string[], from: string, to: string): Promise<(typeId: string, date: string) => number> {
  if (!typeIds.length) return () => 0;
  const rows = await prisma.channelBooking.findMany({
    where: { unitTypeId: { in: typeIds }, status: { not: "cancelled" }, arrival: { lte: new Date(to) }, departure: { gt: new Date(from) } },
    select: { unitTypeId: true, arrival: true, departure: true, rooms: true },
  });
  const map = bookedNights([
    ...rows.map((r) => ({ unitTypeId: r.unitTypeId, arrival: r.arrival.toISOString().slice(0, 10), departure: r.departure.toISOString().slice(0, 10), status: "new", rooms: r.rooms })),
    ...(await icalTaken(prisma, typeIds, from, to)),
  ]);
  return (typeId, date) => map.get(overrideKey(typeId, date)) ?? 0;
}

// The broker's unit types with the given ids (others are ignored).
export async function brokerTypes(brokerId: string, typeIds: string[]): Promise<CalType[]> {
  const rows = await prisma.unitType.findMany({
    where: { id: { in: typeIds }, property: { brokerId, archivedAt: null } },
    include: typeInclude,
  });
  return rows.map(toCalType).filter((t): t is CalTypeView => t !== null);
}

// ---------------------------------------------------------------------------
// Writing nights and recording the save
// ---------------------------------------------------------------------------

export type Target = { type: CalType; date: string };
export type BeforeRow = { unitTypeId: string; date: string; row: Override | null };

type Tx = Prisma.TransactionClient;

async function readOverrides(tx: Tx, targets: { unitTypeId: string; date: string }[]) {
  const byType = groupDates(targets);
  const rows = await Promise.all(
    [...byType].map(([unitTypeId, dates]) => tx.calendarDay.findMany({ where: { unitTypeId, date: { in: dates.map((d) => new Date(d)) } } })),
  );
  const map = new Map<string, Override>();
  for (const r of rows.flat()) map.set(overrideKey(r.unitTypeId, r.date.toISOString().slice(0, 10)), rowToOverride(r));
  return map;
}

function groupDates(targets: { unitTypeId: string; date: string }[]) {
  const byType = new Map<string, string[]>();
  for (const t of targets) byType.set(t.unitTypeId, [...(byType.get(t.unitTypeId) ?? []), t.date]);
  return byType;
}

// Replaces the stored nights for these keys: empty overrides are removed.
async function writeOverrides(tx: Tx, rows: { unitTypeId: string; date: string; override: Override | null }[], userId: string | null) {
  for (const [unitTypeId, dates] of groupDates(rows)) {
    await tx.calendarDay.deleteMany({ where: { unitTypeId, date: { in: dates.map((d) => new Date(d)) } } });
  }
  const keep = rows.filter((r) => r.override && !isEmptyOverride(r.override));
  if (keep.length) {
    await tx.calendarDay.createMany({
      data: keep.map((r) => ({ unitTypeId: r.unitTypeId, date: new Date(r.date), updatedById: userId, ...overrideToRow(r.override!) })),
    });
  }
}

// Applies `change` to every target night, records the save with what the
// nights were before, and returns the save's id. The Channex values are built
// from the nights as now stored.
export async function saveNights(
  broker: { brokerId: string; userId: string },
  targets: Target[],
  change: (target: Target, current: Override | undefined) => Override | null,
): Promise<{ changeId: string; values: Record<string, AriValues> }> {
  const keys = targets.map((t) => ({ unitTypeId: t.type.id, date: t.date }));
  return prisma.$transaction(
    async (tx) => {
      const current = await readOverrides(tx, keys);
      const next = targets.map((t) => ({
        unitTypeId: t.type.id,
        date: t.date,
        override: change(t, current.get(overrideKey(t.type.id, t.date))),
      }));
      await writeOverrides(tx, next, broker.userId);
      const before: BeforeRow[] = keys.map((k) => ({ ...k, row: current.get(overrideKey(k.unitTypeId, k.date)) ?? null }));
      const values = await ariFor(
        tx,
        targets.map((t, i) => ({ ...t, override: next[i].override, previous: current.get(overrideKey(t.type.id, t.date)) ?? null })),
      );
      const record = await tx.calendarChange.create({
        data: {
          brokerId: broker.brokerId,
          createdById: broker.userId,
          values: values as Prisma.InputJsonValue,
          before: before as unknown as Prisma.InputJsonValue,
          nights: targets.length,
          status: Object.keys(values).length ? "SENDING" : "LIVE",
          sentAt: Object.keys(values).length ? null : new Date(),
        },
      });
      return { changeId: record.id, values };
    },
    { timeout: 20000 },
  );
}

// Puts the nights of a save back as they were, and records that as a new save
// (so it reaches the channels too).
export async function restoreNights(
  broker: { brokerId: string; userId: string },
  before: BeforeRow[],
  types: CalType[],
  undoneId: string,
): Promise<{ changeId: string; values: Record<string, AriValues> }> {
  const typeById = new Map(types.map((t) => [t.id, t]));
  const rows = before.filter((b) => typeById.has(b.unitTypeId));
  return prisma.$transaction(
    async (tx) => {
      const current = await readOverrides(tx, rows);
      await writeOverrides(
        tx,
        rows.map((b) => ({ unitTypeId: b.unitTypeId, date: b.date, override: b.row })),
        broker.userId,
      );
      const values = await ariFor(
        tx,
        rows.map((b) => ({
          type: typeById.get(b.unitTypeId)!,
          date: b.date,
          override: b.row,
          previous: current.get(overrideKey(b.unitTypeId, b.date)) ?? null,
        })),
      );
      await tx.calendarChange.update({ where: { id: undoneId }, data: { undoneAt: new Date() } });
      const record = await tx.calendarChange.create({
        data: {
          brokerId: broker.brokerId,
          createdById: broker.userId,
          values: values as Prisma.InputJsonValue,
          before: rows.map((b) => ({ unitTypeId: b.unitTypeId, date: b.date, row: current.get(overrideKey(b.unitTypeId, b.date)) ?? null })) as unknown as Prisma.InputJsonValue,
          nights: rows.length,
          status: Object.keys(values).length ? "SENDING" : "LIVE",
          sentAt: Object.keys(values).length ? null : new Date(),
          // An undo can't itself be undone.
          undoneAt: new Date(),
        },
      });
      return { changeId: record.id, values };
    },
    { timeout: 20000 },
  );
}

// Channex values per property, for the properties already on Channex (where a
// Channex key is set): only what changed between `previous` and `override`
// (a price change sends only the price). Unit types added since the last
// publish have no Channex ids yet and are left out until the next publish.
async function ariFor(tx: Tx, nights: (Target & { override: Override | null; previous: Override | null })[]): Promise<Record<string, AriValues>> {
  const idsByProperty = await channexIds(
    tx,
    [...new Set(nights.map((n) => n.type.propertyId))],
  );
  const out: Record<string, AriValues> = {};
  for (const [propertyId, ids] of idsByProperty) {
    const list = nights.filter((n) => n.type.propertyId === propertyId);
    // Linked calendars: the sibling unit types' bookings close these nights too.
    const siblings = await linkedTypes(tx, list.map((n) => n.type));
    const booked = await bookedMap(tx, list.concat(list.flatMap((n) => siblings.map((type) => ({ ...n, type })))));
    const all = [...new Map([...list.map((n) => n.type), ...siblings].map((t) => [t.id, t])).values()];
    const night = (n: (typeof list)[number], o: Override | null) =>
      nightOf(
        n.type,
        n.date,
        o ?? undefined,
        booked.get(overrideKey(n.type.id, n.date)) ?? 0,
        linkedClosed(n.type, all, (id) => booked.get(overrideKey(id, n.date)) ?? 0),
      );
    const mine = list.map((n) => ({ type: n.type, date: n.date, before: night(n, n.previous), after: night(n, n.override) }));
    const values = buildAriDelta(ids, mine);
    if (values.restrictions.length || values.availability.length) out[propertyId] = values;
  }
  return out;
}

// The Channex ids of properties already published to Channex: the property,
// each unit type's room type and its standard rate plan.
async function channexIds(tx: Tx, propertyIds: string[]): Promise<Map<string, ChannexIds>> {
  if (!channexConfigured() || !propertyIds.length) return new Map();
  const rows = await tx.property.findMany({
    where: { id: { in: propertyIds }, channexId: { not: null } },
    select: {
      id: true,
      channexId: true,
      unitTypes: { select: { id: true, channexId: true, rates: { where: { parentId: null }, orderBy: { createdAt: "asc" }, select: { channexId: true } } } },
    },
  });
  const out = new Map<string, ChannexIds>();
  for (const p of rows) {
    const ids: ChannexIds = { propertyId: p.channexId!, roomTypes: {}, ratePlans: {} };
    for (const u of p.unitTypes) {
      if (u.channexId) ids.roomTypes[u.id] = u.channexId;
      const rate = u.rates[0]?.channexId;
      if (rate) ids.ratePlans[u.id] = rate;
    }
    out.set(p.id, ids);
  }
  // Design v111: the platforms' own rate plans (own min stay or closed nights).
  const links = await tx.channelLink.findMany({
    where: { syncOn: true, ownPlans: { not: Prisma.DbNull }, unitType: { propertyId: { in: [...out.keys()] } } },
    select: { unitTypeId: true, platform: true, ownPlans: true, unitType: { select: { propertyId: true, property: { select: { brokerId: true } } } } },
  });
  if (links.length) {
    const today = new Date().toISOString().slice(0, 10);
    const [accounts, closures] = await Promise.all([
      tx.channelAccount.findMany({ where: { brokerId: { in: [...new Set(links.map((l) => l.unitType.property.brokerId))] }, platform: { in: [...new Set(links.map((l) => l.platform))] } }, select: { brokerId: true, platform: true, minStay: true } }),
      tx.channelClosure.findMany({ where: { unitTypeId: { in: links.map((l) => l.unitTypeId) }, date: { gte: new Date(today) } }, select: { unitTypeId: true, platform: true, date: true } }),
    ]);
    for (const l of links) {
      const ids = out.get(l.unitType.propertyId);
      const plans = Object.values((l.ownPlans ?? {}) as Record<string, string>).filter((x) => typeof x === "string");
      if (!ids || !plans.length) continue;
      const minStay = accounts.find((a) => a.brokerId === l.unitType.property.brokerId && a.platform === l.platform)?.minStay ?? 0;
      const closed = closures.filter((c) => c.unitTypeId === l.unitTypeId && c.platform === l.platform).map((c) => c.date.toISOString().slice(0, 10));
      ids.own ??= {};
      (ids.own[l.unitTypeId] ??= []).push(...plans.map((plan) => ({ plan, minStay, closed })));
    }
  }
  return out;
}

// Every night of one published property from `from` to `to`, as Channex
// values: the calendar's changes on top of the unit types' defaults. A
// publish sends these right after the rooms and rates are made, so the
// channels show what the calendar shows (and a new unit type opens all its
// units for sale).
export async function calendarAri(propertyId: string, from: string, to: string): Promise<AriValues> {
  const rows = await prisma.unitType.findMany({ where: { propertyId }, orderBy: { sortOrder: "asc" }, include: typeInclude });
  const types = rows.map(toCalType).filter((t): t is CalTypeView => t !== null);
  const ids = (await channexIds(prisma, [propertyId])).get(propertyId);
  if (!ids || !types.length) return { restrictions: [], availability: [] };
  const days = await prisma.calendarDay.findMany({
    where: { unitTypeId: { in: types.map((t) => t.id) }, date: { gte: new Date(from), lte: new Date(to) } },
  });
  const stored = new Map(days.map((d) => [overrideKey(d.unitTypeId, d.date.toISOString().slice(0, 10)), rowToOverride(d)]));
  const booked = await bookedMap(prisma, types.map((t) => ({ type: t, date: from })).concat(types.map((t) => ({ type: t, date: to }))));
  const nights = types.flatMap((type) =>
    dateRange(from, to).map((date) => ({
      type,
      date,
      night: nightOf(
        type,
        date,
        stored.get(overrideKey(type.id, date)),
        booked.get(overrideKey(type.id, date)) ?? 0,
        linkedClosed(type, types, (id) => booked.get(overrideKey(id, date)) ?? 0),
      ),
    })),
  );
  return buildAri(ids, nights);
}

// Design v111: min stay and stop sell for some of a platform's own rate
// plans, from `from` to `to`. Sent when the plans are made (the plans are new
// to Channex) and, for the chosen nights only, when nights are closed on some
// platforms or opened again. Never on a timer.
export async function ownPlanValues(propertyId: string, plans: string[], from: string, to: string) {
  const mine = new Set(plans);
  return (await calendarAri(propertyId, from, to)).restrictions.filter((r) => mine.has(r.rate_plan_id));
}

// The other unit types of the same properties that are linked (whole
// apartment and its rooms), whose bookings close each other's nights.
async function linkedTypes(tx: Tx | typeof prisma, list: { id: string; propertyId: string; link: CalType["link"] }[]): Promise<CalType[]> {
  const props = [...new Set(list.filter((t) => t.link).map((t) => t.propertyId))];
  if (!props.length) return [];
  const have = new Set(list.map((t) => t.id));
  const rows = await tx.unitType.findMany({ where: { propertyId: { in: props } }, include: typeInclude });
  return rows
    .map(toCalType)
    .filter((t): t is CalTypeView => t !== null && !!t.link && !have.has(t.id));
}

// Units already booked on the platforms, per unit type and night, so the
// availability sent to Channex leaves them out (Channex lowers availability
// when a booking arrives; without this our next send would undo that).
async function bookedMap(tx: Tx | typeof prisma, nights: { type: { id: string }; date: string }[]): Promise<Map<string, number>> {
  if (!nights.length) return new Map();
  const dates = nights.map((n) => n.date).sort();
  const rows = await tx.channelBooking.findMany({
    where: {
      unitTypeId: { in: [...new Set(nights.map((n) => n.type.id))] },
      status: { not: "cancelled" },
      arrival: { lte: new Date(dates[dates.length - 1]) },
      departure: { gt: new Date(dates[0]) },
    },
    select: { unitTypeId: true, arrival: true, departure: true, status: true, rooms: true },
  });
  return bookedNights([
    ...rows.map((r) => ({ ...r, arrival: r.arrival.toISOString().slice(0, 10), departure: r.departure.toISOString().slice(0, 10) })),
    ...(await icalTaken(tx, [...new Set(nights.map((n) => n.type.id))], dates[0], dates[dates.length - 1])),
  ]);
}

// Design v111: nights a calendar link marks as taken count as one unit
// booked each, so they close on every connected platform. `skipLink` leaves
// out one link's own nights (its export must not send them back to it).
async function icalTaken(tx: Tx | typeof prisma, typeIds: string[], from: string, to: string, skipLink?: string) {
  if (!typeIds.length) return [];
  const rows = await tx.icalBlock.findMany({
    where: { unitTypeId: { in: typeIds }, start: { lte: new Date(to) }, end: { gt: new Date(from) }, ...(skipLink ? { NOT: { linkId: skipLink } } : {}) },
    select: { unitTypeId: true, start: true, end: true },
  });
  return rows.map((r) => ({ unitTypeId: r.unitTypeId, arrival: r.start.toISOString().slice(0, 10), departure: r.end.toISOString().slice(0, 10), status: "new", rooms: 1 }));
}

// Design v111: the nights of one unit type nothing more can be sold on
// (every unit booked, blocked, stopped or closed by a linked booking), for
// the Omnirent calendar link. `skipLink` leaves out that link's own nights.
export async function takenNights(unitTypeId: string, from: string, to: string, skipLink?: string): Promise<string[]> {
  const row = await prisma.unitType.findUnique({ where: { id: unitTypeId }, include: typeInclude });
  const type = row ? toCalType(row) : null;
  if (!type) return [];
  const types = [type, ...(await linkedTypes(prisma, [type]))];
  const ids = types.map((t) => t.id);
  const [days, rows, ical] = await Promise.all([
    prisma.calendarDay.findMany({ where: { unitTypeId, date: { gte: new Date(from), lte: new Date(to) } } }),
    prisma.channelBooking.findMany({
      where: { unitTypeId: { in: ids }, status: { not: "cancelled" }, arrival: { lte: new Date(to) }, departure: { gt: new Date(from) } },
      select: { unitTypeId: true, arrival: true, departure: true, rooms: true },
    }),
    icalTaken(prisma, ids, from, to, skipLink),
  ]);
  const stored = new Map(days.map((d) => [d.date.toISOString().slice(0, 10), rowToOverride(d)]));
  const booked = bookedNights([
    ...rows.map((r) => ({ unitTypeId: r.unitTypeId, arrival: r.arrival.toISOString().slice(0, 10), departure: r.departure.toISOString().slice(0, 10), status: "new", rooms: r.rooms })),
    ...ical,
  ]);
  return dateRange(from, to).filter((date) => {
    const night = nightOf(type, date, stored.get(date), booked.get(overrideKey(type.id, date)) ?? 0, linkedClosed(type, types, (id) => booked.get(overrideKey(id, date)) ?? 0));
    return night.left === 0;
  });
}

// The calendar price of each night of one unit type, from `from` up to (not
// including) `to`: the night's change, or the standard rate. Direct bookings
// start from these (Bookings page).
export async function nightPrices(unitTypeId: string, from: string, to: string): Promise<{ d: string; p: number }[]> {
  const row = await prisma.unitType.findUnique({ where: { id: unitTypeId }, include: typeInclude });
  const type = row ? toCalType(row) : null;
  if (!type || to <= from) return [];
  const last = addDays(to, -1);
  const days = await prisma.calendarDay.findMany({ where: { unitTypeId, date: { gte: new Date(from), lte: new Date(last) } } });
  const stored = new Map(days.map((d) => [d.date.toISOString().slice(0, 10), rowToOverride(d)]));
  return dateRange(from, last).map((d) => ({ d, p: nightOf(type, d, stored.get(d)).price }));
}

// Team notes on days (design v88): one text per unit type and night, set on
// every chosen night (empty text removes them). Only the broker's own unit
// types are touched.
export async function saveNotes(brokerId: string, typeIds: string[], dates: string[], text: string): Promise<number> {
  const own = await prisma.unitType.findMany({ where: { id: { in: typeIds }, property: { brokerId } }, select: { id: true } });
  const ids = own.map((u) => u.id);
  if (!ids.length || !dates.length) return 0;
  const days = dates.map((d) => new Date(d));
  const clean = text.trim().slice(0, 500);
  await prisma.$transaction([
    prisma.calendarNote.deleteMany({ where: { unitTypeId: { in: ids }, date: { in: days } } }),
    ...(clean ? [prisma.calendarNote.createMany({ data: ids.flatMap((unitTypeId) => days.map((date) => ({ unitTypeId, date, text: clean }))) })] : []),
  ]);
  return ids.length * dates.length;
}
