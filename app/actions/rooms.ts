"use server";

// Changes made from the hostel Rooms and beds page (Claude Design
// App_Hostel_Rooms, v95): add, edit and delete a dorm or private room. Every
// action looks up the signed-in broker again and only touches that broker
// company's own properties.

import { revalidatePath } from "next/cache";
import { may, notAllowed, propertyInScope } from "@/lib/team-access";
import { getCurrentBroker } from "@/lib/broker-auth";
import { isRowId } from "@/lib/action-args";
import { getLang } from "@/lib/lang";
import { deleteRoom, loadRooms, saveRoom, type RoomsData } from "@/lib/rooms-data";
import { readRoomForm, type RoomErrors } from "@/lib/rooms-rules";

type Fail = { ok: false; error: "signedOut" | "noRole" | "notFound" | "full" | "booked" | "failed" };
type Done = { ok: true; data: RoomsData; sent: boolean };

async function fresh(brokerId: string, propertyId: string): Promise<RoomsData | null> {
  revalidatePath(`/broker/properties/${propertyId}/rooms`);
  revalidatePath("/broker");
  return loadRooms(brokerId, propertyId, await getLang());
}

export async function saveHostelRoom(propertyId: unknown, roomId: unknown, form: unknown): Promise<Done | Fail | { ok: false; errors: RoomErrors }> {
  const current = await getCurrentBroker();
  if (!current) return { ok: false, error: "signedOut" };
  if (!may(current, "props") || typeof propertyId !== "string" || !propertyInScope(current, propertyId)) return notAllowed;
  const f = readRoomForm(form);
  if (!isRowId(propertyId) || (roomId !== null && !isRowId(roomId)) || !f) return { ok: false, error: "failed" };
  const r = await saveRoom(current.broker.id, propertyId, roomId, f, await getLang());
  if (!r.ok) return r;
  const data = await fresh(current.broker.id, propertyId);
  return data ? { ok: true, data, sent: r.sent } : { ok: false, error: "notFound" };
}

export async function deleteHostelRoom(propertyId: unknown, roomId: unknown): Promise<Done | Fail> {
  const current = await getCurrentBroker();
  if (!current) return { ok: false, error: "signedOut" };
  if (!may(current, "props") || typeof propertyId !== "string" || !propertyInScope(current, propertyId)) return notAllowed;
  if (!isRowId(propertyId) || !isRowId(roomId)) return { ok: false, error: "failed" };
  const r = await deleteRoom(current.broker.id, propertyId, roomId);
  if (!r.ok) return r;
  const data = await fresh(current.broker.id, propertyId);
  return data ? { ok: true, data, sent: r.sent } : { ok: false, error: "notFound" };
}

export async function reloadRooms(propertyId: unknown): Promise<{ ok: true; data: RoomsData } | Fail> {
  const current = await getCurrentBroker();
  if (!current) return { ok: false, error: "signedOut" };
  if (!may(current, "props", "view") || typeof propertyId !== "string" || !propertyInScope(current, propertyId)) return notAllowed;
  if (!isRowId(propertyId)) return { ok: false, error: "failed" };
  const data = await loadRooms(current.broker.id, propertyId, await getLang());
  return data ? { ok: true, data } : { ok: false, error: "notFound" };
}
