// Claude Design v110 (page Property_Gaps_v110): a name for each identical
// unit, "Bookings you already have", the hostel property form, the map pin
// on Location and the wording fixes. Each test fails if the behaviour it
// covers breaks.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  aptName,
  aptNamesOf,
  checkNames,
  cleanNames,
  lowerBlocked,
  nameSlots,
  namesFor,
  rangeList,
  readNames,
  shortRange,
  slotOf,
  unitLabel,
} from "../lib/unit-names.ts";
import { HOSTEL_TYPE_ID, blankForm, blankRate, blankUnit, checkStep, cleanForm, readForm } from "../lib/property-rules.ts";
import { importCounts, importStage, importStatus, nightsBetween, pickPlatforms, PULL_WAIT_MS } from "../lib/import-rules.ts";
import { OSM_TILES, coord, geocodeUrl, pointOf, readGeocode, tileUrl } from "../lib/map-rules.ts";
import { V110_DICTS } from "../lib/v110-i18n.ts";
import { PROPERTY_DICTS } from "../lib/property-i18n.ts";
import { roomRows } from "../lib/rooms-rules.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(root + p, "utf8");

const NAMES = { unit: "Unit", whole: "Whole apartment", standardRate: "Standard rate", nonRefundable: "Non-refundable" };
const CTX = { typeIds: ["type-chalet", HOSTEL_TYPE_ID], countries: [{ id: "eg", currency: "EGP", cityIds: ["north-coast"] }] };

function chalets(count, names) {
  const f = blankForm(NAMES, { id: "eg", currency: "EGP" });
  f.typeId = "type-chalet";
  const u = blankUnit("2-bedroom chalet", blankRate("Standard rate", "Non-refundable"));
  Object.assign(u, { count, adults: "4", children: "0", infants: "0", bedrooms: "2", beds: "3", bathrooms: "2", names });
  f.units = [u];
  return f;
}

// ---------------------------------------------------------------------------
// Unit names

test("names: defaults fill the units not named yet, stored names win", () => {
  const list = namesFor([{ n: "Sea view", f: "Ground floor" }], 3, "Chalet");
  assert.deepEqual(list, [
    { n: "Sea view", f: "Ground floor" },
    { n: "Chalet 2", f: "" },
    { n: "Chalet 3", f: "" },
  ]);
  assert.equal(unitLabel([{ n: "Sea view", f: "" }], 1, (a) => `Apartment ${a}`), "Sea view");
  assert.equal(unitLabel([{ n: "Sea view", f: "" }], 2, (a) => `Apartment ${a}`), "Apartment 2");
  assert.equal(unitLabel("not a list", 1, (a) => `Apartment ${a}`), "Apartment 1");
});

test("names: required, and two units of one type can't share a name (case and spaces ignored)", () => {
  assert.deepEqual(checkNames([{ n: "Chalet 1", f: "" }, { n: "  chalet   1 ", f: "" }, { n: " ", f: "" }, { n: "Chalet 4", f: "" }]), { 1: "taken", 2: "required" });
  assert.deepEqual(checkNames([{ n: "A", f: "" }, { n: "B", f: "" }]), {});
});

test("names: what is read and stored is trimmed, cut to size and to the quantity", () => {
  assert.deepEqual(readNames([{ n: "  Room   101 ", f: 5 }, null, "x"]), [{ n: "Room 101", f: "" }, { n: "", f: "" }, { n: "", f: "" }]);
  assert.deepEqual(readNames({ n: "A" }), []);
  const long = "x".repeat(80);
  const clean = cleanNames([{ n: long, f: long }, { n: "B", f: "" }, { n: "C", f: "" }], 2);
  assert.equal(clean.length, 2);
  assert.equal(clean[0].n.length, 40);
  assert.equal(clean[0].f.length, 60);
});

test("step 3: a blank or repeated unit name stops Next; units saved before names existed pass", () => {
  const dup = checkStep(3, chalets("3", [{ n: "Chalet 1", f: "" }, { n: "chalet 1", f: "" }, { n: "", f: "" }]), CTX);
  assert.equal(dup["units.0.names.1"], "nameTaken");
  assert.equal(dup["units.0.names.2"], "required");
  assert.equal(dup["units.0.names.0"], undefined);
  const old = checkStep(3, chalets("3", []), CTX);
  assert.equal(Object.keys(old).filter((k) => k.includes("names")).length, 0, "no names stored yet is fine");
  const one = checkStep(3, chalets("1", [{ n: "", f: "" }]), CTX);
  assert.equal(one["units.0.names.0"], undefined, "a single unit has no names to check");
});

test("names are stored only for identical units, and survive a round trip through the form", () => {
  const f = chalets("2", [{ n: "Sea view", f: "Door 12" }, { n: "Garden", f: "" }]);
  const clean = cleanForm(f);
  assert.deepEqual(clean.units[0].unitNames, [{ n: "Sea view", f: "Door 12" }, { n: "Garden", f: "" }]);
  const single = cleanForm(chalets("1", [{ n: "Sea view", f: "" }]));
  assert.deepEqual(single.units[0].unitNames, []);
  const back = readForm(JSON.parse(JSON.stringify(f)), NAMES);
  assert.deepEqual(back.units[0].names, [{ n: "Sea view", f: "Door 12" }, { n: "Garden", f: "" }]);
});

test("lowering the quantity is blocked while a removed unit has an upcoming booking", () => {
  const stays = [
    { apt: 4, splitApt: null, arrival: "2026-11-05", departure: "2026-11-08" },
    { apt: 4, splitApt: null, arrival: "2026-12-01", departure: "2026-12-04" },
    { apt: 1, splitApt: 3, arrival: "2026-11-10", departure: "2026-11-12" },
  ];
  const stop = lowerBlocked(stays, 4, 3);
  assert.equal(stop.apt, 4);
  assert.equal(stop.bookings.length, 2);
  assert.equal(lowerBlocked(stays.slice(0, 2), 5, 4), null, "removing only unit 5 is fine");
  assert.equal(lowerBlocked(stays.slice(2), 4, 2).apt, 3, "the second part of a split stay counts");
  assert.equal(lowerBlocked([], 4, 1), null);
});

test("the blocked message names the unit and its booking dates, in both languages", () => {
  const ranges = [
    { arrival: "2026-11-05", departure: "2026-11-08" },
    { arrival: "2026-12-01", departure: "2026-12-04" },
  ];
  assert.equal(
    V110_DICTS.en.names.blocked("Chalet 4", 2, rangeList(ranges, "en"), "chalet"),
    "Chalet 4 has 2 upcoming bookings (Nov 5 → 8, Dec 1 → 4). Move them to another chalet from Bookings first, then lower the number.",
  );
  assert.match(V110_DICTS.ar.names.blocked("شاليه 4", 2, rangeList(ranges, "ar"), "شاليه"), /^لدى شاليه 4 حجزان قادمان \(5 إلى 8 نوفمبر، و1 إلى 4 ديسمبر\)\. انقلهما/);
  assert.equal(shortRange("2026-10-30", "2026-11-02", "en"), "Oct 30 → Nov 2");
  assert.equal(shortRange("2026-10-24", "2026-10-27", "ar"), "24 إلى 27 أكتوبر");
});

test("a hostel dorm is named per dorm, and each bed shows its dorm's name", () => {
  const dorm = { kind: "DORM", count: 16, capacity: 8 };
  assert.equal(nameSlots(dorm), 2);
  assert.equal(slotOf(dorm, 8), 0);
  assert.equal(slotOf(dorm, 9), 1);
  const names = aptNamesOf([{ n: "Dorm A", f: "" }, { n: "Dorm B", f: "" }], dorm);
  assert.equal(names.length, 16);
  assert.equal(aptName(names, 3, (a) => `Apartment ${a}`), "Dorm A");
  assert.equal(aptName(names, 12, (a) => `Apartment ${a}`), "Dorm B");
  assert.deepEqual(aptNamesOf([], { kind: "UNIT", count: 4 }), [], "no names stored: screens keep Apartment n");
  assert.equal(aptName([], 2, (a) => `Apartment ${a}`), "Apartment 2");
  const rows = roomRows(
    [{ id: "d", kind: "DORM", name: "8-bed mixed dorm", capacity: 8, count: 16, adults: 1, price: 450, upcoming: 0, unitNames: [{ n: "Dorm A", f: "" }], hw: null, bdc: null }],
    "EGP",
    "en",
  );
  assert.deepEqual(rows[0].names.map((x) => x.n), ["Dorm A", "Dorm 2"]);
});

test("renaming checks the broker, the unit type's company and the names on the server", () => {
  const src = read("app/actions/unit-names.ts");
  assert.match(src, /const current = await getCurrentBroker\(\);\s*\n\s*if \(!current\) return \{ ok: false, error: "signedOut" \};/);
  assert.match(src, /property: \{ brokerId: current\.broker\.id, archivedAt: null \}/);
  assert.match(src, /!may\(current, "props"\) \|\| !propertyInScope\(current, unit\.propertyId\)/);
  assert.match(src, /const errors = checkNames\(list\);/);
  const save = read("app/actions/properties.ts");
  assert.match(save, /if \(lowerBlocked\(stays\[u\.id\] \?\? \[\], old\.count, u\.count\)\) return \{ ok: false, error: "countBooked" \};/, "the server refuses a lowered quantity too");
});

// ---------------------------------------------------------------------------
// Bookings you already have

const slot = (id, apt, arrival, departure, extra = {}) => ({ id, unitTypeId: "u1", apt, arrival, departure, cancelled: false, ...extra });

test("each pulled booking gets the status the design shows", () => {
  const mona = slot("mona", 2, "2026-10-24", "2026-10-27");
  const ali = { ...slot("ali", 2, "2026-10-24", "2026-10-26"), importState: null, conflictReason: "" };
  const all = [mona, ali];
  const none = () => false;
  assert.equal(importStatus(ali, all, none).status, "clash");
  assert.equal(importStatus(ali, all, none).clash.id, "mona");
  assert.equal(importStatus({ ...ali, apt: 3 }, all, none).status, "ok");
  assert.equal(importStatus({ ...ali, importState: "fixed" }, all, none).status, "fixed");
  assert.equal(importStatus({ ...ali, conflictReason: "kept" }, all, none).status, "fixed");
  assert.equal(importStatus({ ...ali, importState: "skipped" }, all, none).status, "skipped");
  assert.equal(importStatus({ ...ali, unitTypeId: null }, all, none).status, "unlinked");
  const closed = (id, night) => id === "u1" && night === "2026-10-25";
  assert.equal(importStatus({ ...ali, apt: 3 }, all, closed).status, "closed");
  assert.equal(importStatus({ ...ali, apt: 3, arrival: "2026-10-26", departure: "2026-10-28" }, all, closed).status, "ok", "the check-out day isn't a night");
  assert.equal(importStatus(ali, [{ ...mona, cancelled: true }, ali], none).status, "ok", "a cancelled booking doesn't clash");
});

test("counts, and Save waits until nothing needs a look", () => {
  assert.deepEqual(importCounts(["ok", "ok", "clash", "closed", "unlinked", "ok"]), { total: 6, ready: 3, look: 3, skipped: 0 });
  assert.deepEqual(importCounts(["ok", "fixed", "skipped"]), { total: 3, ready: 2, look: 0, skipped: 1 });
  assert.match(read("lib/import-data.ts"), /if \(data\.counts\.look > 0\) return "open";/, "the server refuses Save while bookings need a look");
  assert.equal(V110_DICTS.en.imp.fixFirst(V110_DICTS.en.imp.bookingsN(3)), "Fix or skip 3 bookings first.");
  assert.equal(V110_DICTS.ar.imp.saveN(V110_DICTS.ar.imp.bookingsN(1)), "احفظ حجزاً واحداً");
});

test("which screen shows: start, getting bookings, review, none found, saved", () => {
  const now = new Date("2026-12-28T12:00:00Z");
  assert.equal(importStage({ confirmedAt: null, pulledAt: null, rows: 0, now }), "start");
  assert.equal(importStage({ confirmedAt: null, pulledAt: new Date(now.getTime() - 30_000), rows: 0, now }), "pulling");
  assert.equal(importStage({ confirmedAt: null, pulledAt: new Date(now.getTime() - PULL_WAIT_MS - 1), rows: 0, now }), "none");
  assert.equal(importStage({ confirmedAt: null, pulledAt: null, rows: 2, now }), "review");
  assert.equal(importStage({ confirmedAt: now, pulledAt: null, rows: 2, now }), "saved");
  assert.deepEqual(nightsBetween("2026-10-30", "2026-11-02"), ["2026-10-30", "2026-10-31", "2026-11-01"]);
});

test("a pull only asks platforms that are connected and can be pulled", () => {
  assert.deepEqual(pickPlatforms(["bdc", "abb", "hw", 3, "bdc"], ["bdc", "abb"]), ["bdc", "abb"]);
  assert.deepEqual(pickPlatforms("bdc", ["bdc"]), []);
  const src = read("app/actions/import-bookings.ts");
  assert.match(src, /if \(!may\(current, "chan"\)\) return \{ fail: notAllowed as Fail \};/);
  assert.match(src, /if \(!current\) return \{ fail: \{ ok: false, error: "signedOut" \} as Fail \};/);
  const data = read("lib/import-data.ts");
  assert.match(data, /where: \{ id, brokerId, platform: \{ not: DIRECT \}/, "fix and skip only touch the broker's own platform bookings");
});

test("skipped bookings leave the Bookings list, and Home asks every account for this step", () => {
  assert.match(read("lib/booking-data.ts"), /OR: \[\{ importState: null \}, \{ importState: \{ not: "skipped" \} \}\]/);
  assert.match(read("lib/home-data.ts"), /bookingsOk: !!broker\.bookingsConfirmedAt,/);
  assert.match(read("app/broker/(home)/HomeApp.tsx"), /href="\/broker\/channels\/bookings"/);
});

// ---------------------------------------------------------------------------
// Hostel form

test("hostel form: no Units or Pricing checks, and the server keeps no wizard units", () => {
  const f = blankForm(NAMES, { id: "eg", currency: "EGP" });
  f.typeId = HOSTEL_TYPE_ID;
  f.units = [];
  assert.deepEqual(checkStep(3, f, CTX), {});
  assert.deepEqual(checkStep(4, f, CTX), {});
  const save = read("app/actions/properties.ts");
  assert.match(save, /const clean = hostelForm \? \{ \.\.\.cleaned, units: \[\] \} : cleaned;/);
  assert.match(save, /hostelForm && step === 3 \? 4 : step/, "step 3 also completes the skipped step 4");
  assert.match(save, /if \(isHostelForm\(stored\) && !property\.unitTypes\.some\(\(u\) => isHostelKind\(u\.kind\)\)\) return \{ ok: false, error: "noRooms" \};/);
  assert.match(read("lib/property-data.ts"), /\.\.\.\(hostel \? \[\{ id: HOSTEL_TYPE_ID, status: "ACTIVE" as const \}\] : \[\]\)/, "only hostel accounts get the Hostel type");
});

test("hostel form words: 7 steps and the rooms summary line", () => {
  assert.equal(V110_DICTS.en.hostel.steps.length, 7);
  assert.equal(V110_DICTS.ar.hostel.steps.length, 7);
  assert.equal(V110_DICTS.en.hostel.total(20, 3, 3), "20 beds in 3 dorms, and 3 private rooms");
  assert.equal(V110_DICTS.ar.hostel.total(20, 3, 3), "20 سريراً في 3 مهاجع، و3 غرف خاصة");
  assert.equal(V110_DICTS.en.hostel.bedsSold(16), "16 beds · sold by the bed");
  assert.equal(V110_DICTS.ar.hostel.roomsSold(3), "3 غرف · تُباع كغرفة كاملة");
});

// ---------------------------------------------------------------------------
// Map pin and wording

test("map: OpenStreetMap tiles unless a valid https address is set, coordinates kept tidy", () => {
  assert.equal(tileUrl(undefined), OSM_TILES);
  assert.equal(tileUrl("http://tiles.example.com/{z}/{x}/{y}.png"), OSM_TILES, "not https");
  assert.equal(tileUrl("https://tiles.example.com/map.png"), OSM_TILES, "no placeholders");
  assert.equal(tileUrl("https://tiles.example.com/{z}/{x}/{y}.png?key=abc"), "https://tiles.example.com/{z}/{x}/{y}.png?key=abc");
  assert.equal(coord(30.90123456, "lat"), "30.901235");
  assert.equal(coord(120, "lat"), "90");
  assert.deepEqual(pointOf("30.9012", "28.6431"), [30.9012, 28.6431]);
  assert.equal(pointOf("", "28"), null);
  assert.equal(pointOf("95", "28"), null);
  assert.deepEqual(readGeocode([{ lat: "31.2", lon: "29.9" }]), [31.2, 29.9]);
  assert.equal(readGeocode([]), null);
  assert.match(geocodeUrl("North Coast", "Egypt"), /^https:\/\/nominatim\.openstreetmap\.org\/search\?format=jsonv2&limit=1&city=North\+Coast&country=Egypt$/);
  assert.match(read("app/broker/properties/_wizard/PinMap.tsx"), /attribution: OSM_ATTRIBUTION/, "OpenStreetMap's credit is shown on the map");
});

test("wording fixes from v110", () => {
  assert.equal(PROPERTY_DICTS.en.websiteHint, "Must start with https");
  assert.equal(PROPERTY_DICTS.en.mapBody, "Drag the pin to adjust. Google needs precise coordinates.");
  assert.equal(PROPERTY_DICTS.en.facilitiesHint, "");
  assert.equal(V110_DICTS.en.names.platformNote, "Photos, bed types and amenities are set on each platform, not here. We send prices and free dates, and receive bookings.");
});


test("title and description hints don't claim the text stays inside Omnirent (it is sent to Channex)", () => {
  for (const lang of ["en", "ar"]) {
    assert.doesNotMatch(PROPERTY_DICTS[lang].titleEnHint, /Omnirent/);
    assert.doesNotMatch(PROPERTY_DICTS[lang].descriptionHint, /Omnirent/);
  }
  assert.equal(PROPERTY_DICTS.en.titleEnHint, "Guests don’t see this. Guests see the title you set on each platform.");
});
