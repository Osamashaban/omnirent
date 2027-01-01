// "Price on this platform", Claude Design v111 (ChanPrice): the pure rules.
//
// A platform's price is the Omnirent price, the same or higher or lower by a
// percent (1 to 50) or a fixed amount per night (1 to 5,000 in the
// property's currency). One unit type can have its own value (same kind and
// direction). The adjustment goes to the connection partner as a derived
// option on the platform's mapping, so the broker's prices stay as they are.
//
// A platform can also ask for a longer min stay (2 to 30 nights, longer than
// the general one), and nights can be closed on one platform only. Those two
// need the platform's own rate plan per unit type (see lib/channel-data.ts).

export type PriceMode = "same" | "up" | "down";
export type PriceKind = "pct" | "fixed";
export type PlatformPrice = { mode: PriceMode; kind: PriceKind; pct: number; amount: number };

export const PCT_MAX = 50;
export const AMOUNT_MAX = 5000;
export const MIN_STAY_MAX = 30;

const int = (v: unknown): number | null => {
  const s = typeof v === "number" ? String(v) : typeof v === "string" ? v.trim() : "";
  return /^\d{1,6}$/.test(s) ? Number(s) : null;
};

export function valueOk(kind: PriceKind, v: number | null): v is number {
  return v !== null && v >= 1 && v <= (kind === "fixed" ? AMOUNT_MAX : PCT_MAX);
}

// The value the platform setting uses.
export function baseValue(p: PlatformPrice): number {
  return p.kind === "fixed" ? p.amount : p.pct;
}

// Channex derived option for one unit type on the platform; null = same price.
export function derivedFor(p: PlatformPrice, typeValue: number | null = null): { rate: [string, string][] } | null {
  if (p.mode === "same") return null;
  const v = typeValue ?? baseValue(p);
  if (!valueOk(p.kind, v)) return null;
  const rule = `${p.mode === "up" ? "increase" : "decrease"}_by_${p.kind === "fixed" ? "amount" : "percent"}`;
  return { rate: [[rule, String(v)]] };
}

// What the guest sees on the platform for a night at `base` (before the
// platform's own taxes and fees). Never below zero.
export function guestPrice(base: number, p: PlatformPrice, typeValue: number | null = null): number {
  if (p.mode === "same") return base;
  const v = typeValue ?? baseValue(p);
  if (!valueOk(p.kind, v)) return base;
  const sign = p.mode === "up" ? 1 : -1;
  const out = p.kind === "fixed" ? base + sign * v : base * (1 + (sign * v) / 100);
  return Math.max(0, Math.round(out));
}

// A platform min stay is only worth asking for when it's longer than the
// general one; 0 means none.
export function minStayOk(v: number, general: number): boolean {
  return v === 0 || (v >= 2 && v > general && v <= MIN_STAY_MAX);
}

export type PriceErrors = { value?: true; types?: string[]; minStay?: true };
export type PriceInput = { price: PlatformPrice; types: Record<string, number | null>; minStay: number };

// What the dialog sends, checked. `general` is the longest general min stay
// of the broker's unit types that aren't overridden (the dialog shows it).
export function readPriceInput(raw: unknown, typeIds: readonly string[], general: number): { ok: true; input: PriceInput } | { ok: false; errors: PriceErrors } {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const errors: PriceErrors = {};
  const mode: PriceMode = r.mode === "up" || r.mode === "down" ? r.mode : "same";
  const kind: PriceKind = r.kind === "fixed" ? "fixed" : "pct";
  const value = int(r.value);
  if (mode !== "same" && !valueOk(kind, value)) errors.value = true;
  const types: Record<string, number | null> = {};
  const given = (r.types && typeof r.types === "object" ? r.types : {}) as Record<string, unknown>;
  for (const id of typeIds) {
    const raw = given[id];
    if (raw === undefined || raw === null || raw === "") continue;
    const v = int(raw);
    if (mode === "same" || !valueOk(kind, v)) (errors.types ??= []).push(id);
    else types[id] = v;
  }
  const ms = r.minStay === undefined || r.minStay === null || r.minStay === "" ? 0 : int(r.minStay);
  if (ms === null || !minStayOk(ms, general)) errors.minStay = true;
  if (errors.value || errors.types || errors.minStay) return { ok: false, errors };
  const v = mode === "same" ? 0 : (value as number);
  return {
    ok: true,
    input: { price: { mode, kind, pct: kind === "pct" ? v : 0, amount: kind === "fixed" ? v : 0 }, types, minStay: ms as number },
  };
}

// ---------------------------------------------------------------------------
// Closing nights on some platforms only (Calendar › "Close on Airbnb only")

export type CloseErrors = { none?: true; all?: true };

// At least one platform, and not every connected one (that's "Close dates").
export function checkClosePick(picked: readonly string[], connected: readonly string[]): CloseErrors | null {
  const set = new Set(picked.filter((p) => connected.includes(p)));
  if (!set.size) return { none: true };
  if (connected.length > 1 && set.size >= connected.length) return { all: true };
  return null;
}

// The platform's own rate plan is needed when it has its own min stay or
// closed nights; otherwise the shared one is used.
export function needsOwnPlans(minStay: number, closedNights: number): boolean {
  return minStay > 0 || closedNights > 0;
}

// The restriction values of a platform's own rate plan for one night: the
// general ones, with the longer min stay and the platform's own closing.
export function ownNight(general: { minStay: number; stop: boolean }, platformMinStay: number, closed: boolean): { min_stay_arrival: number; stop_sell: boolean } {
  return { min_stay_arrival: Math.max(general.minStay, platformMinStay || 0), stop_sell: general.stop || closed };
}
