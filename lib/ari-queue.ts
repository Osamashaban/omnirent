// The outbox between Omnirent and Channex for prices, stay rules and
// availability. Server only.
//
// 1. A calendar save, or a booking that changes which nights are free, is
//    stored first: the nights in CalendarDay / ChannelBooking, and what has to
//    reach Channex as a CalendarChange row with status SENDING. Only the
//    values that changed are queued (lib/ari-queue-rules.ts buildAriDelta).
// 2. `sendQueued` takes every queued row of the account, merges them (the
//    latest save wins for each night and rule) and sends one availability
//    call and one restrictions call per property, through the rate limiter
//    in lib/channex-ari.ts.
// 3. A calendar save is sent after a short hold (HOLD_SECONDS), so saves made
//    one after another leave together. A booking is sent at once.
// 4. A row that couldn't be sent turns FAILED and keeps its values; Retry,
//    the alerts sweep and the next send try it again.

import { after } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { channexConfigured } from "./channex";
import { pushAvailability, pushRestrictions, type AriSource } from "./channex-ari";
import { CLAIM_STALE_SECONDS, HOLD_SECONDS, mergeAri, readyToSend } from "./ari-queue-rules";
import type { AriValues } from "./calendar-rules";
import { isPaused } from "./pause";

async function accountPaused(brokerId: string, now: Date): Promise<boolean> {
  const broker = await prisma.broker.findUnique({ where: { id: brokerId }, select: { trialEndsAt: true, paidUntil: true } });
  return !!broker && isPaused(broker, now);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Asks for the account's queued saves to be sent once the hold is over, after
// the answer has gone back to the browser. Outside a request (a script) it
// does nothing: the next send or the sweep takes the saves.
export function sendAfterHold(brokerId: string): void {
  try {
    after(async () => {
      await sleep(HOLD_SECONDS * 1000 + 500);
      await sendQueued(brokerId).catch((e) => console.error("[ari-queue] send failed", e));
    });
  } catch {
    // Not inside a request.
  }
}

type Outcome = { sent: number; failed: number; waiting: number };

// Sends the account's queued saves. `now` skips the hold (a booking, Retry,
// the sweep). Returns how many saves went out, failed, or are still waiting
// for the hold.
export async function sendQueued(brokerId: string, opts: { now?: boolean; source?: AriSource } = {}): Promise<Outcome> {
  const now = new Date();
  const stale = new Date(now.getTime() - CLAIM_STALE_SECONDS * 1000);
  const free = await prisma.calendarChange.findMany({
    where: { brokerId, status: "SENDING", OR: [{ claimedAt: null }, { claimedAt: { lt: stale } }] },
    select: { id: true, createdAt: true },
  });
  if (!free.length) return { sent: 0, failed: 0, waiting: 0 };
  // Trial ended without a payment (Claude Design AccountPaused): nothing goes
  // to the platforms. The saves stay queued and go out when Ops records the
  // payment (resumeSync).
  if (await accountPaused(brokerId, now)) return { sent: 0, failed: 0, waiting: free.length };
  if (!opts.now && !readyToSend(free.map((c) => c.createdAt), now)) return { sent: 0, failed: 0, waiting: free.length };

  // Take the rows, so a second sender running at the same time skips them.
  const claimedAt = new Date();
  await prisma.calendarChange.updateMany({
    where: { id: { in: free.map((c) => c.id) }, status: "SENDING", OR: [{ claimedAt: null }, { claimedAt: { lt: stale } }] },
    data: { claimedAt },
  });
  const rows = await prisma.calendarChange.findMany({
    where: { id: { in: free.map((c) => c.id) }, claimedAt },
    orderBy: { createdAt: "asc" },
    select: { id: true, values: true, error: true },
  });
  if (!rows.length) return { sent: 0, failed: 0, waiting: 0 };

  // Each row's values per property; a row that failed before only resends the
  // properties that failed.
  const perProperty = new Map<string, { values: AriValues[]; changeIds: string[] }>();
  for (const row of rows) {
    const values = (row.values ?? {}) as Record<string, AriValues>;
    const previous = (row.error ?? null) as Record<string, string> | null;
    for (const [propertyId, v] of Object.entries(values)) {
      if (previous && !(propertyId in previous)) continue;
      const entry = perProperty.get(propertyId) ?? { values: [], changeIds: [] };
      entry.values.push(v);
      entry.changeIds.push(row.id);
      perProperty.set(propertyId, entry);
    }
  }

  const errors = new Map<string, string>(); // propertyId -> message
  for (const [propertyId, entry] of perProperty) {
    const merged = mergeAri(entry.values);
    const info = { source: opts.source ?? "calendar", changeIds: entry.changeIds } as const;
    try {
      // Availability first, then prices and rules.
      await pushAvailability(merged.availability, info);
      await pushRestrictions(merged.restrictions, info);
    } catch (e) {
      errors.set(propertyId, e instanceof Error ? e.message.slice(0, 300) : "failed");
    }
  }

  let sent = 0;
  let failed = 0;
  for (const row of rows) {
    const values = (row.values ?? {}) as Record<string, AriValues>;
    const previous = (row.error ?? null) as Record<string, string> | null;
    const mine: Record<string, string> = {};
    for (const propertyId of Object.keys(values)) {
      if (previous && !(propertyId in previous)) continue;
      const msg = errors.get(propertyId);
      if (msg) mine[propertyId] = msg;
    }
    const ok = Object.keys(mine).length === 0;
    if (ok) sent++;
    else failed++;
    await prisma.calendarChange.update({
      where: { id: row.id },
      data: {
        status: ok ? "LIVE" : "FAILED",
        error: ok ? Prisma.DbNull : (mine as Prisma.InputJsonValue),
        attempts: { increment: 1 },
        sentAt: ok ? new Date() : null,
        claimedAt: null,
      },
    });
  }
  return { sent, failed, waiting: 0 };
}

// Sends every failed save of an account again, together with anything still
// queued. Returns how many are still failing.
export async function retryFailed(brokerId: string): Promise<number> {
  const failed = await prisma.calendarChange.findMany({ where: { brokerId, status: "FAILED" }, select: { id: true } });
  if (!failed.length) {
    await sendQueued(brokerId, { now: true });
    return 0;
  }
  await prisma.calendarChange.updateMany({ where: { id: { in: failed.map((f) => f.id) }, status: "FAILED" }, data: { status: "SENDING", claimedAt: null } });
  await sendQueued(brokerId, { now: true });
  return prisma.calendarChange.count({ where: { id: { in: failed.map((f) => f.id) }, status: { not: "LIVE" } } });
}

// Saves still waiting after the hold (the server stopped before sending
// them) go out now. Called from the alerts sweep.
export async function sendOverdue(): Promise<void> {
  if (!channexConfigured()) return;
  const now = new Date();
  const cutoff = new Date(now.getTime() - (HOLD_SECONDS + 30) * 1000);
  const rows = await prisma.calendarChange.findMany({
    where: { status: "SENDING", createdAt: { lt: cutoff } },
    distinct: ["brokerId"],
    select: { brokerId: true, broker: { select: { trialEndsAt: true, paidUntil: true } } },
    take: 100,
  });
  // Paused accounts (trial ended, unpaid) keep their saves queued; leave
  // them out so they don't take the places of accounts that can send.
  const brokers = rows.filter((r) => !isPaused(r.broker, now)).slice(0, 20);
  for (const b of brokers) await sendQueued(b.brokerId, { now: true }).catch(() => undefined);
}

// A booking changed which nights are free: the nights' availability is queued
// and sent at once (with anything else the account has queued). Returns
// whether Channex took it.
export async function queueAvailability(
  brokerId: string,
  propertyId: string,
  values: AriValues["availability"],
): Promise<boolean> {
  if (!values.length) return true;
  const row = await prisma.calendarChange.create({
    data: {
      brokerId,
      values: { [propertyId]: { restrictions: [], availability: values } } as Prisma.InputJsonValue,
      before: [],
      nights: 0,
      status: "SENDING",
      // A booking's availability isn't a calendar edit: nothing to undo.
      undoneAt: new Date(),
    },
  });
  await sendQueued(brokerId, { now: true, source: "booking" });
  const after = await prisma.calendarChange.findUnique({ where: { id: row.id }, select: { status: true } });
  return after?.status === "LIVE";
}
