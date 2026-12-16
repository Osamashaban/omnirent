// Server-side checks for the broker team roles (Claude Design
// App_Account_Settings, v103): may this person change an area, and is a
// booking, guest, unit or property inside the properties they were given.
// Hiding a button is never the only guard; every action calls these.

import { prisma } from "./db";
import { allows, type Area } from "./team-rules";
import type { TeamAccess } from "./team-rules";

type Who = { broker: { id: string }; access: TeamAccess };

export const notAllowed = { ok: false as const, error: "noRole" as const };

export function may(current: Who, area: Area, level: "view" | "edit" = "edit"): boolean {
  return allows(current.access.areas, area, level);
}

// null = every property.
export function scopeOf(current: Who): string[] | null {
  return current.access.propertyIds;
}

export function propertyInScope(current: Who, propertyId: string | null | undefined): boolean {
  const ids = scopeOf(current);
  return ids === null || (Boolean(propertyId) && ids.includes(propertyId!));
}

export async function bookingInScope(current: Who, id: unknown): Promise<boolean> {
  if (scopeOf(current) === null) return true;
  if (typeof id !== "string") return false;
  const b = await prisma.channelBooking.findFirst({ where: { id, brokerId: current.broker.id }, select: { propertyId: true } });
  return Boolean(b) && propertyInScope(current, b!.propertyId);
}

export async function requestInScope(current: Who, id: unknown): Promise<boolean> {
  if (scopeOf(current) === null) return true;
  if (typeof id !== "string") return false;
  const r = await prisma.bookingRequest.findFirst({ where: { id, brokerId: current.broker.id }, select: { propertyId: true } });
  return Boolean(r) && propertyInScope(current, r!.propertyId);
}

// A guest is in scope when they stayed (or will stay) at one of the person's
// properties.
export async function guestInScope(current: Who, id: unknown): Promise<boolean> {
  const ids = scopeOf(current);
  if (ids === null) return true;
  if (typeof id !== "string") return false;
  const n = await prisma.channelBooking.count({ where: { brokerId: current.broker.id, guestId: id, propertyId: { in: ids } } });
  return n > 0;
}

export async function unitTypesInScope(current: Who, unitTypeIds: unknown): Promise<boolean> {
  const ids = scopeOf(current);
  if (ids === null) return true;
  const list = Array.isArray(unitTypeIds) ? unitTypeIds : [unitTypeIds];
  if (!list.every((x) => typeof x === "string")) return false;
  const types = await prisma.unitType.findMany({ where: { id: { in: list as string[] }, property: { brokerId: current.broker.id } }, select: { propertyId: true } });
  return types.length === new Set(list).size && types.every((t) => ids.includes(t.propertyId));
}

export async function linksInScope(current: Who, linkIds: unknown): Promise<boolean> {
  const ids = scopeOf(current);
  if (ids === null) return true;
  if (!Array.isArray(linkIds) || !linkIds.every((x) => typeof x === "string")) return false;
  const links = await prisma.channelLink.findMany({ where: { id: { in: linkIds }, unitType: { property: { brokerId: current.broker.id } } }, select: { unitType: { select: { propertyId: true } } } });
  return links.every((l) => ids.includes(l.unitType.propertyId));
}
