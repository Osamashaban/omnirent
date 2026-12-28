// The hostel Rooms and beds page (Claude Design App_Hostel_Rooms, v95):
// checking the form, and turning stored rooms into what the page shows. No
// database here, so tests can check it directly.
//
// A dorm is stored as a unit type of kind DORM with `capacity` beds in each
// dorm and `count` = beds sold each night (beds x dorms): the calendar,
// bookings and Channex availability all count beds. A private room is kind
// PRIVATE, `adults` = guests it sleeps and `count` = identical rooms.

import { namesFor, readNames, type UnitName } from "./unit-names.ts";
import { ROOMS_DICTS, type RoomsDict, type RoomsLang } from "./rooms-i18n.ts";
import { formatMoney, currencyLabel } from "./property-rules.ts";

// Channex includes up to 20 room types for hotel-type properties.
export const MAX_ROOM_TYPES = 20;
export const MAX_BEDS = 18;
export const MAX_QTY = 50;
// Hostelworld accepts smaller dorms only with its support's approval.
export const SMALL_DORM = 4;

export type RoomKind = "dorm" | "private";

export type RoomForm = { kind: RoomKind; name: string; beds: string; qty: string; price: string };
export type RoomErrors = Partial<Record<"name" | "beds" | "qty" | "price", string>>;
export type CleanRoom = { kind: RoomKind; name: string; beds: number; qty: number; price: number };

export function fill(s: string, o: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (o[k] !== undefined ? String(o[k]) : m));
}

export const num = (n: number) => new Intl.NumberFormat("en-US").format(n);

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Reads the form as sent (any values), so a server action can't be given
// something the page wouldn't send.
export function readRoomForm(value: unknown): RoomForm | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (v.kind !== "dorm" && v.kind !== "private") return null;
  for (const k of ["name", "beds", "qty", "price"]) if (typeof v[k] !== "string" || (v[k] as string).length > 120) return null;
  return { kind: v.kind, name: v.name as string, beds: v.beds as string, qty: v.qty as string, price: v.price as string };
}

// The same checks as the design. `others` are the names of the property's
// other room types (not the one being edited).
export function checkRoom(f: RoomForm, others: readonly string[], t: RoomsDict): { errors: RoomErrors; room: CleanRoom | null } {
  const e: RoomErrors = {};
  const beds = Number(f.beds.trim());
  const qty = Number(f.qty.trim());
  const price = Number(f.price.trim());
  const name = f.name.trim().replace(/\s+/g, " ");
  if (!name) e.name = t.errName;
  else if (name.length > 80) e.name = t.errName;
  else if (others.some((o) => sameName(o, name))) e.name = t.errNameTaken;
  if (!/^\d+$/.test(f.beds.trim()) || beds < 1 || beds > MAX_BEDS) e.beds = f.kind === "dorm" ? t.errBedsDorm : t.errBedsPriv;
  if (!/^\d+$/.test(f.qty.trim()) || qty < 1 || qty > MAX_QTY) e.qty = t.errQty;
  if (!/^\d+(\.\d{1,2})?$/.test(f.price.trim()) || price <= 0 || price > 9_999_999) e.price = t.errPrice;
  if (Object.keys(e).length) return { errors: e, room: null };
  return { errors: e, room: { kind: f.kind, name, beds, qty, price } };
}

// What is stored for a room: the unit type's fields.
export function unitFields(r: CleanRoom) {
  return r.kind === "dorm"
    ? { kind: "DORM" as const, name: r.name, capacity: r.beds, count: r.beds * r.qty, adults: 1, children: 0, infants: 0, beds: r.beds }
    : { kind: "PRIVATE" as const, name: r.name, capacity: null, count: r.qty, adults: r.beds, children: 0, infants: 0, beds: r.beds };
}

// How many guests the standard rate's price covers: one bed in a dorm, the
// full room for a private room (Hostelworld sells private rooms at full
// occupancy only).
export function rateGuests(r: CleanRoom): number {
  return r.kind === "dorm" ? 1 : r.beds;
}

export type StoredRoom = {
  id: string;
  kind: string; // "DORM" | "PRIVATE"
  name: string;
  capacity: number | null;
  count: number;
  adults: number;
  price: number;
  upcoming: number;
  // Design v110: a name for each identical dorm or room (UnitType.unitNames).
  unitNames?: unknown;
  // Matched rooms on the platforms, if any.
  hw: { name: string; beds: number | null } | null;
  bdc: { name: string } | null;
};

// Beds in each dorm (or guests a private room sleeps), and how many
// identical dorms or rooms.
export function sizeOf(r: Pick<StoredRoom, "kind" | "capacity" | "count" | "adults">): { beds: number; qty: number } {
  if (r.kind === "DORM") {
    const beds = Math.max(1, r.capacity ?? 1);
    return { beds, qty: Math.max(1, Math.round(r.count / beds)) };
  }
  return { beds: r.adults, qty: r.count };
}

export function hwMismatch(r: StoredRoom): boolean {
  if (!r.hw || r.hw.beds === null) return false;
  return r.hw.beds !== sizeOf(r).beds;
}

export function roomsText(q: number, t: RoomsDict): string {
  return q === 1 ? t.room1 : fill(t.roomsN, { q: num(q) });
}

export type RoomRow = {
  id: string;
  kind: RoomKind;
  name: string;
  kindLbl: string;
  size: string;
  qty: string;
  sells: string;
  price: string;
  per: string;
  hwTxt: string;
  hwState: "ok" | "mismatch" | "none";
  bdcTxt: string;
  bdcState: "ok" | "none";
  upcoming: number;
  // Design v110: one name per identical dorm or room (defaults filled in),
  // empty when there is only one.
  names: UnitName[];
  form: RoomForm;
  hwNote: HwNote | null;
};

// The matched Hostelworld room, shown read-only in the form.
export type HwNote = { name: string; beds: number | null; mismatch: boolean };

export type RoomsSummary = { dormBeds: number; privRooms: number; types: number; mismatched: number; full: boolean };

export function roomRows(rooms: readonly StoredRoom[], currency: string, lang: RoomsLang): RoomRow[] {
  const t = ROOMS_DICTS[lang];
  return rooms.map((r) => {
    const dorm = r.kind === "DORM";
    const { beds, qty } = sizeOf(r);
    const mism = hwMismatch(r);
    return {
      id: r.id,
      kind: dorm ? "dorm" : "private",
      name: r.name,
      kindLbl: dorm ? t.dorm : t.priv,
      size: fill(dorm ? t.bedsN : t.sleepsN, { n: num(beds) }),
      qty: roomsText(qty, t),
      sells: dorm ? fill(t.bedsN, { n: num(beds * qty) }) : roomsText(qty, t),
      price: formatMoney(r.price, currency, lang),
      per: dorm ? t.perBed : fill(t.perRoom, { n: num(beds) }),
      hwTxt: r.hw ? (mism ? fill(t.mismatch, { n: num(r.hw.beds ?? 0) }) : r.hw.name) : t.notMatched,
      hwState: r.hw ? (mism ? "mismatch" : "ok") : "none",
      bdcTxt: r.bdc ? r.bdc.name : t.notMatched,
      bdcState: r.bdc ? "ok" : "none",
      upcoming: r.upcoming,
      names: qty > 1 ? namesFor(readNames(r.unitNames), qty, dorm ? t.dormBase : t.roomBase) : [],
      form: { kind: dorm ? "dorm" : "private", name: r.name, beds: String(beds), qty: String(qty), price: String(r.price) },
      hwNote: r.hw ? { ...r.hw, mismatch: mism } : null,
    };
  });
}

export function summary(rooms: readonly StoredRoom[]): RoomsSummary {
  let dormBeds = 0;
  let privRooms = 0;
  for (const r of rooms) {
    if (r.kind === "DORM") dormBeds += r.count;
    else privRooms += r.count;
  }
  return { dormBeds, privRooms, types: rooms.length, mismatched: rooms.filter(hwMismatch).length, full: rooms.length >= MAX_ROOM_TYPES };
}

// The form's live texts.
export function formTexts(f: RoomForm, currency: string, lang: RoomsLang, hw: HwNote | null) {
  const t = ROOMS_DICTS[lang];
  const dorm = f.kind === "dorm";
  const b = /^\d+$/.test(f.beds.trim()) ? Number(f.beds) : 0;
  const q = /^\d+$/.test(f.qty.trim()) ? Number(f.qty) : 0;
  const c = currencyLabel(currency, lang);
  const sells =
    b > 0 && q > 0
      ? dorm
        ? fill(t.sellsDorm, { n: num(b * q), b: num(b), q: roomsText(q, t) })
        : fill(t.sellsPriv, { q: roomsText(q, t), b: num(b) })
      : null;
  let hwNote = t.hwNoteNew;
  if (hw) {
    // As on the design: the warning shows while a mismatched room's beds
    // still differ from Hostelworld.
    const mism = hw.mismatch && hw.beds !== b;
    hwNote = fill(mism ? t.hwNoteMismatch : t.hwNoteMatched, { t: hw.name, n: num(hw.beds ?? b) });
  }
  return {
    bedsLbl: dorm ? t.bedsDorm : t.bedsPriv,
    qtyLbl: dorm ? t.qtyDorm : t.qtyPriv,
    priceLbl: dorm ? fill(t.priceDorm, { c }) : fill(t.pricePriv, { n: num(b), c }),
    priceHint: dorm ? t.hintDorm : t.hintPriv,
    sells,
    smallDorm: dorm && b > 0 && b < SMALL_DORM,
    hwNote,
  };
}

// ---------------------------------------------------------------------------
// Held rooms: a hostel room whose bed count differs from its matched
// Hostelworld room gets no prices or availability until the numbers match.
// Closing values (stop sell, availability 0) still go, so a held room can
// always be taken off sale.

export function opensSale(v: { availability?: number; stop_sell?: boolean; rate?: string; min_stay_arrival?: number }): boolean {
  if ("availability" in v) return (v.availability ?? 0) > 0;
  return v.stop_sell !== true;
}

export function withoutHeld<T extends { room_type_id?: string; rate_plan_id?: string; availability?: number; stop_sell?: boolean }>(
  values: readonly T[],
  held: { rooms: ReadonlySet<string>; rates: ReadonlySet<string> },
): T[] {
  return values.filter((v) => {
    const isHeld = (v.room_type_id && held.rooms.has(v.room_type_id)) || (v.rate_plan_id && held.rates.has(v.rate_plan_id));
    return !isHeld || !opensSale(v);
  });
}
