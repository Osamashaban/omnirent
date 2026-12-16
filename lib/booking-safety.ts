// Safe bookings (Claude Design v106, BookNewSafe and BookDetailSafe): the
// checks before a manual booking is saved, the booking's stages and the
// actions each stage allows, and the one "needs your attention" list.
// Pure functions only, shared by the server, the screens and the tests.

import { DIRECT, round2 } from "./booking-rules.ts";
export { findClash, type Clash } from "./booking-rules.ts";

// A nightly price more than this far from the unit's rate gets a warning.
export const RATE_WARN = 0.3;

export function farFromRate(price: number, rate: number | null): boolean {
  if (!(price > 0) || !rate || !(rate > 0)) return false;
  return Math.abs(price - rate) / rate > RATE_WARN;
}

// ---------------------------------------------------------------------------
// Fees from the property's taxes and fees (kind "fee", e.g. cleaning), added
// to a manual booking's total. Fees already included in the price aren't
// added again.

export type FeeRow = { name: string; kind: string; logic: string; amount: number; inclusive: boolean };
export type FeeLine = { name: string; amount: number };

export function bookingFees(rows: FeeRow[], nights: number, guests: number, roomTotal: number): FeeLine[] {
  if (nights <= 0) return [];
  const out: FeeLine[] = [];
  for (const r of rows) {
    if (r.kind !== "fee" || r.inclusive || !(r.amount > 0)) continue;
    const a =
      r.logic === "per_night"
        ? r.amount * nights
        : r.logic === "per_guest"
          ? r.amount * guests
          : r.logic === "per_guest_per_night"
            ? r.amount * guests * nights
            : r.logic === "percent"
              ? (roomTotal * r.amount) / 100
              : r.amount;
    out.push({ name: r.name, amount: round2(a) });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Stages: request -> confirmed -> checked in -> checked out, or cancelled, or
// no-show. "Staying now" only after it's confirmed and checked in.

export type LifeStage = "request" | "confirmed" | "in" | "out" | "cancelled" | "noshow";
export const STEPS: LifeStage[] = ["request", "confirmed", "in", "out"];

export function lifeStage(b: { status: "conf" | "pend" | "canc"; checkedInAt: string | null; checkedOutAt: string | null; noShowAt: string | null }): LifeStage {
  if (b.noShowAt) return "noshow";
  if (b.status === "canc") return "cancelled";
  if (b.checkedOutAt) return "out";
  if (b.checkedInAt) return "in";
  return b.status === "pend" ? "request" : "confirmed";
}

export type StageAction = "confirm" | "checkin" | "checkout" | "noshow" | "cancel";

// Only the buttons the stage allows. Manual bookings are confirmed and
// cancelled here; platform bookings on their platform (requests have their
// own answer panel), and a Booking.com no-show is reported to Booking.com.
export function stageActions(stage: LifeStage, platform: string, b: { arrival: string }, today: string): StageAction[] {
  const direct = platform === DIRECT;
  const out: StageAction[] = [];
  if (stage === "request" && direct) out.push("confirm");
  if (stage === "confirmed" && today >= b.arrival) out.push("checkin");
  if (stage === "in") out.push("checkout");
  if (stage === "confirmed" && direct && today >= b.arrival) out.push("noshow");
  if ((stage === "request" || stage === "confirmed") && direct) out.push("cancel");
  return out;
}

export function canStage(action: StageAction, stage: LifeStage, platform: string, b: { arrival: string }, today: string): boolean {
  return stageActions(stage, platform, b, today).includes(action);
}

// ---------------------------------------------------------------------------
// One place for every conflict on a booking, each with its fix.

export type AttentionKind = "confirmToday" | "unpaid" | "overCap" | "dnr" | "conflict" | "farRate";
export type Attention = { kind: AttentionKind; due?: number; guests?: number; cap?: number; reason?: string; rate?: number };

export function attentionFor(
  b: {
    platform: string;
    stage: LifeStage;
    arrival: string;
    adults: number;
    children: number;
    maxGuests: number;
    due: number;
    payState: string;
    conflictReason: string;
    nightlyAvg: number;
    unitRate: number | null;
  },
  ctx: { today: string; guestBlocked: boolean; doubleBooked: boolean },
): Attention[] {
  const out: Attention[] = [];
  if (b.stage === "cancelled" || b.stage === "noshow" || b.stage === "out") return out;
  if (b.stage === "request" && b.arrival <= ctx.today) out.push({ kind: "confirmToday" });
  if ((b.payState === "unpaid" || b.payState === "part") && b.due > 0) out.push({ kind: "unpaid", due: b.due });
  const guests = b.adults + b.children;
  if (b.maxGuests > 0 && guests > b.maxGuests) out.push({ kind: "overCap", guests, cap: b.maxGuests });
  if (ctx.guestBlocked) out.push({ kind: "dnr" });
  if (b.conflictReason && ctx.doubleBooked) out.push({ kind: "conflict", reason: b.conflictReason });
  // Platform bookings are never blocked, only flagged.
  if (b.platform !== DIRECT && farFromRate(b.nightlyAvg, b.unitRate)) out.push({ kind: "farRate", rate: b.unitRate ?? 0 });
  return out;
}
