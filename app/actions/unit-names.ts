"use server";

// Design v110 (board UnitNames): rename one identical unit, or a hostel dorm
// or private room, from the property page's Units tab or Rooms and beds.
// Names are for the broker's team only; nothing is sent to the platforms.

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { may, notAllowed, propertyInScope } from "@/lib/team-access";
import { getCurrentBroker } from "@/lib/broker-auth";
import { isRowId } from "@/lib/action-args";
import { checkNames, cleanNames, nameSlots, readNames, type NameError, type UnitName } from "@/lib/unit-names";

export type RenameResult =
  | { ok: true; names: UnitName[] }
  | { ok: false; error: "signedOut" | "noRole" | "notFound" | "failed" }
  | { ok: false; errors: Record<number, NameError> };

// `names` is the whole list for the unit type (one entry per identical unit),
// so defaults shown on screen ("Chalet 3") are saved as they were seen.
export async function renameUnits(unitTypeId: unknown, names: unknown): Promise<RenameResult> {
  const current = await getCurrentBroker();
  if (!current) return { ok: false, error: "signedOut" };
  if (typeof unitTypeId !== "string" || !isRowId(unitTypeId) || !Array.isArray(names)) return { ok: false, error: "failed" };
  const unit = await prisma.unitType.findFirst({
    where: { id: unitTypeId, property: { brokerId: current.broker.id, archivedAt: null } },
    select: { id: true, count: true, kind: true, capacity: true, propertyId: true },
  });
  if (!unit) return { ok: false, error: "notFound" };
  if (!may(current, "props") || !propertyInScope(current, unit.propertyId)) return notAllowed;
  const slots = nameSlots(unit);
  if (unit.kind === "WHOLE" || unit.kind === "ROOM" || slots < 2) return { ok: false, error: "failed" };
  const list = readNames(names);
  if (list.length !== slots) return { ok: false, error: "failed" };
  const errors = checkNames(list);
  if (Object.keys(errors).length) return { ok: false, errors };
  const clean = cleanNames(list, slots);
  await prisma.unitType.update({ where: { id: unit.id }, data: { unitNames: clean } });
  revalidatePath(`/broker/properties/${unit.propertyId}`);
  revalidatePath(`/broker/properties/${unit.propertyId}/rooms`);
  revalidatePath("/broker/bookings");
  revalidatePath("/broker/calendar");
  return { ok: true, names: clean };
}
