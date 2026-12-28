// Design v110 (Claude Design Property_Gaps_v110, board UnitNames): a name or
// number, and an optional floor or door, for each identical unit of a unit
// type. Entry i is apartment i + 1 on bookings (ChannelBooking.apt). Hostels:
// one entry per dorm or private room. No database here.

export type UnitName = { n: string; f: string };
export type NameError = "required" | "taken";

export const MAX_NAME = 40;
export const MAX_FLOOR = 60;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

// What is stored (UnitType.unitNames), read safely. Anything that isn't a
// list of { n, f } becomes an empty list.
export function readNames(value: unknown): UnitName[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 500).map((x) => {
    const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
    return { n: text(o.n, MAX_NAME), f: text(o.f, MAX_FLOOR) };
  });
}

// Exactly `count` entries: the stored ones first, default names ("Chalet 3")
// for any the broker hasn't named yet.
export function namesFor(stored: readonly UnitName[], count: number, base: string): UnitName[] {
  return Array.from({ length: Math.max(1, count) }, (_, i) => {
    const s = stored[i];
    return { n: s?.n.trim() ? s.n : `${base} ${i + 1}`, f: s?.f ?? "" };
  });
}

// The name of apartment `apt` (1-based), or the fallback ("Apartment 3")
// when it has none.
export function unitLabel(stored: unknown, apt: number, fallback: (apt: number) => string): string {
  const list = Array.isArray(stored) ? readNames(stored) : [];
  return list[apt - 1]?.n.trim() || fallback(apt);
}

// Names are required and unique within the unit type (ignoring case and
// spaces). Errors are keyed by the entry's index.
export function checkNames(list: readonly UnitName[]): Record<number, NameError> {
  const errors: Record<number, NameError> = {};
  const seen = new Map<string, number>();
  list.forEach((u, i) => {
    const key = u.n.replace(/\s+/g, " ").trim().toLowerCase();
    if (!key) {
      errors[i] = "required";
      return;
    }
    if (seen.has(key)) errors[i] = "taken";
    else seen.set(key, i);
  });
  return errors;
}

// What to store: trimmed, cut to `count` entries.
export function cleanNames(list: readonly UnitName[], count: number): UnitName[] {
  return list.slice(0, Math.max(1, count)).map((u) => ({ n: text(u.n, MAX_NAME), f: text(u.f, MAX_FLOOR) }));
}

// The unit (1-based) an upcoming stay is in on each part of it (two parts
// when the stay is split across apartments).
type Stay = { apt: number; splitApt?: number | null };
export function aptsOf(b: Stay): number[] {
  return b.splitApt ? [b.apt, b.splitApt] : [b.apt];
}

// Lowering the quantity takes away the last units. It is blocked while any
// of them has an upcoming booking: returns the first such unit (1-based) and
// its bookings, or null when the new quantity is fine.
export function lowerBlocked<T extends Stay>(bookings: readonly T[], from: number, to: number): { apt: number; bookings: T[] } | null {
  for (let apt = Math.max(1, to) + 1; apt <= from; apt++) {
    const list = bookings.filter((b) => aptsOf(b).includes(apt));
    if (list.length) return { apt, bookings: list };
  }
  return null;
}

// "Oct 24 → 27", "Oct 30 → Nov 2" (Arabic "24 إلى 27 أكتوبر"): the short
// date range on unit rows.
export function shortRange(arrival: string, departure: string, lang: "ar" | "en"): string {
  const a = new Date(`${arrival}T00:00:00Z`);
  const d = new Date(`${departure}T00:00:00Z`);
  const month = (x: Date) => x.toLocaleDateString(lang === "ar" ? "ar-EG" : "en-US", { month: lang === "ar" ? "long" : "short", timeZone: "UTC" });
  const same = a.getUTCMonth() === d.getUTCMonth() && a.getUTCFullYear() === d.getUTCFullYear();
  const da = a.getUTCDate();
  const dd = d.getUTCDate();
  if (lang === "ar") return same ? `${da} إلى ${dd} ${month(d)}` : `${da} ${month(a)} إلى ${dd} ${month(d)}`;
  return same ? `${month(a)} ${da} → ${dd}` : `${month(a)} ${da} → ${month(d)} ${dd}`;
}

// Several ranges in one line: "Nov 5 → 8, Dec 1 → 4" / "5 إلى 8 نوفمبر، و1 إلى 4 ديسمبر".
export function rangeList(ranges: readonly { arrival: string; departure: string }[], lang: "ar" | "en"): string {
  const parts = ranges.map((r) => shortRange(r.arrival, r.departure, lang));
  return lang === "ar" ? parts.join("، و") : parts.join(", ");
}

// How many names a unit type has: one per identical unit, and for a hostel
// dorm one per dorm (a dorm's `count` is its beds times the dorms, and
// `capacity` the beds in each).
export function nameSlots(u: { kind: string; count: number; capacity?: number | null }): number {
  if (u.kind === "DORM") return Math.max(1, Math.round(u.count / Math.max(1, u.capacity ?? 1)));
  return Math.max(1, u.count);
}

// Which name entry (0-based) apartment `apt` (1-based) uses: a dorm's beds
// share their dorm's name.
export function slotOf(u: { kind: string; capacity?: number | null }, apt: number): number {
  return u.kind === "DORM" ? Math.floor((apt - 1) / Math.max(1, u.capacity ?? 1)) : apt - 1;
}

// The names to show for each of a unit type's apartments (1 to count), as
// plain strings: empty when it has a single unit or none are named. Screens
// fall back to "Apartment 3".
export function aptNamesOf(stored: unknown, u: { kind: string; count: number; capacity?: number | null }): string[] {
  if (nameSlots(u) < 2) return [];
  const names = readNames(stored).slice(0, nameSlots(u)).map((x) => x.n);
  if (!names.some(Boolean)) return [];
  return Array.from({ length: Math.max(1, u.count) }, (_, i) => names[slotOf(u, i + 1)] ?? "");
}

// Apartment `apt` (1-based) on bookings and the calendar: its name, or the
// fallback ("Apartment 3").
export function aptName(names: readonly string[] | undefined, apt: number, fallback: (apt: number) => string): string {
  return names?.[apt - 1]?.trim() || fallback(apt);
}
