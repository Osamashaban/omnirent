// The rules behind the queue that carries prices, stay rules and availability
// ("ARI") to Channex. Pure functions only, so they can be tested without a
// database; the queue itself is lib/ari-queue.ts.
//
// What Channex asks of a connected system (docs.channex.io, "PMS
// Certification Tests" and "Rate limits", read 23 Dec 2026):
// - send only what changed, never a full sync on a timer;
// - batch the changes made together into one call per kind;
// - stay within 20 ARI calls a minute in total and 10 a minute per property
//   for each kind, and back off when Channex answers 429 or a server error.

import { addDays, channexAvailability, ownRestrictions, type AriValues, type AvailabilityValue, type CalType, type ChannexIds, type Night, type RestrictionValue } from "./calendar-rules.ts";

// A calendar save waits this long before it is sent, so saves made one after
// another (and an undo inside its 10-second window) leave together in one
// call. A save is never held longer than HOLD_CAP_SECONDS.
export const HOLD_SECONDS = 10;
export const HOLD_CAP_SECONDS = 60;
// A batch that a sender took but never finished (the server stopped) is
// taken again after this long.
export const CLAIM_STALE_SECONDS = 180;

export const ARI_PER_MINUTE = 20;
export const ARI_PER_PROPERTY_KIND = 10;
// Waiting longer than this for a free slot isn't worth it inside one
// request; the batch stays queued and the next send takes it.
export const MAX_LIMIT_WAIT_MS = 40_000;
export const RETRIES = 3;

export type AriKind = "availability" | "restrictions";

const FIELDS = ["rate", "min_stay_arrival", "max_stay", "closed_to_arrival", "closed_to_departure", "stop_sell"] as const;
type Field = (typeof FIELDS)[number];
type Fields = Partial<Pick<RestrictionValue, Field>>;

function fieldsOf(night: Night): Required<Fields> {
  return {
    rate: night.price.toFixed(2),
    min_stay_arrival: night.minStay,
    max_stay: night.maxStay,
    closed_to_arrival: night.cta,
    closed_to_departure: night.ctd,
    stop_sell: night.stop,
  };
}

// Only the values that differ between the night as it was and as it is now.
// A price change sends only the price; availability is sent only when the
// number of units the channels can sell changed.
export function buildAriDelta(
  ids: ChannexIds,
  nights: { type: CalType; date: string; before: Night; after: Night }[],
): AriValues {
  const restrictions: RestrictionValue[] = [];
  const availability: AvailabilityValue[] = [];
  for (const { type, date, before, after } of nights) {
    const ratePlan = ids.ratePlans[type.id];
    const roomType = ids.roomTypes[type.id];
    if (ratePlan) {
      const was = fieldsOf(before);
      const now = fieldsOf(after);
      const changed: Fields = {};
      for (const f of FIELDS) if (was[f] !== now[f]) (changed as Record<Field, unknown>)[f] = now[f];
      if (Object.keys(changed).length) {
        restrictions.push({ property_id: ids.propertyId, rate_plan_id: ratePlan, date_from: date, date_to: date, ...changed });
      }
    }
    if (roomType && channexAvailability(before) !== channexAvailability(after)) {
      availability.push({ property_id: ids.propertyId, room_type_id: roomType, date_from: date, date_to: date, availability: channexAvailability(after) });
    }
  }
  // Design v111: the platforms' own rate plans get min stay and stop sell
  // again wherever either changed.
  const own = ownRestrictions(
    ids,
    nights.filter((n) => n.before.minStay !== n.after.minStay || n.before.stop !== n.after.stop).map((n) => ({ type: n.type, date: n.date, night: n.after })),
  );
  return { restrictions: compress([...restrictions, ...own], "rate_plan_id"), availability: compress(availability, "room_type_id") };
}

// Joins values for consecutive dates that say the same thing into one date
// range, sorted by property, rate plan (or room type) and date.
export function compress<T extends { property_id: string; date_from: string; date_to: string }>(values: T[], key: keyof T & string): T[] {
  const strip = (x: T) => JSON.stringify(Object.fromEntries(Object.entries(x).filter(([k]) => k !== "date_from" && k !== "date_to").sort(([a], [b]) => (a < b ? -1 : 1))));
  const sorted = [...values].sort((a, b) =>
    a.property_id !== b.property_id
      ? a.property_id < b.property_id ? -1 : 1
      : a[key] !== b[key]
        ? String(a[key]) < String(b[key]) ? -1 : 1
        : a.date_from < b.date_from ? -1 : a.date_from > b.date_from ? 1 : 0,
  );
  const out: T[] = [];
  for (const v of sorted) {
    const last = out[out.length - 1];
    if (last && last.property_id === v.property_id && last[key] === v[key] && strip(last) === strip(v) && addDays(last.date_to, 1) === v.date_from) {
      last.date_to = v.date_to > last.date_to ? v.date_to : last.date_to;
    } else out.push({ ...v });
  }
  return out;
}

function eachDate(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

// Several queued saves for one property become one set of values: for each
// night and each rule, the latest save wins. The result is what one call per
// kind sends.
export function mergeAri(list: AriValues[]): AriValues {
  const rest = new Map<string, RestrictionValue>();
  const avail = new Map<string, AvailabilityValue>();
  for (const values of list) {
    for (const r of values.restrictions) {
      const { date_from, date_to, ...rule } = r;
      for (const date of eachDate(date_from, date_to)) {
        const k = `${r.property_id}|${r.rate_plan_id}|${date}`;
        rest.set(k, { ...(rest.get(k) ?? {}), ...rule, date_from: date, date_to: date });
      }
    }
    for (const a of values.availability) {
      for (const date of eachDate(a.date_from, a.date_to)) {
        avail.set(`${a.property_id}|${a.room_type_id}|${date}`, { ...a, date_from: date, date_to: date });
      }
    }
  }
  return { restrictions: compress([...rest.values()], "rate_plan_id"), availability: compress([...avail.values()], "room_type_id") };
}

// Whether the queued saves of an account should leave now: the newest one has
// waited out the hold (nobody is still editing), or the oldest one has waited
// long enough.
export function readyToSend(createdAt: Date[], now: Date): boolean {
  if (!createdAt.length) return false;
  const t = createdAt.map((d) => d.getTime());
  const newest = Math.max(...t);
  const oldest = Math.min(...t);
  return now.getTime() - newest >= HOLD_SECONDS * 1000 || now.getTime() - oldest >= HOLD_CAP_SECONDS * 1000;
}

export type RecentCall = { at: number; kind: AriKind; property: string };

// How long to wait before the next call of this kind for this property, so
// the last minute holds at most 20 ARI calls and at most 10 of this kind for
// this property. 0 = send now.
export function limitWait(recent: RecentCall[], kind: AriKind, property: string, now: number): number {
  const inWindow = recent.filter((c) => c.at > now - 60_000).sort((a, b) => a.at - b.at);
  const same = inWindow.filter((c) => c.kind === kind && c.property === property);
  let wait = 0;
  if (inWindow.length >= ARI_PER_MINUTE) wait = Math.max(wait, inWindow[inWindow.length - ARI_PER_MINUTE].at + 60_000 - now);
  if (same.length >= ARI_PER_PROPERTY_KIND) wait = Math.max(wait, same[same.length - ARI_PER_PROPERTY_KIND].at + 60_000 - now);
  return Math.max(0, wait);
}

// 429 (too many calls), a server error or no answer at all is tried again,
// waiting longer each time; anything else (a wrong value) is not.
export function shouldRetry(status: number, attempt: number): boolean {
  return attempt < RETRIES && (status === 429 || status === 0 || status >= 500);
}

export function backoffMs(status: number, attempt: number): number {
  return (status === 429 ? 10_000 : 2_000) * 2 ** attempt;
}

// The task ids Channex gives back for an accepted ARI call
// ({ data: [{ id, type: "task" }], meta: { warnings } }).
export function taskIds(body: unknown): string[] {
  const data = (body as { data?: unknown } | null)?.data;
  const list = Array.isArray(data) ? data : data ? [data] : [];
  return list
    .filter((d) => d && typeof d === "object" && (d as { type?: unknown }).type === "task")
    .map((d) => (d as { id?: unknown }).id)
    .filter((id): id is string => typeof id === "string");
}

export function warningsOf(body: unknown): unknown[] {
  const w = (body as { meta?: { warnings?: unknown } } | null)?.meta?.warnings;
  return Array.isArray(w) ? w : [];
}

// The nights a booking holds, as inclusive date ranges for the availability
// call: from the arrival to the night before departure (the departure day's
// night is free again). Stretches with no night are left out.
export function stayNights(ranges: { from: string; to: string }[]): { from: string; last: string }[] {
  return ranges.filter((r) => r.to > r.from).map((r) => ({ from: r.from, last: addDays(r.to, -1) }));
}
