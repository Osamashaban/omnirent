// Checks before publishing a property (Claude Design v106, WizReviewChecks):
// warnings the broker can accept with "I meant it", errors that must be
// fixed, and the linked units confirmed once. Publishing waits until every
// open item is fixed or confirmed. Pure functions only, shared by the
// wizard, the server and the tests.

import { parseNumber, pricedUnits, type PropertyForm, type UnitForm } from "./property-rules.ts";

// A non-refundable discount above this needs "I meant it".
export const NR_LIMIT_PCT = 30;

export type ReviewCheckId = "price" | "nr" | "cap" | "max" | "links" | "photos";
export type ReviewKind = "warn" | "error" | "confirm";
export type ReviewCheck = {
  id: ReviewCheckId;
  kind: ReviewKind;
  // Step of the wizard where it is fixed.
  step: number;
  // Values for the message.
  v: Record<string, number>;
};

const cap = (u: UnitForm) => (Number(u.adults) || 0) + (Number(u.children) || 0);

// What the units hold together: the whole apartment or its rooms in "Both"
// mode (whichever is more), otherwise every unit times its count.
export function unitsHold(form: PropertyForm): number {
  if (form.rentMode === "BOTH") return Math.max(cap(form.whole), form.units.reduce((n, u) => n + cap(u), 0));
  return form.units.reduce((n, u) => n + cap(u) * Math.max(1, form.rentMode === "WHOLE" ? Number(u.count) || 1 : 1), 0);
}

// The non-refundable discount as a percent of the standard price.
export function nrPercent(u: UnitForm): number | null {
  if (!u.rate.derived) return null;
  const v = parseNumber(u.rate.adjustValue);
  if (v === null) return null;
  if (u.rate.adjustment === "decrease_amount") {
    const price = parseNumber(u.rate.price);
    return price && price > 0 ? Math.round((v / price) * 100) : null;
  }
  return v;
}

// photoCount: the property's saved photos, when known. With none, a warning
// the broker can accept ("I meant it"), since guests and the platforms expect
// photos.
// hostelHold: guests the Rooms and beds page's rooms hold (hostels), counted
// with the wizard units for the maximum-guests check.
export function reviewChecks(form: PropertyForm, photoCount?: number, hostelHold = 0): ReviewCheck[] {
  const out: ReviewCheck[] = [];
  const both = form.rentMode === "BOTH";
  if (both && form.units.length) {
    const whole = parseNumber(form.whole.rate.price) ?? 0;
    const top = Math.max(...form.units.map((u) => parseNumber(u.rate.price) ?? 0));
    if (whole > 0 && top > 0 && whole < top) out.push({ id: "price", kind: "warn", step: 4, v: { w: whole, r: top } });
  }
  const nr = Math.max(0, ...pricedUnits(form).map(({ unit }) => nrPercent(unit) ?? 0));
  if (nr > NR_LIMIT_PCT) out.push({ id: "nr", kind: "warn", step: 4, v: { p: nr } });
  if (both && form.units.length) {
    const rooms = form.units.reduce((n, u) => n + cap(u), 0);
    if (cap(form.whole) < rooms) out.push({ id: "cap", kind: "warn", step: 3, v: { c: cap(form.whole), r: rooms } });
  }
  const max = parseNumber(form.maxGuests);
  const hold = unitsHold(form) + Math.max(0, hostelHold);
  if (max !== null && max > 0 && hold > 0 && max > hold) out.push({ id: "max", kind: "error", step: 5, v: { m: max, h: hold } });
  if (both && form.units.length) out.push({ id: "links", kind: "confirm", step: 3, v: { n: form.units.length } });
  if (photoCount === 0) out.push({ id: "photos", kind: "warn", step: 7, v: { n: 0 } });
  return out;
}

// Still open: errors always; warnings and the links until confirmed.
export function openChecks(checks: ReviewCheck[], ok: string[]): ReviewCheck[] {
  return checks.filter((c) => c.kind === "error" || !ok.includes(c.id));
}

// Only confirmations that still apply are kept.
export function cleanOk(checks: ReviewCheck[], ok: unknown): string[] {
  if (!Array.isArray(ok)) return [];
  const ids = new Set(checks.filter((c) => c.kind !== "error").map((c) => c.id as string));
  return [...new Set(ok.filter((x): x is string => typeof x === "string" && ids.has(x)))];
}
