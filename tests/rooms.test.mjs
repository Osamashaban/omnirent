// Hostel Rooms and beds page (Claude Design App_Hostel_Rooms, v95): the form
// checks, what is stored for dorms and private rooms, the table texts in both
// languages, the totals, the Hostelworld bed-count hold, what is sent to the
// connection partner, the Home step 2 change, and that every action checks
// the signed-in broker.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  MAX_ROOM_TYPES,
  checkRoom,
  formTexts,
  hwMismatch,
  rateGuests,
  readRoomForm,
  roomRows,
  sizeOf,
  summary,
  unitFields,
  withoutHeld,
} from "../lib/rooms-rules.ts";
import { ROOMS_DICTS } from "../lib/rooms-i18n.ts";
import { roomTypePayload, standardRatePayload, policyPayload } from "../lib/channex-payload.ts";
import { stages } from "../lib/home-rules.ts";
import { HOME_DICTS } from "../lib/home-i18n.ts";
import { unitTotal, isHostelKind } from "../lib/property-rules.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(root + p, "utf8");
const en = ROOMS_DICTS.en;
const ar = ROOMS_DICTS.ar;

const form = (o = {}) => ({ kind: "dorm", name: "8-bed mixed dorm", beds: "8", qty: "2", price: "450", ...o });

// ---------------------------------------------------------------------------
// The form

test("a valid dorm and a valid private room pass", () => {
  assert.deepEqual(checkRoom(form(), [], en), { errors: {}, room: { kind: "dorm", name: "8-bed mixed dorm", beds: 8, qty: 2, price: 450 } });
  const p = checkRoom(form({ kind: "private", name: "Private double room", beds: "2", qty: "3", price: "1400.50" }), [], en);
  assert.deepEqual(p.room, { kind: "private", name: "Private double room", beds: 2, qty: 3, price: 1400.5 });
});

test("the name is required and unique, ignoring case and spaces", () => {
  assert.equal(checkRoom(form({ name: "   " }), [], en).errors.name, en.errName);
  assert.equal(checkRoom(form({ name: " 8-BED mixed dorm " }), ["8-bed mixed dorm"], en).errors.name, en.errNameTaken);
  assert.equal(checkRoom(form(), ["Private twin room"], en).errors.name, undefined);
  assert.equal(checkRoom(form({ name: "x".repeat(81) }), [], en).errors.name, en.errName);
});

test("beds and guests are whole numbers from 1 to 18, with the right words", () => {
  for (const bad of ["0", "19", "2.5", "-1", "", "abc", "1e1"]) {
    assert.equal(checkRoom(form({ beds: bad }), [], en).errors.beds, en.errBedsDorm, bad);
    assert.equal(checkRoom(form({ kind: "private", beds: bad }), [], en).errors.beds, en.errBedsPriv, bad);
  }
  for (const ok of ["1", "18", " 6 "]) assert.equal(checkRoom(form({ beds: ok }), [], en).errors.beds, undefined, ok);
});

test("how many is a whole number from 1 to 50", () => {
  for (const bad of ["0", "51", "1.5", ""]) assert.equal(checkRoom(form({ qty: bad }), [], en).errors.qty, en.errQty, bad);
  assert.equal(checkRoom(form({ qty: "50" }), [], en).errors.qty, undefined);
});

test("the price must be above zero, with at most 2 decimals", () => {
  for (const bad of ["0", "0.00", "-5", "", "12.345", "abc"]) assert.equal(checkRoom(form({ price: bad }), [], en).errors.price, en.errPrice, bad);
  for (const ok of ["1", "450", "99.99"]) assert.equal(checkRoom(form({ price: ok }), [], en).errors.price, undefined, ok);
});

test("errors come in Arabic too", () => {
  const e = checkRoom(form({ name: "", beds: "0", qty: "0", price: "0" }), [], ar).errors;
  assert.deepEqual(e, { name: ar.errName, beds: ar.errBedsDorm, qty: ar.errQty, price: ar.errPrice });
});

test("the server only accepts a form of the expected shape", () => {
  assert.deepEqual(readRoomForm(form()), form());
  assert.equal(readRoomForm(null), null);
  assert.equal(readRoomForm(form({ kind: "suite" })), null);
  assert.equal(readRoomForm(form({ beds: 8 })), null);
  assert.equal(readRoomForm(form({ name: "x".repeat(200) })), null);
  assert.equal(readRoomForm({ kind: "dorm" }), null);
});

// ---------------------------------------------------------------------------
// What is stored

test("a dorm stores its beds per dorm and sells beds x dorms each night", () => {
  const f = unitFields({ kind: "dorm", name: "Dorm", beds: 8, qty: 2, price: 450 });
  assert.equal(f.kind, "DORM");
  assert.equal(f.capacity, 8);
  assert.equal(f.count, 16);
  assert.equal(f.adults, 1);
  assert.equal(rateGuests({ kind: "dorm", name: "", beds: 8, qty: 2, price: 1 }), 1);
  assert.deepEqual(sizeOf({ kind: "DORM", capacity: 8, count: 16, adults: 1 }), { beds: 8, qty: 2 });
});

test("a private room stores the guests it sleeps and its identical rooms; its price covers all of them", () => {
  const f = unitFields({ kind: "private", name: "Double", beds: 2, qty: 3, price: 1400 });
  assert.equal(f.kind, "PRIVATE");
  assert.equal(f.capacity, null);
  assert.equal(f.count, 3);
  assert.equal(f.adults, 2);
  assert.equal(rateGuests({ kind: "private", name: "", beds: 2, qty: 3, price: 1 }), 2);
  assert.deepEqual(sizeOf({ kind: "PRIVATE", capacity: null, count: 3, adults: 2 }), { beds: 2, qty: 3 });
});

test("hostel rooms add to the property's unit total and are kept out of the wizard", () => {
  assert.equal(unitTotal([{ kind: "DORM", count: 16 }, { kind: "PRIVATE", count: 3 }]), 19);
  assert.ok(isHostelKind("DORM") && isHostelKind("PRIVATE") && !isHostelKind("ROOM"));
  const action = read("app/actions/properties.ts");
  assert.match(action, /kind: \{ notIn: \["DORM", "PRIVATE"\] \}/, "the wizard never deletes hostel rooms");
  assert.match(read("lib/property-rules.ts"), /!isHostelKind\(u\.kind\)\)\.map\(\(u\) => unitToForm/);
});

// ---------------------------------------------------------------------------
// The table

const stored = [
  { id: "r1", kind: "DORM", name: "8-bed mixed dorm", capacity: 8, count: 16, adults: 1, price: 450, upcoming: 14, hw: { name: "Mixed Dorm", beds: 8 }, bdc: { name: "Bed in 8-bed dormitory" } },
  { id: "r3", kind: "DORM", name: "4-bed dorm", capacity: 4, count: 4, adults: 1, price: 550, upcoming: 0, hw: { name: "Mixed Dorm", beds: 6 }, bdc: null },
  { id: "r4", kind: "PRIVATE", name: "Private double room", capacity: null, count: 3, adults: 2, price: 1400, upcoming: 6, hw: { name: "Dbl Private", beds: 2 }, bdc: { name: "Double room" } },
  { id: "r5", kind: "PRIVATE", name: "Private twin room", capacity: null, count: 1, adults: 2, price: 1300, upcoming: 0, hw: null, bdc: null },
];

test("rows read as on the design, in English", () => {
  const [d, small, p, twin] = roomRows(stored, "EGP", "en");
  assert.deepEqual(
    { kindLbl: d.kindLbl, size: d.size, qty: d.qty, sells: d.sells, price: d.price, per: d.per, hwTxt: d.hwTxt, hwState: d.hwState, bdcTxt: d.bdcTxt },
    { kindLbl: "Dorm", size: "8 beds", qty: "2 rooms", sells: "16 beds", price: "EGP 450", per: "per bed per night", hwTxt: "Mixed Dorm", hwState: "ok", bdcTxt: "Bed in 8-bed dormitory" },
  );
  assert.equal(small.qty, "1 room");
  assert.equal(small.hwTxt, "Mismatch: 6 beds on Hostelworld");
  assert.equal(small.hwState, "mismatch");
  assert.equal(small.bdcTxt, "Not matched");
  assert.deepEqual([p.size, p.qty, p.sells, p.per], ["Sleeps 2", "3 rooms", "3 rooms", "per room per night (2 guests)"]);
  assert.equal(twin.hwTxt, "Not matched");
  assert.equal(twin.hwState, "none");
  assert.deepEqual(d.form, { kind: "dorm", name: "8-bed mixed dorm", beds: "8", qty: "2", price: "450" });
});

test("rows read as on the design, in Arabic", () => {
  const [d, , p] = roomRows(stored, "EGP", "ar");
  assert.deepEqual([d.kindLbl, d.size, d.qty, d.sells, d.price, d.per], ["غرفة مشتركة", "8 أسرّة", "2 غرف", "16 أسرّة", "450 ج.م", "للسرير في الليلة"]);
  assert.deepEqual([p.kindLbl, p.size, p.per], ["غرفة خاصة", "ينام 2", "للغرفة في الليلة (2 ضيوف)"]);
});

test("the totals: dorm beds, private rooms, room types of 20, and the 20 limit", () => {
  assert.deepEqual(summary(stored), { dormBeds: 20, privRooms: 4, types: 4, mismatched: 1, full: false });
  const many = Array.from({ length: MAX_ROOM_TYPES }, (_, i) => ({ ...stored[3], id: `x${i}` }));
  assert.equal(summary(many).full, true);
  assert.equal(MAX_ROOM_TYPES, 20);
});

test("a mismatch is only where the matched Hostelworld room has a different bed count", () => {
  assert.equal(hwMismatch(stored[0]), false);
  assert.equal(hwMismatch(stored[1]), true);
  assert.equal(hwMismatch(stored[3]), false);
  assert.equal(hwMismatch({ ...stored[0], hw: { name: "Mixed Dorm", beds: null } }), false);
});

// ---------------------------------------------------------------------------
// The form's live texts

test("the form shows beds sold, labels and hints for each type", () => {
  const d = formTexts(form(), "EGP", "en", null);
  assert.equal(d.sells, "You’ll sell 16 beds a night (8 beds × 2 rooms).");
  assert.equal(d.priceLbl, "Base price per bed per night (EGP)");
  assert.equal(d.bedsLbl, "Beds in each dorm");
  assert.equal(d.smallDorm, false);
  assert.equal(d.hwNote, en.hwNoteNew);
  const p = formTexts(form({ kind: "private", beds: "2", qty: "1" }), "EGP", "en", null);
  assert.equal(p.sells, "You’ll sell 1 room a night, each for 2 guests.");
  assert.equal(p.priceLbl, "Base price per room per night, for 2 guests (EGP)");
  assert.equal(p.priceHint, en.hintPriv);
  assert.equal(formTexts(form({ beds: "" }), "EGP", "en", null).sells, null);
  assert.equal(formTexts(form({ beds: "3" }), "EGP", "en", null).smallDorm, true);
  assert.equal(formTexts(form({ kind: "private", beds: "2" }), "EGP", "en", null).smallDorm, false);
  assert.equal(formTexts(form(), "EGP", "ar", null).priceLbl, "السعر الأساسي للسرير في الليلة (ج.م)");
});

test("editing a matched room shows Hostelworld's room, and the warning until the beds match", () => {
  const ok = formTexts(form(), "EGP", "en", { name: "Mixed Dorm", beds: 8, mismatch: false });
  assert.equal(ok.hwNote, "On Hostelworld: “Mixed Dorm”, 8 beds. Who can stay (mixed, women or men) is set on Hostelworld.");
  const bad = formTexts(form({ beds: "4" }), "EGP", "en", { name: "Mixed Dorm", beds: 6, mismatch: true });
  assert.equal(bad.hwNote, "On Hostelworld this room is “Mixed Dorm” with 6 beds. Set 6 here, or change it on Hostelworld first, or the match is refused.");
  const fixed = formTexts(form({ beds: "6" }), "EGP", "en", { name: "Mixed Dorm", beds: 6, mismatch: true });
  assert.match(fixed.hwNote, /^On Hostelworld: “Mixed Dorm”, 6 beds\./);
});

// ---------------------------------------------------------------------------
// Held rooms and what is sent

test("a held room gets no prices or open availability, but can still be closed", () => {
  const held = { rooms: new Set(["rt-held"]), rates: new Set(["rp-held"]) };
  const avail = [
    { property_id: "p", room_type_id: "rt-held", date: "2027-01-01", availability: 4 },
    { property_id: "p", room_type_id: "rt-held", date: "2027-01-02", availability: 0 },
    { property_id: "p", room_type_id: "rt-ok", date: "2027-01-01", availability: 4 },
  ];
  assert.deepEqual(withoutHeld(avail, held).map((v) => `${v.room_type_id}:${v.availability}`), ["rt-held:0", "rt-ok:4"]);
  const rest = [
    { property_id: "p", rate_plan_id: "rp-held", date: "2027-01-01", rate: "450.00" },
    { property_id: "p", rate_plan_id: "rp-held", date: "2027-01-01", stop_sell: true },
    { property_id: "p", rate_plan_id: "rp-ok", date: "2027-01-01", rate: "500.00" },
  ];
  assert.deepEqual(withoutHeld(rest, held).map((v) => `${v.rate_plan_id}:${v.stop_sell ?? v.rate}`), ["rp-held:true", "rp-ok:500.00"]);
  const ari = read("lib/channex-ari.ts");
  assert.match(ari, /withoutHeld\(values, held\)[\s\S]*withoutHeld\(values, held\)/, "both kinds of values are filtered");
});

test("a dorm is sent as a dorm room type with its rooms and beds per room, a private room as a room", () => {
  const dorm = { id: "u1", channexId: null, name: " 8-bed dorm ", count: 16, adults: 1, children: 0, infants: 0, kind: "DORM", capacity: 8, rates: [] };
  assert.deepEqual(roomTypePayload(dorm, "chx"), {
    property_id: "chx",
    title: "8-bed dorm",
    count_of_rooms: 2, // v101: dorm rooms (16 beds, 8 in each room), not beds
    occ_adults: 1,
    occ_children: 0,
    occ_infants: 0,
    default_occupancy: 1,
    room_kind: "dorm",
    capacity: 8,
  });
  const priv = { id: "u2", channexId: null, name: "Double", count: 3, adults: 2, children: 0, infants: 0, kind: "PRIVATE", capacity: null, rates: [] };
  assert.equal(roomTypePayload(priv, "chx").room_kind, "room");
  assert.equal(roomTypePayload(priv, "chx").count_of_rooms, 3);
  const rate = { id: "r", channexId: null, name: "Standard rate", price: 1400, guests: 2, childFee: 0, infantFee: 0, meals: "none", minStay: 1, maxStay: 0, closedToArrival: [], parentId: null, adjustment: null, adjustValue: null };
  assert.equal(standardRatePayload(rate, priv, { propertyId: "chx", roomTypeId: "rt" }, "EGP").options[0].occupancy, 2, "private rooms are priced for the full room");
  assert.equal(standardRatePayload({ ...rate, guests: 1, price: 450 }, dorm, { propertyId: "chx", roomTypeId: "rt" }, "EGP").options[0].occupancy, 1, "dorms are priced per bed");
});

test("a dorm's beds count once each towards how many guests the property sleeps", () => {
  const dorm = { id: "u1", channexId: null, name: "Dorm", count: 16, adults: 1, children: 0, infants: 0, kind: "DORM", capacity: 8, rates: [] };
  const priv = { id: "u2", channexId: null, name: "Double", count: 3, adults: 2, children: 0, infants: 0, kind: "PRIVATE", capacity: null, rates: [] };
  const base = { units: [dorm, priv], maxGuests: null, checkInTime: "15:00", checkOutTime: "12:00", currency: "EGP", internetType: "wifi", internetCoverage: "all_rooms", internetCost: null, parkingType: "none", parkingReservation: "not_needed", parkingPrivate: true, petsPolicy: "not_allowed", petFee: 0, petDeposit: 0, smokingPolicy: "no_smoking", adultsOnly: false, nickname: "H", cancellationPolicy: "flexible" };
  assert.equal(policyPayload(base, "chx").max_count_of_guests, 22);
});

// ---------------------------------------------------------------------------
// Home and the page

test("Home step 2 for hostels: the new words, and its button opens Rooms and beds", () => {
  assert.equal(HOME_DICTS.en.s2hd, "Add private rooms and dorms. For each dorm: the number of beds, and how many dorms like it you have.");
  assert.equal(HOME_DICTS.en.s2hc, "Base price per bed and per room");
  assert.equal(HOME_DICTS.ar.s2hc, "السعر الأساسي لكل سرير وغرفة");
  assert.doesNotMatch(read("lib/home-i18n.ts"), /bed type|نوع السرير|next design/i);
  assert.match(read("lib/home-data.ts"), /`\/broker\/properties\/\$\{s\.firstPropertyId\}\/rooms`/);
});

test("Home step 2's third item is the base price for hostels", () => {
  const f = { hostel: true, hasProperty: true, hasCity: true, hasAddress: true, hasTimes: true, unitTypes: 2, unitsDetailed: false, basePrice: true, weekendPrices: false, coveredDays: 0, platforms: [], unmatched: 0, matched: 0, unpricedNights: 0, bookingsOk: true, live: false, liveDay: 0 };
  assert.deepEqual(stages(f)[1].items.map((i) => i.ok), [true, true, true]);
  assert.deepEqual(stages({ ...f, basePrice: false })[1].items.map((i) => i.ok), [true, true, false]);
  assert.deepEqual(stages({ ...f, hostel: false })[1].items.map((i) => i.ok), [true, true, false], "apartments still need the wizard details");
});

test("every Rooms action checks the signed-in broker and never takes the broker from the browser", () => {
  const src = read("app/actions/rooms.ts");
  assert.match(src, /^"use server";/);
  const bodies = src.split(/\nexport async function /).slice(1);
  assert.equal(bodies.length, 3);
  for (const b of bodies) {
    const name = b.slice(0, b.indexOf("("));
    assert.match(b.split("\n").slice(1, 4).join("\n"), /const current = await getCurrentBroker\(\);\s*\n\s*if \(!current\) return \{ ok: false, error: "signedOut" \};/, name);
    assert.match(b, /current\.broker\.id/, name);
  }
  const data = read("lib/rooms-data.ts");
  assert.match(data, /where: \{ id: propertyId, brokerId, archivedAt: null \}/, "only the broker's own properties");
  assert.match(data, /kind: \{ in: \[\.\.\.HOSTEL_KINDS\] \}/, "delete only touches hostel rooms");
  assert.match(data, /if \(booked > 0\) return \{ ok: false, error: "booked" \}/, "a room with upcoming bookings can't be deleted");
});

test("the page and its words never name the connection partner", () => {
  for (const f of ["app/broker/properties/[id]/rooms/RoomsApp.tsx", "lib/rooms-i18n.ts", "app/broker/properties/[id]/rooms/page.tsx"]) assert.doesNotMatch(read(f), /channex/i, f);
});

test("both languages have the same words", () => {
  assert.deepEqual(Object.keys(ar).sort(), Object.keys(en).sort());
  for (const [k, v] of Object.entries(en)) {
    const holes = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    assert.equal(holes(ar[k]), holes(v), k);
  }
});

test("the database change is additive only", () => {
  const sql = read("prisma/migrations/20261209120000_hostel_rooms/migration.sql");
  assert.doesNotMatch(sql, /DROP|DELETE|RENAME|ALTER COLUMN/i);
  assert.match(sql, /ADD VALUE 'DORM'/);
  assert.match(sql, /ADD VALUE 'PRIVATE'/);
  assert.match(sql, /ADD COLUMN "capacity" INTEGER/);
});
