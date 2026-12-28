// Design v110 "Bookings you already have" (board ImportBookings): what the
// page shows, and the changes it makes. Every function takes the signed-in
// broker company's id and only touches its own rows.

import { prisma } from "./db";
import { channexConfigured } from "./channex";
import * as cx from "./channel-channex";
import { initials, platformById } from "./channel-catalog";
import { calendarToday } from "./calendar-data";
import { aptStatus, DIRECT, type Slot } from "./booking-rules";
import { aptName, aptNamesOf } from "./unit-names";
import { importCounts, importStage, importStatus, PULLABLE, type ImportStage, type ImportStatus } from "./import-rules";
import { BOOKING_DICTS } from "./booking-i18n";
import type { Lang } from "./i18n";

const iso = (d: Date) => d.toISOString().slice(0, 10);

export type ImportPlatform = { id: string; name: string; ini: string; color: string; state: "pull" | "hand" | "waiting" | "off" };
export type ImportRowView = {
  id: string;
  guest: string;
  arrival: string;
  departure: string;
  unitTypeId: string | null;
  apt: number;
  where: string; // "Hacienda Bay · 2-bedroom chalet · Apartment 2", or "" when not linked
  aptLabel: string; // "Apartment 2"
  platform: { id: string; name: string; ini: string; color: string };
  total: number;
  currency: string;
  status: ImportStatus;
  clash: { guest: string; apt: string; arrival: string; departure: string } | null;
  // Overlap: identical apartments of the same type and whether each is free.
  apts: { apt: number; label: string; free: boolean }[];
};
export type ImportUnit = { id: string; label: string; count: number; aptNames: string[] };
export type ImportData = {
  stage: ImportStage;
  pulledFrom: string[];
  platforms: ImportPlatform[];
  rows: ImportRowView[];
  counts: { total: number; ready: number; look: number; skipped: number };
  units: ImportUnit[];
  savedCount: number;
};

// The platforms on the page: connected ones (pulled from, or added by hand),
// waiting ones, and the pullable ones not connected yet.
async function platformsOf(brokerId: string): Promise<ImportPlatform[]> {
  const [accounts, connections] = await Promise.all([
    prisma.channelAccount.findMany({ where: { brokerId, state: { not: null } }, select: { platform: true, state: true, channexChannelId: true } }),
    prisma.channelConnection.findMany({ where: { brokerId }, select: { platform: true, state: true, channexChannelId: true } }),
  ]);
  const state = new Map<string, ImportPlatform["state"]>();
  for (const c of [...accounts, ...connections]) {
    const now = state.get(c.platform);
    if (c.state === "CONNECTED" || c.state === "ATTENTION") {
      const pull = (PULLABLE as readonly string[]).includes(c.platform) && !!c.channexChannelId;
      if (now !== "pull") state.set(c.platform, pull ? "pull" : "hand");
    } else if (c.state === "WAITING" && !now) state.set(c.platform, "waiting");
  }
  for (const id of PULLABLE) if (!state.has(id)) state.set(id, "off");
  const order: Record<ImportPlatform["state"], number> = { pull: 0, hand: 1, waiting: 2, off: 3 };
  return [...state.entries()]
    .map(([id, s]) => {
      const p = platformById(id);
      return { id, name: p?.name ?? id, ini: p ? initials(p.name) : "?", color: p?.color ?? "#6B7280", state: s };
    })
    .sort((a, b) => order[a.state] - order[b.state]);
}

// Nights closed in the calendar for these unit types (stop sell, blocked, or
// no units open), as "unitTypeId:date".
async function closedNights(unitTypeIds: string[], from: string): Promise<Set<string>> {
  if (!unitTypeIds.length) return new Set();
  const rows = await prisma.calendarDay.findMany({
    where: { unitTypeId: { in: unitTypeIds }, date: { gte: new Date(from) }, OR: [{ stopSell: true }, { blockReason: { not: null } }, { unitsOpen: 0 }] },
    select: { unitTypeId: true, date: true },
  });
  return new Set(rows.map((r) => `${r.unitTypeId}:${iso(r.date)}`));
}

export async function loadImport(brokerId: string, lang: Lang): Promise<ImportData> {
  const t = BOOKING_DICTS[lang];
  const today = calendarToday();
  const broker = await prisma.broker.findUniqueOrThrow({ where: { id: brokerId }, select: { bookingsConfirmedAt: true, bookingsPulledAt: true, bookingsPulledFrom: true } });
  const [platforms, bookings, types] = await Promise.all([
    platformsOf(brokerId),
    prisma.channelBooking.findMany({
      where: { brokerId, departure: { gt: new Date(today) }, OR: [{ status: { not: "cancelled" } }, { importState: "skipped" }] },
      orderBy: { arrival: "asc" },
      select: {
        id: true,
        platform: true,
        guest: true,
        arrival: true,
        departure: true,
        status: true,
        unitTypeId: true,
        propertyId: true,
        apt: true,
        splitAt: true,
        splitApt: true,
        total: true,
        currency: true,
        importState: true,
        conflictReason: true,
      },
    }),
    prisma.unitType.findMany({
      where: { property: { brokerId, archivedAt: null } },
      orderBy: [{ property: { createdAt: "asc" } }, { sortOrder: "asc" }],
      select: { id: true, name: true, kind: true, count: true, capacity: true, unitNames: true, property: { select: { id: true, nickname: true, rentMode: true } } },
    }),
  ]);
  const typeOf = new Map(types.map((u) => [u.id, u]));
  const slots: Slot[] = bookings.map((b) => {
    const u = b.unitTypeId ? typeOf.get(b.unitTypeId) : undefined;
    return {
      id: b.id,
      unitTypeId: b.unitTypeId,
      apt: b.apt,
      arrival: iso(b.arrival),
      departure: iso(b.departure),
      cancelled: b.status === "cancelled",
      propertyId: b.propertyId,
      link: u?.property.rentMode === "BOTH" ? (u.kind === "WHOLE" ? "whole" : "room") : null,
      splitAt: b.splitAt ? iso(b.splitAt) : null,
      splitApt: b.splitApt,
    };
  });
  const slotOf = new Map(slots.map((s) => [s.id, s]));
  const closed = await closedNights([...new Set(bookings.map((b) => b.unitTypeId).filter((x): x is string => !!x))], today);
  const label = (unitTypeId: string | null, apt: number) => {
    const u = unitTypeId ? typeOf.get(unitTypeId) : undefined;
    return u ? aptName(aptNamesOf(u.unitNames, u), apt, t.apartment) : t.apartment(apt);
  };
  const guestOf = new Map(bookings.map((b) => [b.id, b.guest]));

  // Only bookings from the platforms are looked over; direct ones were
  // entered here already.
  const rows: ImportRowView[] = bookings
    .filter((b) => b.platform !== DIRECT)
    .map((b) => {
      const s = slotOf.get(b.id)!;
      const { status, clash } = importStatus({ ...s, importState: b.importState, conflictReason: b.conflictReason }, slots, (id, night) => closed.has(`${id}:${night}`));
      const u = b.unitTypeId ? typeOf.get(b.unitTypeId) : undefined;
      const p = platformById(b.platform);
      const count = u ? Math.max(1, u.count) : 1;
      const parts = u ? [u.property.nickname, u.name, ...(count > 1 ? [label(u.id, b.apt)] : [])] : [];
      return {
        id: b.id,
        guest: b.guest || "-",
        arrival: s.arrival,
        departure: s.departure,
        unitTypeId: b.unitTypeId,
        apt: b.apt,
        where: parts.join(" · "),
        aptLabel: label(b.unitTypeId, b.apt),
        platform: { id: b.platform, name: p?.name ?? "-", ini: p ? initials(p.name) : "?", color: p?.color ?? "#6B7280" },
        total: Number(b.total),
        currency: b.currency,
        status,
        clash: clash ? { guest: guestOf.get(clash.id) || "-", apt: label(clash.unitTypeId, clash.apt), arrival: clash.arrival, departure: clash.departure } : null,
        apts:
          status === "clash" && u
            ? aptStatus(slots, u.id, count, s, b.id).map((a) => ({ apt: a.apt, label: label(u.id, a.apt), free: !a.busy }))
            : [],
      };
    });
  const counts = importCounts(rows.map((r) => r.status));
  const units: ImportUnit[] = types.map((u) => ({
    id: u.id,
    label: `${u.property.nickname} · ${u.name}`,
    count: Math.max(1, u.count),
    aptNames: aptNamesOf(u.unitNames, u),
  }));
  return {
    stage: importStage({ confirmedAt: broker.bookingsConfirmedAt, pulledAt: broker.bookingsPulledAt, rows: rows.length, now: new Date() }),
    pulledFrom: broker.bookingsPulledFrom,
    platforms,
    rows,
    counts,
    units,
    savedCount: counts.ready,
  };
}

// ---------------------------------------------------------------------------
// Changes

export type PullResult = { ok: true } | { ok: false; error: "none" | "failed" };

// Asks Channex to send the upcoming bookings of each picked platform again.
// They arrive a little later through the booking webhook.
export async function pullBookings(brokerId: string, picked: string[]): Promise<PullResult> {
  if (!picked.length) return { ok: false, error: "none" };
  if (!channexConfigured()) return { ok: false, error: "failed" };
  const [accounts, connections, links] = await Promise.all([
    prisma.channelAccount.findMany({ where: { brokerId, platform: { in: picked }, state: { in: ["CONNECTED", "ATTENTION"] } }, select: { platform: true, channexChannelId: true } }),
    prisma.channelConnection.findMany({ where: { brokerId, platform: { in: picked }, state: { in: ["CONNECTED", "ATTENTION"] } }, select: { platform: true, channexChannelId: true } }),
    prisma.channelLink.findMany({ where: { platform: "abb", unitType: { property: { brokerId } } }, select: { listing: { select: { externalId: true } } } }),
  ]);
  const calls = new Map<string, { channelId: string; listingId?: string }>();
  for (const c of [...accounts, ...connections]) {
    if (!c.channexChannelId) continue;
    if (c.platform === "abb") {
      for (const l of links) if (l.listing.externalId) calls.set(`${c.channexChannelId}:${l.listing.externalId}`, { channelId: c.channexChannelId, listingId: l.listing.externalId });
    } else calls.set(c.channexChannelId, { channelId: c.channexChannelId });
  }
  if (!calls.size) return { ok: false, error: "failed" };
  try {
    for (const c of calls.values()) await cx.pullFutureReservations(c.channelId, c.listingId);
  } catch (e) {
    console.error("pullBookings failed", e);
    return { ok: false, error: "failed" };
  }
  await prisma.broker.update({ where: { id: brokerId }, data: { bookingsPulledAt: new Date(), bookingsPulledFrom: picked } });
  return { ok: true };
}

async function ownBooking(brokerId: string, id: string) {
  return prisma.channelBooking.findFirst({
    where: { id, brokerId, platform: { not: DIRECT }, departure: { gt: new Date(calendarToday()) } },
    select: { id: true, status: true, importState: true, importPrev: true, unitTypeId: true, propertyId: true, apt: true, arrival: true, departure: true },
  });
}

// Skip: the booking isn't saved, and its nights stay open (it counts as
// cancelled). Undo puts it back as it was.
export async function skipBooking(brokerId: string, id: string, skip: boolean): Promise<boolean> {
  const b = await ownBooking(brokerId, id);
  if (!b) return false;
  if (skip) {
    if (b.importState === "skipped" || b.status === "cancelled") return false;
    await prisma.channelBooking.update({ where: { id }, data: { importState: "skipped", importPrev: b.status, status: "cancelled" } });
  } else {
    if (b.importState !== "skipped") return false;
    await prisma.channelBooking.update({ where: { id }, data: { importState: null, importPrev: null, status: b.importPrev || "new" } });
  }
  return true;
}

export type FixInput = { kind: "move"; apt: number } | { kind: "keep" } | { kind: "closed" } | { kind: "link"; unitTypeId: string };

// Fix one booking that needs a look.
export async function fixBooking(brokerId: string, id: string, fix: FixInput): Promise<"ok" | "notFound" | "busy" | "failed"> {
  const b = await ownBooking(brokerId, id);
  if (!b || b.status === "cancelled") return "notFound";
  if (fix.kind === "closed" || fix.kind === "keep") {
    await prisma.channelBooking.update({
      where: { id },
      data: { importState: "fixed", ...(fix.kind === "keep" ? { conflictReason: "Kept from Bookings you already have: double booking to sort out with the guest or platform." } : {}) },
    });
    return "ok";
  }
  if (fix.kind === "move") {
    if (!b.unitTypeId) return "failed";
    const u = await prisma.unitType.findUnique({ where: { id: b.unitTypeId }, select: { count: true } });
    if (!u || !Number.isInteger(fix.apt) || fix.apt < 1 || fix.apt > u.count) return "failed";
    const others = await prisma.channelBooking.findMany({
      where: { brokerId, unitTypeId: b.unitTypeId, status: { not: "cancelled" }, id: { not: id }, departure: { gt: b.arrival }, arrival: { lt: b.departure } },
      select: { id: true, unitTypeId: true, apt: true, arrival: true, departure: true, splitAt: true, splitApt: true },
    });
    const slots: Slot[] = others.map((o) => ({ ...o, arrival: iso(o.arrival), departure: iso(o.departure), cancelled: false, splitAt: o.splitAt ? iso(o.splitAt) : null }));
    const free = aptStatus(slots, b.unitTypeId, u.count, { arrival: iso(b.arrival), departure: iso(b.departure) }, id).find((a) => a.apt === fix.apt);
    if (!free || free.busy) return "busy";
    await prisma.channelBooking.update({ where: { id }, data: { apt: fix.apt, splitAt: null, splitApt: null, importState: "fixed" } });
    return "ok";
  }
  // Link: the apartment (unit type) this booking is for.
  const u = await prisma.unitType.findFirst({ where: { id: fix.unitTypeId, property: { brokerId, archivedAt: null } }, select: { id: true, propertyId: true, count: true } });
  if (!u) return "failed";
  const others = await prisma.channelBooking.findMany({
    where: { brokerId, unitTypeId: u.id, status: { not: "cancelled" }, id: { not: id }, departure: { gt: b.arrival }, arrival: { lt: b.departure } },
    select: { id: true, unitTypeId: true, apt: true, arrival: true, departure: true, splitAt: true, splitApt: true },
  });
  const slots: Slot[] = others.map((o) => ({ ...o, arrival: iso(o.arrival), departure: iso(o.departure), cancelled: false, splitAt: o.splitAt ? iso(o.splitAt) : null }));
  const apt = aptStatus(slots, u.id, u.count, { arrival: iso(b.arrival), departure: iso(b.departure) }, id).find((a) => !a.busy)?.apt ?? 1;
  // Not marked fixed: once linked it is checked again like any other
  // booking (overlap, closed dates).
  await prisma.channelBooking.update({ where: { id }, data: { unitTypeId: u.id, propertyId: u.propertyId, apt } });
  return "ok";
}

// Save (or "I don't have any bookings yet"): the step is done. Refused while
// a booking still needs a look.
export async function finishImport(brokerId: string, lang: Lang): Promise<"ok" | "open"> {
  const data = await loadImport(brokerId, lang);
  if (data.counts.look > 0) return "open";
  await prisma.broker.update({ where: { id: brokerId }, data: { bookingsConfirmedAt: new Date() } });
  return "ok";
}
