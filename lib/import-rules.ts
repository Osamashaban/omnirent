// Design v110 (Claude Design Property_Gaps_v110, board ImportBookings):
// "Bookings you already have". Before going live the broker brings in the
// upcoming bookings already on their platforms and looks over each one.
// No database here.

import { clashWith, type Slot } from "./booking-rules.ts";

// Platforms whose upcoming bookings Channex can pull in again on request
// (load_future_reservations). Others are added by hand.
export const PULLABLE = ["abb", "bdc", "exp"] as const;

export type ImportStatus = "ok" | "fixed" | "clash" | "closed" | "unlinked" | "skipped";
export const NEEDS_LOOK: readonly ImportStatus[] = ["clash", "closed", "unlinked"];

export type ImportRow = Slot & { importState: string | null; conflictReason: string };

// Nights of a stay, check-in day included, check-out day not.
export function nightsBetween(arrival: string, departure: string): string[] {
  const out: string[] = [];
  for (let d = new Date(`${arrival}T00:00:00Z`); d.toISOString().slice(0, 10) < departure; d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
    if (out.length > 400) break;
  }
  return out;
}

// What a pulled booking needs, in the order the broker sees it. `all` are
// the broker's other live bookings; `closed` says whether a night of a unit
// type is closed in the calendar (stop sell, blocked, or no units open).
export function importStatus<T extends Slot>(
  b: ImportRow,
  all: readonly T[],
  closed: (unitTypeId: string, night: string) => boolean,
): { status: ImportStatus; clash?: T } {
  if (b.importState === "skipped") return { status: "skipped" };
  if (!b.unitTypeId) return { status: "unlinked" };
  if (b.importState === "fixed" || b.conflictReason) return { status: "fixed" };
  const other = clashWith(b, all.filter((x) => x.id !== b.id && !x.cancelled));
  if (other) return { status: "clash", clash: other };
  const unitTypeId = b.unitTypeId;
  if (nightsBetween(b.arrival, b.departure).some((n) => closed(unitTypeId, n))) return { status: "closed" };
  return { status: "ok" };
}

// The counts in the header and on the Save button.
export function importCounts(statuses: readonly ImportStatus[]): { total: number; ready: number; look: number; skipped: number } {
  return {
    total: statuses.length,
    ready: statuses.filter((s) => s === "ok" || s === "fixed").length,
    look: statuses.filter((s) => NEEDS_LOOK.includes(s)).length,
    skipped: statuses.filter((s) => s === "skipped").length,
  };
}

// Which screen the page shows. Done once the broker saved (or said they have
// no bookings). While a pull runs (up to two minutes, or until bookings come
// in) it shows the spinner.
export type ImportStage = "start" | "pulling" | "review" | "none" | "saved";
export const PULL_WAIT_MS = 2 * 60 * 1000;

export function importStage(o: { confirmedAt: Date | null; pulledAt: Date | null; rows: number; now: Date }): ImportStage {
  if (o.confirmedAt) return "saved";
  if (o.rows > 0) return "review";
  if (!o.pulledAt) return "start";
  return o.now.getTime() - o.pulledAt.getTime() < PULL_WAIT_MS ? "pulling" : "none";
}

// A pull can ask only for connected platforms Channex can pull from.
export function pickPlatforms(asked: unknown, pullable: readonly string[]): string[] {
  if (!Array.isArray(asked)) return [];
  return [...new Set(asked.filter((x): x is string => typeof x === "string" && pullable.includes(x)))];
}
