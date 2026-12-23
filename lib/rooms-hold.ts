// Which hostel rooms are held back from Channex because their bed count
// differs from the matched Hostelworld room (Rooms and beds page, v95).
// Server only.

import { prisma } from "@/lib/db";
import { hwMismatch } from "@/lib/rooms-rules";

export async function heldChannexIds(roomTypeIds: readonly string[], ratePlanIds: readonly string[]) {
  const rooms = new Set<string>();
  const rates = new Set<string>();
  if (!roomTypeIds.length && !ratePlanIds.length) return { rooms, rates };
  const types = await prisma.unitType.findMany({
    where: {
      kind: { in: ["DORM", "PRIVATE"] },
      OR: [{ channexId: { in: [...roomTypeIds] } }, { rates: { some: { channexId: { in: [...ratePlanIds] } } } }],
    },
    select: {
      kind: true,
      capacity: true,
      count: true,
      adults: true,
      channexId: true,
      rates: { select: { channexId: true } },
      channelLinks: { where: { platform: "hw", confirmed: true }, select: { listing: { select: { name: true, guests: true } } } },
    },
  });
  for (const u of types) {
    const hw = u.channelLinks[0]?.listing;
    const held = hwMismatch({
      id: "",
      kind: u.kind,
      name: "",
      capacity: u.capacity,
      count: u.count,
      adults: u.adults,
      price: 0,
      upcoming: 0,
      hw: hw ? { name: hw.name, beds: hw.guests } : null,
      bdc: null,
    });
    if (!held) continue;
    if (u.channexId) rooms.add(u.channexId);
    for (const r of u.rates) if (r.channexId) rates.add(r.channexId);
  }
  return { rooms, rates };
}
