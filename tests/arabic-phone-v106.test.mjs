// Fixes from the full v106 test in Arabic at phone size (2026-12-23):
// a checked-in guest counts as staying, honest messages before go-live,
// and Arabic counting in the v106 lines.

import { test } from "node:test";
import assert from "node:assert/strict";

import { stageOf, inTab } from "../lib/booking-rules.ts";
import { BOOKING_DICTS } from "../lib/booking-i18n.ts";
import { PROPERTY_DICTS } from "../lib/property-i18n.ts";

const today = "2026-12-23";

test("bookings: a guest checked in on arrival day is staying now, not arriving", () => {
  const b = { arrival: today, departure: "2026-12-26", cancelled: false };
  assert.equal(stageOf(b, today), "arr");
  const inHouse = stageOf({ ...b, checkedIn: true }, today);
  assert.equal(inHouse, "stay");
  assert.equal(inTab(inHouse, "stay"), true);
  assert.equal(inTab(inHouse, "arr"), false);
  assert.equal(inTab(inHouse, "up"), false);
});

test("bookings: checked in and leaving today is departing; checked out is past", () => {
  const b = { arrival: "2026-12-20", departure: today, cancelled: false, checkedIn: true };
  assert.equal(stageOf(b, today), "dep");
  assert.equal(stageOf({ ...b, checkedOut: true }, today), "past");
  // Checked out early: no longer counted as staying.
  assert.equal(stageOf({ arrival: "2026-12-20", departure: "2026-12-28", cancelled: false, checkedIn: true, checkedOut: true }, today), "past");
  // Cancelled still wins.
  assert.equal(stageOf({ ...b, cancelled: true }, today), "canc");
});

test("bookings: the cancel text no longer claims the dates reopen on every platform", () => {
  for (const lang of ["ar", "en"]) {
    const txt = BOOKING_DICTS[lang].cancelTxt("OM-1", "x", "0");
    assert.ok(!txt.includes("كل المنصات") && !/every platform/.test(txt), txt);
    assert.ok(txt.includes("OM-1"));
  }
});

test("Arabic counting: nights, attention items and the checks before publishing", () => {
  const ar = BOOKING_DICTS.ar;
  assert.ok(ar.v106.nightsLine(1, "P").startsWith("ليلة واحدة"));
  assert.ok(ar.v106.nightsLine(2, "P").startsWith("ليلتان"));
  assert.ok(ar.v106.nightsLine(3, "P").includes("ليالٍ"));
  assert.ok(ar.v106.attTitle(2).startsWith("شيئان"));
  const rv = PROPERTY_DICTS.ar.rv;
  assert.ok(rv.open(2).startsWith("شيئان"));
  assert.ok(rv.open(3).includes("أشياء"));
  const ready = PROPERTY_DICTS.ar.readyBody(3, 3);
  assert.ok(ready.includes("3 أنواع من الوحدات") && ready.includes("3 أسعار"), ready);
  assert.ok(!ready.includes("3 نوع وحدة"));
  assert.ok(PROPERTY_DICTS.ar.readyBody(1, 2).includes("سعران"));
  assert.ok(PROPERTY_DICTS.ar.phoneLine("P", 3).endsWith("3 وحدات"));
});
