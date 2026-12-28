"use server";

// Design v110 "Bookings you already have" (board ImportBookings): pull the
// upcoming bookings from the platforms again, fix or skip each one, then
// save. Every action looks up the signed-in broker again; the page needs
// edit access to Channels.

import { revalidatePath } from "next/cache";
import { getCurrentBroker } from "@/lib/broker-auth";
import { may, notAllowed } from "@/lib/team-access";
import { isRowId } from "@/lib/action-args";
import { getLang } from "@/lib/lang";
import { finishImport, fixBooking, loadImport, pullBookings, skipBooking, type FixInput, type ImportData } from "@/lib/import-data";
import { PULLABLE, pickPlatforms } from "@/lib/import-rules";

type Fail = { ok: false; error: "signedOut" | "noRole" | "notFound" | "busy" | "none" | "open" | "failed" };
type Done = { ok: true; data: ImportData };

async function who() {
  const current = await getCurrentBroker();
  if (!current) return { fail: { ok: false, error: "signedOut" } as Fail };
  if (!may(current, "chan")) return { fail: notAllowed as Fail };
  return { current };
}

async function fresh(brokerId: string): Promise<Done> {
  revalidatePath("/broker/channels/bookings");
  revalidatePath("/broker");
  revalidatePath("/broker/bookings");
  return { ok: true, data: await loadImport(brokerId, await getLang()) };
}

export async function reloadImport(): Promise<Done | Fail> {
  const w = await who();
  if (w.fail) return w.fail;
  return { ok: true, data: await loadImport(w.current.broker.id, await getLang()) };
}

export async function pullExisting(platforms: unknown): Promise<Done | Fail> {
  const w = await who();
  if (w.fail) return w.fail;
  const data = await loadImport(w.current.broker.id, await getLang());
  const pullable = data.platforms.filter((p) => p.state === "pull").map((p) => p.id);
  const picked = pickPlatforms(platforms, pullable.filter((id) => (PULLABLE as readonly string[]).includes(id)));
  const r = await pullBookings(w.current.broker.id, picked);
  if (!r.ok) return { ok: false, error: r.error };
  return fresh(w.current.broker.id);
}

export async function skipExisting(id: unknown, skip: unknown): Promise<Done | Fail> {
  const w = await who();
  if (w.fail) return w.fail;
  if (typeof id !== "string" || !isRowId(id) || typeof skip !== "boolean") return { ok: false, error: "failed" };
  if (!(await skipBooking(w.current.broker.id, id, skip))) return { ok: false, error: "notFound" };
  return fresh(w.current.broker.id);
}

function readFix(v: unknown): FixInput | null {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  if (o.kind === "keep" || o.kind === "closed") return { kind: o.kind };
  if (o.kind === "move" && typeof o.apt === "number" && Number.isInteger(o.apt)) return { kind: "move", apt: o.apt };
  if (o.kind === "link" && typeof o.unitTypeId === "string" && isRowId(o.unitTypeId)) return { kind: "link", unitTypeId: o.unitTypeId };
  return null;
}

export async function fixExisting(id: unknown, fix: unknown): Promise<Done | Fail> {
  const w = await who();
  if (w.fail) return w.fail;
  const f = readFix(fix);
  if (typeof id !== "string" || !isRowId(id) || !f) return { ok: false, error: "failed" };
  const r = await fixBooking(w.current.broker.id, id, f);
  if (r !== "ok") return { ok: false, error: r };
  return fresh(w.current.broker.id);
}

export async function finishExisting(): Promise<Done | Fail> {
  const w = await who();
  if (w.fail) return w.fail;
  const r = await finishImport(w.current.broker.id, await getLang());
  if (r !== "ok") return { ok: false, error: r };
  return fresh(w.current.broker.id);
}
