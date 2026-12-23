// Prices, restrictions and availability ("ARI") sent to Channex. Every ARI
// call in Omnirent goes through `post` here:
// - a rate limiter keeps the last minute within Channex's limits (20 ARI
//   calls in total, 10 per property for each kind), counted from the
//   ChannexCall rows, so it holds across servers;
// - 429, server errors and timeouts are tried again with a growing wait;
// - each call is recorded with the task id Channex gives back.
// Calendar saves and booking changes reach here through the queue in
// lib/ari-queue.ts, which batches them into one call per kind.

import { prisma } from "@/lib/db";
import { channex, ChannexError } from "@/lib/channex";
import { heldChannexIds } from "@/lib/rooms-hold";
import { withoutHeld } from "@/lib/rooms-rules";
import { backoffMs, limitWait, MAX_LIMIT_WAIT_MS, shouldRetry, taskIds, warningsOf, type AriKind } from "@/lib/ari-queue-rules";

export type RestrictionValue = {
  property_id: string;
  rate_plan_id: string;
  date?: string;
  date_from?: string;
  date_to?: string;
  days?: ("mo" | "tu" | "we" | "th" | "fr" | "sa" | "su")[];
  rate?: string;
  min_stay_arrival?: number;
  max_stay?: number;
  closed_to_arrival?: boolean;
  closed_to_departure?: boolean;
  stop_sell?: boolean;
};

export type AvailabilityValue = {
  property_id: string;
  room_type_id: string;
  date?: string;
  date_from?: string;
  date_to?: string;
  days?: ("mo" | "tu" | "we" | "th" | "fr" | "sa" | "su")[];
  availability: number;
};

export type AriSource = "calendar" | "booking" | "publish" | "archive";
export type SendInfo = { source: AriSource; changeIds?: string[] };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Waits for a free slot under the rate limits. Throws a 429 when the wait
// would be too long; the caller keeps the values queued.
async function waitForSlot(kind: AriKind, property: string): Promise<void> {
  for (;;) {
    const since = new Date(Date.now() - 60_000);
    const rows = await prisma.channexCall.findMany({
      where: { createdAt: { gt: since }, kind: { in: ["availability", "restrictions"] } },
      select: { createdAt: true, kind: true, channexPropertyId: true },
    });
    const wait = limitWait(
      rows.map((r) => ({ at: r.createdAt.getTime(), kind: r.kind as AriKind, property: r.channexPropertyId })),
      kind,
      property,
      Date.now(),
    );
    if (wait === 0) return;
    if (wait > MAX_LIMIT_WAIT_MS) throw new ChannexError(429, { errors: { title: "Held back by Omnirent's rate limiter" } });
    await sleep(wait + 250);
  }
}

async function record(kind: AriKind, property: string, info: SendInfo, status: number, body: unknown, values: unknown[]): Promise<string[]> {
  const ids = status >= 200 && status < 300 ? taskIds(body) : [];
  const warnings = warningsOf(body);
  await prisma.channexCall
    .create({
      data: {
        kind,
        channexPropertyId: property,
        source: info.source,
        status,
        taskId: ids[0] ?? null,
        valueCount: values.length,
        payload: values as object[],
        warnings: warnings.length ? (warnings as object[]) : status >= 300 && body ? (body as object) : undefined,
        changeIds: info.changeIds ?? [],
      },
    })
    .catch((e) => console.error("[channex] couldn't record the call", e));
  if (warnings.length) console.warn(`[channex] ${kind} warnings`, JSON.stringify(warnings).slice(0, 1000));
  return ids;
}

// One ARI call for one property. Returns Channex's task ids.
async function post(kind: AriKind, values: (RestrictionValue | AvailabilityValue)[], info: SendInfo): Promise<string[]> {
  if (!values.length) return [];
  const property = values[0].property_id;
  for (let attempt = 0; ; attempt++) {
    await waitForSlot(kind, property);
    try {
      const answer = await channex("POST", `/${kind}`, { values });
      return await record(kind, property, info, answer.status, answer.body, values);
    } catch (err) {
      const status = err instanceof ChannexError ? err.status : 0;
      await record(kind, property, info, status, err instanceof ChannexError ? err.body : null, values);
      if (shouldRetry(status, attempt)) {
        await sleep(backoffMs(status, attempt));
        continue;
      }
      throw err;
    }
  }
}

// Hostel rooms held back (bed count differs from Hostelworld) only get
// closing values; see lib/rooms-rules.ts `withoutHeld`.
export async function pushRestrictions(values: RestrictionValue[], info: SendInfo): Promise<string[]> {
  if (!values.length) return [];
  const held = await heldChannexIds([], [...new Set(values.map((v) => v.rate_plan_id))]);
  return post("restrictions", withoutHeld(values, held), info);
}

export async function pushAvailability(values: AvailabilityValue[], info: SendInfo): Promise<string[]> {
  if (!values.length) return [];
  const held = await heldChannexIds([...new Set(values.map((v) => v.room_type_id))], []);
  return post("availability", withoutHeld(values, held), info);
}
