// Calendar (iCal) links, Claude Design v111 (ChanIcal): reading platforms'
// calendars and serving Omnirent's. Server only.
//
// A platform Omnirent doesn't connect to (Gathern, a broker's own website)
// gets one link pair per apartment (unit type): the platform's export link,
// read every 15 minutes, whose nights are blocked in Omnirent (they count as
// one unit booked, lib/calendar-data.ts) and so close on every connected
// platform; and Omnirent's own link (/cal/<token>.ics) with the nights that
// can't be sold, for the platform to read.

import { randomBytes } from "node:crypto";
import { lookup } from "node:dns/promises";
import { prisma } from "./db";
import { calendarToday, takenNights } from "./calendar-data";
import { pushRanges } from "./booking-data";
import { brokerAppUrl } from "./channel-data";
import {
  DAYS_AHEAD,
  MAX_BYTES,
  addDays,
  buildIcs,
  cleanImportUrl,
  dueForRead,
  exportUrl,
  mergeRanges,
  nightCount,
  parseIcs,
  privateHost,
  rangesOf,
  type Range,
} from "./ical-rules";

export type IcalView = {
  id: string;
  unitTypeId: string;
  platform: string;
  importUrl: string;
  exportUrl: string;
  status: "ok" | "bad" | null;
  checkedAt: string | null;
  nights: number;
};

export async function loadIcal(brokerId: string): Promise<IcalView[]> {
  const rows = await prisma.icalLink.findMany({
    where: { brokerId, unitType: { property: { archivedAt: null } } },
    orderBy: { createdAt: "asc" },
  });
  const base = brokerAppUrl();
  return rows.map((r) => ({
    id: r.id,
    unitTypeId: r.unitTypeId,
    platform: r.platform,
    importUrl: r.importUrl ?? "",
    exportUrl: exportUrl(base, r.exportToken),
    status: r.status === "ok" || r.status === "bad" ? r.status : null,
    checkedAt: r.checkedAt?.toISOString() ?? null,
    nights: r.nights,
  }));
}

// One link per picked apartment. Apartments that already have a link for
// this platform keep it.
export async function createLinks(brokerId: string, platform: string, unitTypeIds: string[]): Promise<number> {
  const types = await prisma.unitType.findMany({
    where: { id: { in: unitTypeIds }, property: { brokerId, archivedAt: null } },
    select: { id: true },
  });
  const existing = await prisma.icalLink.findMany({
    where: { brokerId, unitTypeId: { in: types.map((t) => t.id) } },
    select: { unitTypeId: true, platform: true },
  });
  const have = new Set(existing.filter((e) => e.platform.toLowerCase() === platform.toLowerCase()).map((e) => e.unitTypeId));
  const fresh = types.filter((t) => !have.has(t.id));
  for (const t of fresh) {
    await prisma.icalLink.create({
      data: { brokerId, unitTypeId: t.id, platform, exportToken: randomBytes(18).toString("base64url") },
    });
  }
  return fresh.length;
}

async function ownLink(brokerId: string, linkId: string) {
  return prisma.icalLink.findFirst({
    where: { id: linkId, brokerId },
    include: { unitType: { select: { propertyId: true, name: true } } },
  });
}

// The platform's link, saved and read at once. An empty link clears it (and
// its blocked nights).
export async function saveImportUrl(brokerId: string, linkId: string, raw: string): Promise<"ok" | "bad" | "cleared" | "invalid" | "missing"> {
  const link = await ownLink(brokerId, linkId);
  if (!link) return "missing";
  if (!raw.trim()) {
    await prisma.icalLink.update({ where: { id: link.id }, data: { importUrl: null, status: null, checkedAt: null, nights: 0 } });
    await replaceBlocks(link.id, link.unitTypeId, link.unitType.propertyId, []);
    return "cleared";
  }
  const url = cleanImportUrl(raw);
  if (!url) return "invalid";
  await prisma.icalLink.update({ where: { id: link.id }, data: { importUrl: url, status: null, checkedAt: null } });
  return readLink(link.id);
}

export async function removeLink(brokerId: string, linkId: string): Promise<boolean> {
  const link = await ownLink(brokerId, linkId);
  if (!link) return false;
  const blocks = await prisma.icalBlock.findMany({ where: { linkId: link.id }, select: { start: true, end: true } });
  await prisma.icalLink.delete({ where: { id: link.id } });
  // The nights it blocked open again on the platforms.
  await pushRanges(
    link.unitType.propertyId,
    blocks.map((b) => ({ from: iso(b.start), to: iso(b.end) })),
  );
  return true;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

// Replaces a link's blocked nights and sends the nights that changed to the
// platforms (one availability call, through the queue).
async function replaceBlocks(linkId: string, unitTypeId: string, propertyId: string, ranges: Range[]): Promise<void> {
  const before = await prisma.icalBlock.findMany({ where: { linkId }, select: { start: true, end: true } });
  const old = before.map((b) => ({ start: iso(b.start), end: iso(b.end) }));
  const same = JSON.stringify(mergeRanges(old)) === JSON.stringify(mergeRanges(ranges));
  if (same) return;
  await prisma.$transaction([
    prisma.icalBlock.deleteMany({ where: { linkId } }),
    prisma.icalBlock.createMany({ data: ranges.map((r) => ({ linkId, unitTypeId, start: new Date(r.start), end: new Date(r.end) })) }),
  ]);
  const changed = changedNights(old, ranges);
  if (changed.length) await pushRanges(propertyId, rangesOf(changed).map((r) => ({ from: r.start, to: r.end })));
}

// Nights in one list of ranges and not the other.
export function changedNights(a: Range[], b: Range[]): string[] {
  const nights = (list: Range[]) => {
    const out = new Set<string>();
    for (const r of list) for (let d = r.start; d < r.end; d = addDays(d, 1)) out.add(d);
    return out;
  };
  const x = nights(a);
  const y = nights(b);
  return [...new Set([...[...x].filter((d) => !y.has(d)), ...[...y].filter((d) => !x.has(d))])].sort();
}

// Reads one platform link now. Only public web addresses are read, one
// redirect at a time, each checked again.
export async function readLink(linkId: string): Promise<"ok" | "bad" | "missing"> {
  const link = await prisma.icalLink.findUnique({ where: { id: linkId }, include: { unitType: { select: { propertyId: true } } } });
  if (!link?.importUrl) return "missing";
  const today = calendarToday();
  const text = await fetchCalendar(link.importUrl).catch(() => null);
  const ranges = text === null ? null : parseIcs(text, today);
  if (!ranges) {
    // Keep the nights read last time: a platform that's down for a moment
    // mustn't open every night it had blocked.
    await prisma.icalLink.update({ where: { id: link.id }, data: { status: "bad", checkedAt: new Date() } });
    return "bad";
  }
  await replaceBlocks(link.id, link.unitTypeId, link.unitType.propertyId, ranges);
  await prisma.icalLink.update({ where: { id: link.id }, data: { status: "ok", checkedAt: new Date(), nights: nightCount(ranges) } });
  return "ok";
}

async function publicHost(host: string): Promise<boolean> {
  if (privateHost(host)) return false;
  try {
    const all = await lookup(host, { all: true });
    return all.length > 0 && all.every((a) => !privateHost(a.address));
  } catch {
    return false;
  }
}

async function fetchCalendar(start: string): Promise<string | null> {
  let url = start;
  for (let hop = 0; hop < 4; hop++) {
    const clean = cleanImportUrl(url);
    if (!clean) return null;
    const u = new URL(clean);
    if (!(await publicHost(u.hostname))) return null;
    const res = await fetch(clean, {
      redirect: "manual",
      headers: { accept: "text/calendar, text/plain, */*", "user-agent": "Omnirent-Calendar/1.0" },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get("location");
      if (!next) return null;
      url = new URL(next, clean).toString();
      continue;
    }
    if (!res.ok || !res.body) return null;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    return new TextDecoder().decode(Buffer.concat(chunks));
  }
  return null;
}

// Every link due a read (the 15-minute job). Reads one after another, at
// most `limit` per run; the rest go next run.
export async function readDue(now = new Date(), limit = 150): Promise<{ read: number; bad: number }> {
  const rows = await prisma.icalLink.findMany({
    where: { importUrl: { not: null }, unitType: { property: { archivedAt: null } } },
    select: { id: true, checkedAt: true },
    orderBy: { checkedAt: { sort: "asc", nulls: "first" } },
    take: limit * 2,
  });
  let read = 0;
  let bad = 0;
  for (const r of rows.filter((x) => dueForRead(x.checkedAt, now)).slice(0, limit)) {
    const out = await readLink(r.id).catch(() => "bad" as const);
    read++;
    if (out === "bad") bad++;
  }
  return { read, bad };
}

// Omnirent's calendar for one link, or null for an unknown token.
export async function exportCalendar(token: string): Promise<string | null> {
  const link = await prisma.icalLink.findUnique({
    where: { exportToken: token },
    include: { unitType: { select: { name: true, property: { select: { nickname: true, archivedAt: true } } } } },
  });
  if (!link || link.unitType.property.archivedAt) return null;
  const today = calendarToday();
  const nights = await takenNights(link.unitTypeId, today, addDays(today, DAYS_AHEAD), link.id);
  return buildIcs({ name: `${link.unitType.property.nickname} · ${link.unitType.name}`, token, ranges: rangesOf(nights), now: new Date() });
}
