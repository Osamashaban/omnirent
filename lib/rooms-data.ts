// The hostel Rooms and beds page (Claude Design App_Hostel_Rooms, v95):
// reading and changing a property's dorms and private rooms. Server only.
// Every function takes the signed-in broker's id and only touches that
// broker company's own properties.

import { after } from "next/server";
import { prisma } from "@/lib/db";
import { calendarToday } from "@/lib/calendar-data";
import { channexConfigured } from "@/lib/channex";
import { runPublish } from "@/lib/channex-sync";
import { SYNC_STALE_MS } from "@/lib/channex-payload";
import { ROOMS_DICTS, type RoomsLang } from "@/lib/rooms-i18n";
import {
  MAX_ROOM_TYPES,
  checkRoom,
  rateGuests,
  roomRows,
  summary,
  unitFields,
  type RoomErrors,
  type RoomForm,
  type RoomRow,
  type RoomsSummary,
  type StoredRoom,
} from "@/lib/rooms-rules";

const HOSTEL_KINDS = ["DORM", "PRIVATE"] as const;

export type RoomsData = {
  lang: RoomsLang;
  property: { id: string; name: string; currency: string; published: boolean };
  rows: RoomRow[];
  summary: RoomsSummary;
};

// Hostel owners only: the company signed up as a hostel, or the property
// already has hostel rooms.
export async function roomsProperty(brokerId: string, propertyId: string) {
  const p = await prisma.property.findFirst({
    where: { id: propertyId, brokerId, archivedAt: null },
    select: {
      id: true,
      nickname: true,
      currency: true,
      channexId: true,
      status: true,
      city: { select: { nameAr: true, nameEn: true } },
      broker: { select: { propertyKind: true } },
      _count: { select: { unitTypes: { where: { kind: { in: [...HOSTEL_KINDS] } } } } },
    },
  });
  if (!p) return null;
  if (p.broker.propertyKind !== "hostel" && p._count.unitTypes === 0) return null;
  return p;
}

async function storedRooms(propertyId: string): Promise<StoredRoom[]> {
  const today = new Date(calendarToday());
  const types = await prisma.unitType.findMany({
    where: { propertyId, kind: { in: [...HOSTEL_KINDS] } },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      kind: true,
      name: true,
      capacity: true,
      count: true,
      adults: true,
      unitNames: true,
      rates: { where: { parentId: null }, orderBy: { createdAt: "asc" }, take: 1, select: { price: true } },
      channelLinks: {
        where: { platform: { in: ["hw", "bdc"] }, confirmed: true },
        select: { platform: true, listing: { select: { name: true, guests: true } } },
      },
    },
  });
  const upcoming = types.length
    ? await prisma.channelBooking.groupBy({
        by: ["unitTypeId"],
        where: { unitTypeId: { in: types.map((t) => t.id) }, status: { not: "cancelled" }, departure: { gt: today } },
        _count: { _all: true },
      })
    : [];
  const upcomingOf = new Map(upcoming.map((u) => [u.unitTypeId, u._count._all]));
  return types.map((t) => {
    const hw = t.channelLinks.find((l) => l.platform === "hw")?.listing;
    const bdc = t.channelLinks.find((l) => l.platform === "bdc")?.listing;
    return {
      id: t.id,
      kind: t.kind,
      name: t.name,
      capacity: t.capacity,
      count: t.count,
      adults: t.adults,
      price: Number(t.rates[0]?.price ?? 0),
      upcoming: upcomingOf.get(t.id) ?? 0,
      unitNames: t.unitNames,
      hw: hw ? { name: hw.name, beds: hw.guests } : null,
      bdc: bdc ? { name: bdc.name } : null,
    };
  });
}

export async function loadRooms(brokerId: string, propertyId: string, lang: RoomsLang): Promise<RoomsData | null> {
  const p = await roomsProperty(brokerId, propertyId);
  if (!p) return null;
  const rooms = await storedRooms(p.id);
  const city = p.city ? (lang === "ar" ? p.city.nameAr : p.city.nameEn) : "";
  return {
    lang,
    property: {
      id: p.id,
      name: [p.nickname, city].filter(Boolean).join(lang === "ar" ? "، " : ", "),
      currency: p.currency,
      published: !!p.channexId,
    },
    rows: roomRows(rooms, p.currency, lang),
    summary: summary(rooms),
  };
}

// A published property is sent again so the platforms get the change. One
// publish at a time: if one is running, the change goes with the next.
function republish(p: { id: string; channexId: string | null }) {
  if (!p.channexId || !channexConfigured()) return false;
  after(async () => {
    const now = new Date();
    const claimed = await prisma.property.updateMany({
      where: {
        id: p.id,
        OR: [{ status: { not: "SYNCING" } }, { syncStartedAt: null }, { syncStartedAt: { lt: new Date(now.getTime() - SYNC_STALE_MS) } }],
      },
      data: { status: "SYNCING", syncStage: "property", syncStartedAt: now },
    });
    if (claimed.count === 1) await runPublish(p.id);
  });
  return true;
}

export type SaveResult =
  | { ok: true; sent: boolean }
  | { ok: false; errors: RoomErrors }
  | { ok: false; error: "notFound" | "full" };

export async function saveRoom(brokerId: string, propertyId: string, roomId: string | null, form: RoomForm, lang: RoomsLang): Promise<SaveResult> {
  const p = await roomsProperty(brokerId, propertyId);
  if (!p) return { ok: false, error: "notFound" };
  const t = ROOMS_DICTS[lang];
  const all = await prisma.unitType.findMany({ where: { propertyId: p.id }, select: { id: true, kind: true, name: true } });
  const existing = roomId ? all.find((u) => u.id === roomId && (HOSTEL_KINDS as readonly string[]).includes(u.kind)) : null;
  if (roomId && !existing) return { ok: false, error: "notFound" };
  // The type can't change after adding.
  const f: RoomForm = existing ? { ...form, kind: existing.kind === "DORM" ? "dorm" : "private" } : form;
  const { errors, room } = checkRoom(
    f,
    all.filter((u) => u.id !== roomId).map((u) => u.name),
    t,
  );
  if (!room) return { ok: false, errors };
  const fields = unitFields(room);

  if (existing) {
    await prisma.$transaction(async (tx) => {
      await tx.unitType.update({ where: { id: existing.id }, data: fields });
      const std = await tx.ratePlan.findFirst({ where: { unitTypeId: existing.id, parentId: null }, orderBy: { createdAt: "asc" } });
      if (std) await tx.ratePlan.update({ where: { id: std.id }, data: { price: room.price, guests: rateGuests(room) } });
      else await tx.ratePlan.create({ data: { unitTypeId: existing.id, name: "Standard rate", sellMode: "per_unit", price: room.price, guests: rateGuests(room) } });
      // Nights opened for more units than the room type now has are capped.
      await tx.calendarDay.updateMany({ where: { unitTypeId: existing.id, unitsOpen: { gt: fields.count } }, data: { unitsOpen: fields.count } });
    });
  } else {
    const hostelCount = all.filter((u) => (HOSTEL_KINDS as readonly string[]).includes(u.kind)).length;
    if (hostelCount >= MAX_ROOM_TYPES) return { ok: false, error: "full" };
    const last = await prisma.unitType.aggregate({ where: { propertyId: p.id }, _max: { sortOrder: true } });
    await prisma.unitType.create({
      data: {
        ...fields,
        propertyId: p.id,
        sortOrder: (last._max.sortOrder ?? -1) + 1,
        rates: { create: { name: "Standard rate", sellMode: "per_unit", price: room.price, guests: rateGuests(room) } },
      },
    });
  }
  return { ok: true, sent: republish(p) };
}

export async function deleteRoom(brokerId: string, propertyId: string, roomId: string): Promise<{ ok: true; sent: boolean } | { ok: false; error: "notFound" | "booked" }> {
  const p = await roomsProperty(brokerId, propertyId);
  if (!p) return { ok: false, error: "notFound" };
  const room = await prisma.unitType.findFirst({ where: { id: roomId, propertyId: p.id, kind: { in: [...HOSTEL_KINDS] } }, select: { id: true } });
  if (!room) return { ok: false, error: "notFound" };
  const booked = await prisma.channelBooking.count({
    where: { unitTypeId: room.id, status: { not: "cancelled" }, departure: { gt: new Date(calendarToday()) } },
  });
  if (booked > 0) return { ok: false, error: "booked" };
  // Past bookings keep their details; only their link to the room goes.
  await prisma.unitType.delete({ where: { id: room.id } });
  // Publishing again removes the room type (and its rates) from Channex,
  // which stops it selling on the matched platforms.
  return { ok: true, sent: republish(p) };
}
