// Ops › Listing cost (Claude Design CostList, v106): what Channex charges
// Omnirent each month. Pure rules, no database; lib/listing-cost-data.ts
// reads the properties and calls these.
//
// Prices are the ones the design's footnote states:
//   - $0.50 per rental unit, with 10 rates per unit included
//   - $7 per hotel or hostel (20 room types and 200 rates included)
//   - extra rates $0.10 each, extras up to $21 per listing
//   - a fixed $130 platform fee for all of Omnirent
// Only properties with at least one connected channel are billed.

import type { Billing } from "./channex-catalog.ts";
import type { ListingCostDict } from "./listing-cost-i18n.ts";

export const UNIT_PRICE = 0.5;
export const PROPERTY_PRICE = 7;
export const RATES_PER_UNIT = 10;
export const PROPERTY_RATES = 200;
export const EXTRA_RATE_PRICE = 0.1;
export const EXTRAS_CAP = 21;
export const PLATFORM_FEE = 130;

const cents = (n: number) => Math.round(n * 100) / 100;

export type CostInput = { billing: Billing; units: number; rates: number };

// Rates included before extras start.
export function includedRates(c: Pick<CostInput, "billing" | "units">): number {
  return c.billing === "property" ? PROPERTY_RATES : Math.max(c.units, 0) * RATES_PER_UNIT;
}

export function extraRates(c: CostInput): number {
  return Math.max(0, c.rates - includedRates(c));
}

// Monthly cost of one listing if it is billed, in dollars.
export function listingCost(c: CostInput): number {
  const base = c.billing === "property" ? PROPERTY_PRICE : Math.max(c.units, 0) * UNIT_PRICE;
  const extras = Math.min(EXTRAS_CAP, extraRates(c) * EXTRA_RATE_PRICE);
  return cents(base + extras);
}

export function money(n: number): string {
  return `$${n.toFixed(2)}`;
}

// Kinds sold as rental units on per-unit billing. Hostel kinds (DORM,
// PRIVATE) are always on a hotel-type property, billed per property.
export type UnitKind = "UNIT" | "ROOM" | "WHOLE" | "DORM" | "PRIVATE";

export function rentalUnits(units: { kind: UnitKind; count: number }[]): number {
  return units.filter((u) => u.kind === "UNIT" || u.kind === "ROOM" || u.kind === "WHOLE").reduce((a, u) => a + Math.max(u.count, 0), 0);
}

// Billed = at least one connected channel at the end of the month: a unit
// linked to a platform listing, or a platform connected for the property.
export function isBilled(p: { draft: boolean; links: number; connections: number }): boolean {
  return !p.draft && p.links + p.connections > 0;
}

// The months the picker offers: this month and the one before, as "YYYY-MM".
export function monthOptions(now: Date): string[] {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const prev = new Date(Date.UTC(y, m - 1, 1));
  return [key(new Date(Date.UTC(y, m, 1))), key(prev)];
}

function key(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

// A "YYYY-MM" from the address bar, or this month when it is missing or not
// one of the picker's months.
export function pickMonth(value: string | undefined, now: Date): string {
  const options = monthOptions(now);
  return value && options.includes(value) ? value : options[0];
}

// The moment the month is counted at: its last instant, or now for the
// current month.
export function countedAt(month: string, now: Date): Date {
  const [y, m] = month.split("-").map(Number);
  const end = new Date(Date.UTC(y, m, 1) - 1);
  return end < now ? end : now;
}

export type CostRow = {
  id: string;
  name: string;
  type: string;
  channexType: string;
  billing: Billing;
  setup: string;
  units: string;
  rates: number | null;
  cost: number;
  wouldCost: number;
  extra: number;
  billed: boolean;
  draft: boolean;
};

export function totals(rows: CostRow[]) {
  const billed = rows.filter((r) => r.billed);
  const listings = cents(billed.reduce((a, r) => a + r.cost, 0));
  return {
    listings,
    total: cents(listings + PLATFORM_FEE),
    billedCount: billed.length,
    notBilledCount: rows.length - billed.length,
    billedUnits: billed.filter((r) => r.billing === "unit").reduce((a, r) => a + (parseInt(r.units, 10) || 0), 0),
    billedProperties: billed.filter((r) => r.billing === "property").length,
  };
}

// CSV for "Export CSV". Values that start with = + - @ are prefixed with ' so
// a spreadsheet does not run them as formulas.
export function toCsv(header: string[], lines: (string | number)[][]): string {
  const cell = (v: string | number) => {
    let s = String(v);
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [header, ...lines].map((l) => l.map(cell).join(",")).join("\r\n") + "\r\n";
}

// The small grey line under a row's monthly cost.
export function costNote(r: CostRow, t: ListingCostDict): { text: string; warn: boolean } {
  if (r.draft) return { text: t.draft, warn: false };
  if (!r.billed) return { text: t.startsAt(money(r.wouldCost)), warn: false };
  if (r.extra > 0) {
    const over = includedRates({ billing: r.billing, units: parseInt(r.units, 10) || 0 });
    return { text: t.overRates(money(Math.min(EXTRAS_CAP, r.extra * EXTRA_RATE_PRICE)), r.extra, over), warn: true };
  }
  return { text: "", warn: false };
}

export function setupText(
  rentMode: string,
  units: { kind: UnitKind; count: number }[],
  billing: "unit" | "property",
  t: ListingCostDict,
): string {
  if (billing === "property") return t.roomTypes(units.length);
  const rooms = units.filter((u) => u.kind === "ROOM").reduce((a, u) => a + u.count, 0);
  const whole = units.filter((u) => u.kind === "UNIT" || u.kind === "WHOLE");
  if (rentMode === "BOTH" || (whole.length > 0 && rooms > 0)) return t.wholeAndRooms(rooms);
  if (rooms > 0) return t.roomsOnly(rooms);
  const total = whole.reduce((a, u) => a + u.count, 0);
  if (whole.length <= 1 && total <= 1) return t.wholeUnit;
  return t.typesAndUnits(whole.length, total);
}
