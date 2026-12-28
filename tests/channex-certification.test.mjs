// What Channex checks before it certifies Omnirent (docs.channex.io "PMS
// Certification Tests", read 23 Dec 2026): only changes are sent, changes made
// together leave in one call per kind, the rate limits hold, 429 and server
// errors are tried again, task ids are kept, and every ARI call starts from a
// real action in the app (no timer, no script).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import { nightOf } from "../lib/calendar-rules.ts";
import {
  ARI_PER_MINUTE,
  ARI_PER_PROPERTY_KIND,
  HOLD_CAP_SECONDS,
  HOLD_SECONDS,
  backoffMs,
  buildAriDelta,
  compress,
  limitWait,
  mergeAri,
  readyToSend,
  shouldRetry,
  stayNights,
  taskIds,
  warningsOf,
} from "../lib/ari-queue-rules.ts";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

const twin = { id: "twin", propertyId: "p1", name: "Twin Room", count: 8, price: 100, minStay: 1, maxStay: 0, closedToArrival: [], link: null };
const double = { ...twin, id: "double", name: "Double Room", count: 1 };
const ids = {
  propertyId: "cx-p",
  roomTypes: { twin: "cx-twin", double: "cx-double" },
  ratePlans: { twin: "cx-twin-bar", double: "cx-double-bar" },
};
const pair = (type, date, before, after, booked = 0) => ({
  type,
  date,
  before: nightOf(type, date, before, booked),
  after: nightOf(type, date, after, booked),
});

// ---------------------------------------------------------------------------
// Only what changed
// ---------------------------------------------------------------------------

test("a price change sends only the price, and no availability (test 2)", () => {
  const out = buildAriDelta(ids, [pair(twin, "2027-11-22", undefined, { price: 333 })]);
  assert.deepEqual(out.availability, []);
  assert.deepEqual(out.restrictions, [
    { property_id: "cx-p", rate_plan_id: "cx-twin-bar", date_from: "2027-11-22", date_to: "2027-11-22", rate: "333.00" },
  ]);
});

test("a min stay or stop sell change sends only that rule (tests 5 and 6)", () => {
  const min = buildAriDelta(ids, [pair(twin, "2027-11-23", undefined, { minStay: 3 })]);
  assert.deepEqual(Object.keys(min.restrictions[0]).sort(), ["date_from", "date_to", "min_stay_arrival", "property_id", "rate_plan_id"]);
  assert.equal(min.restrictions[0].min_stay_arrival, 3);
  const stop = buildAriDelta(ids, [pair(double, "2027-11-16", undefined, { stop: true })]);
  assert.equal(stop.restrictions[0].stop_sell, true);
  assert.equal(stop.restrictions[0].rate, undefined, "the price isn't resent");
  assert.deepEqual(stop.availability, [], "stop sell is a rule, not availability");
});

test("closed to arrival, closed to departure and max stay are sent together (test 7)", () => {
  const out = buildAriDelta(
    ids,
    ["2027-11-01", "2027-11-02", "2027-11-03"].map((d) => pair(twin, d, undefined, { cta: true, maxStay: 4 })),
  );
  assert.deepEqual(out.restrictions, [
    { property_id: "cx-p", rate_plan_id: "cx-twin-bar", date_from: "2027-11-01", date_to: "2027-11-03", closed_to_arrival: true, max_stay: 4 },
  ]);
});

test("availability is sent only when the units the platforms can sell change (tests 9 and 10)", () => {
  const out = buildAriDelta(ids, [
    pair(twin, "2027-11-21", undefined, { unitsOpen: 7 }),
    pair(double, "2027-11-25", undefined, { block: "owner" }),
  ]);
  assert.deepEqual(
    out.availability.map((a) => [a.room_type_id, a.date_from, a.availability]),
    [
      ["cx-double", "2027-11-25", 0],
      ["cx-twin", "2027-11-21", 7],
    ],
  );
  assert.deepEqual(out.restrictions, []);
  // Saving the same value again sends nothing at all.
  assert.deepEqual(buildAriDelta(ids, [pair(twin, "2027-11-21", { unitsOpen: 7 }, { unitsOpen: 7 })]), { restrictions: [], availability: [] });
});

test("a long range of the same change is one value with a date range (test 8)", () => {
  const dates = [];
  for (let d = new Date("2027-05-01T00:00:00Z"); d <= new Date("2027-12-01T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 1)) dates.push(d.toISOString().slice(0, 10));
  const out = buildAriDelta(ids, [
    ...dates.map((d) => pair(twin, d, undefined, { price: 432, minStay: 2 })),
    ...dates.map((d) => pair(double, d, undefined, { price: 342, minStay: 3 })),
  ]);
  assert.equal(out.restrictions.length, 2);
  assert.deepEqual(
    out.restrictions.map((r) => [r.rate_plan_id, r.date_from, r.date_to, r.rate, r.min_stay_arrival]),
    [
      ["cx-double-bar", "2027-05-01", "2027-12-01", "342.00", 3],
      ["cx-twin-bar", "2027-05-01", "2027-12-01", "432.00", 2],
    ],
  );
});

// ---------------------------------------------------------------------------
// Saves made together leave in one call
// ---------------------------------------------------------------------------

test("three saves for three rate and date combinations merge into one restrictions call (test 3)", () => {
  const a = buildAriDelta(ids, [pair(twin, "2027-11-21", undefined, { price: 333 })]);
  const b = buildAriDelta(ids, [pair(double, "2027-11-25", undefined, { price: 444 })]);
  const c = buildAriDelta(ids, [pair(double, "2027-11-29", undefined, { price: 456.23 })]);
  const merged = mergeAri([a, b, c]);
  assert.equal(merged.availability.length, 0, "no availability call");
  assert.deepEqual(
    merged.restrictions.map((r) => [r.rate_plan_id, r.date_from, r.rate]),
    [
      ["cx-double-bar", "2027-11-25", "444.00"],
      ["cx-double-bar", "2027-11-29", "456.23"],
      ["cx-twin-bar", "2027-11-21", "333.00"],
    ],
  );
});

test("when saves overlap, the latest one wins for each night and each rule", () => {
  const first = { restrictions: [{ property_id: "cx-p", rate_plan_id: "r", date_from: "2027-11-01", date_to: "2027-11-10", rate: "241.00" }], availability: [] };
  const second = { restrictions: [{ property_id: "cx-p", rate_plan_id: "r", date_from: "2027-11-05", date_to: "2027-11-06", rate: "300.00", min_stay_arrival: 2 }], availability: [] };
  const undo = { restrictions: [{ property_id: "cx-p", rate_plan_id: "r", date_from: "2027-11-06", date_to: "2027-11-06", rate: "241.00", min_stay_arrival: 1 }], availability: [] };
  const merged = mergeAri([first, second, undo]);
  assert.deepEqual(
    merged.restrictions.map((r) => [r.date_from, r.date_to, r.rate, r.min_stay_arrival]),
    [
      ["2027-11-01", "2027-11-04", "241.00", undefined],
      ["2027-11-05", "2027-11-05", "300.00", 2],
      ["2027-11-06", "2027-11-06", "241.00", 1],
      ["2027-11-07", "2027-11-10", "241.00", undefined],
    ],
  );
  const avail = mergeAri([
    { restrictions: [], availability: [{ property_id: "cx-p", room_type_id: "rt", date_from: "2027-11-10", date_to: "2027-11-16", availability: 3 }] },
    { restrictions: [], availability: [{ property_id: "cx-p", room_type_id: "rt", date_from: "2027-11-12", date_to: "2027-11-12", availability: 2 }] },
  ]);
  assert.deepEqual(
    avail.availability.map((a) => [a.date_from, a.date_to, a.availability]),
    [
      ["2027-11-10", "2027-11-11", 3],
      ["2027-11-12", "2027-11-12", 2],
      ["2027-11-13", "2027-11-16", 3],
    ],
  );
});

test("compress keeps different rate plans and different values apart", () => {
  const out = compress(
    [
      { property_id: "p", rate_plan_id: "b", date_from: "2027-01-02", date_to: "2027-01-02", rate: "1" },
      { property_id: "p", rate_plan_id: "a", date_from: "2027-01-01", date_to: "2027-01-01", rate: "1" },
      { property_id: "p", rate_plan_id: "a", date_from: "2027-01-02", date_to: "2027-01-02", rate: "1" },
      { property_id: "p", rate_plan_id: "a", date_from: "2027-01-03", date_to: "2027-01-03", rate: "2" },
    ],
    "rate_plan_id",
  );
  assert.deepEqual(
    out.map((v) => `${v.rate_plan_id}:${v.date_from}..${v.date_to}=${v.rate}`),
    ["a:2027-01-01..2027-01-02=1", "a:2027-01-03..2027-01-03=2", "b:2027-01-02..2027-01-02=1"],
  );
});

test("queued saves wait for the hold, but never longer than the cap", () => {
  const now = new Date("2027-01-01T12:00:00Z");
  const ago = (s) => new Date(now.getTime() - s * 1000);
  assert.equal(readyToSend([], now), false);
  assert.equal(readyToSend([ago(HOLD_SECONDS - 3)], now), false, "still inside the hold");
  assert.equal(readyToSend([ago(HOLD_SECONDS + 1)], now), true);
  assert.equal(readyToSend([ago(30), ago(2)], now), false, "someone is still editing");
  assert.equal(readyToSend([ago(HOLD_CAP_SECONDS + 1), ago(2)], now), true, "held long enough");
});

// ---------------------------------------------------------------------------
// Rate limits, retries and task ids
// ---------------------------------------------------------------------------

test("the limiter keeps 20 ARI calls a minute in total and 10 per property for each kind", () => {
  const now = 1_000_000;
  assert.equal(ARI_PER_MINUTE, 20);
  assert.equal(ARI_PER_PROPERTY_KIND, 10);
  assert.equal(limitWait([], "restrictions", "p", now), 0);
  const ten = Array.from({ length: 10 }, (_, i) => ({ at: now - 50_000 + i * 1000, kind: "restrictions", property: "p" }));
  assert.equal(limitWait(ten, "restrictions", "p", now), 10_000, "the 11th waits for the oldest to leave the minute");
  assert.equal(limitWait(ten, "availability", "p", now), 0, "the other kind still has room");
  assert.equal(limitWait(ten, "restrictions", "q", now), 0, "another property still has room");
  const twenty = Array.from({ length: 20 }, (_, i) => ({ at: now - 59_000 + i * 100, kind: i % 2 ? "availability" : "restrictions", property: `p${i}` }));
  assert.equal(limitWait(twenty, "restrictions", "new", now), 1_000);
  const old = Array.from({ length: 30 }, () => ({ at: now - 61_000, kind: "restrictions", property: "p" }));
  assert.equal(limitWait(old, "restrictions", "p", now), 0, "calls older than a minute don't count");
});

test("429, server errors and timeouts are tried again with a growing wait; wrong values are not", () => {
  assert.equal(shouldRetry(429, 0), true);
  assert.equal(shouldRetry(503, 1), true);
  assert.equal(shouldRetry(0, 2), true);
  assert.equal(shouldRetry(429, 3), false, "gives up after 3 tries and keeps the save as failed");
  assert.equal(shouldRetry(422, 0), false);
  assert.ok(backoffMs(429, 1) > backoffMs(429, 0));
  assert.ok(backoffMs(500, 2) > backoffMs(500, 1));
});

test("task ids and warnings are read from Channex's answer", () => {
  const body = { data: [{ id: "03854d5e-5234-43e9-b673-803e91bfe640", type: "task" }], meta: { message: "Success", warnings: [{ date: "2027-11-01", warning: "x" }] } };
  assert.deepEqual(taskIds(body), ["03854d5e-5234-43e9-b673-803e91bfe640"]);
  assert.equal(warningsOf(body).length, 1);
  assert.deepEqual(taskIds(null), []);
  assert.deepEqual(taskIds({ errors: {} }), []);
});

// ---------------------------------------------------------------------------
// Where the calls come from
// ---------------------------------------------------------------------------

function sources(dir) {
  const out = [];
  for (const name of readdirSync(new URL(`../${dir}`, import.meta.url))) {
    const p = join(dir, name);
    if (statSync(new URL(`../${p}`, import.meta.url)).isDirectory()) out.push(...sources(p));
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

test("every ARI call to Channex goes through the rate limiter in one file", () => {
  const callers = [...sources("app"), ...sources("lib")].filter((p) => /["`]\/(availability|restrictions)["`?]/.test(read(p)) || /`\/\$\{kind\}`/.test(read(p)));
  assert.deepEqual(callers, ["lib/channex-ari.ts"]);
  const ari = read("lib/channex-ari.ts");
  assert.match(ari, /await waitForSlot\(kind, property\)/, "the limiter runs before every attempt");
  assert.match(ari, /shouldRetry\(status, attempt\)/, "429 and server errors back off");
  assert.match(ari, /channexCall[\s\S]*create/, "each call is recorded with its task id");
});

test("calendar saves and bookings go through the queue, not straight to Channex", () => {
  const actions = read("app/actions/calendar.ts");
  assert.match(actions, /sendAfterHold\(current\.broker\.id\)/);
  assert.doesNotMatch(actions, /pushRestrictions|pushAvailability|channex\(/);
  const bookings = read("lib/booking-data.ts");
  const nights = bookings.slice(bookings.indexOf("export async function pushNights"), bookings.indexOf("\n}\n", bookings.indexOf("export async function pushNights")));
  assert.match(nights, /pushRanges\(/);
  const push = bookings.slice(bookings.indexOf("export async function pushRanges"), bookings.indexOf("\n}\n", bookings.indexOf("export async function pushRanges")));
  assert.match(push, /queueAvailability\(/);
  assert.match(push, /stayNights\(ranges\)/, "the departure night isn't sent: it isn't part of the stay");
  assert.match(push, /calendarAri\(propertyId, r\.from, r\.last\)/, "the departure night isn't sent: it isn't part of the stay");
  assert.doesNotMatch(bookings, /pushAvailability|pushRestrictions/);
  assert.doesNotMatch(read("lib/home-data.ts"), /pushAvailability/);
  const data = read("lib/calendar-data.ts");
  assert.match(data, /buildAriDelta\(ids, mine\)/, "a calendar save queues only what changed");
});

test("no full sync runs on a timer: the full send happens only when a property is published", () => {
  const callers = [...sources("app"), ...sources("lib")].filter((p) => /calendarAri\(/.test(read(p)) && p !== "lib/calendar-data.ts");
  for (const p of callers) {
    const src = read(p);
    // calendarAri is only used for the publish (full) and for a booking's own nights.
    assert.ok(/runPublish|pushNights|createTestBooking/.test(src), p);
  }
  for (const p of sources("app/api")) assert.doesNotMatch(read(p), /runPublish|calendarAri/, p);
  const workflows = readdirSync(new URL("../.github/workflows", import.meta.url)).map((f) => read(`.github/workflows/${f}`)).join("\n");
  assert.doesNotMatch(workflows, /publish|full.?sync/i);
});

test("the full sync is two calls: all availability, then all prices and rules", () => {
  const sync = read("lib/channex-sync.ts");
  assert.match(sync, /pushAvailability\(ari\.availability, \{ source: "publish" \}\);\s*await pushRestrictions\(ari\.restrictions, \{ source: "publish" \}\)/);
});

test("a booking sends only the nights of the stay, not the departure night", () => {
  // 1 night: 12 Jan to 13 Jan holds only the night of 12 Jan.
  assert.deepEqual(stayNights([{ from: "2027-01-12", to: "2027-01-13" }]), [{ from: "2027-01-12", last: "2027-01-12" }]);
  // Moved a week later: the old night and the new night, nothing in between.
  assert.deepEqual(
    stayNights([
      { from: "2027-01-12", to: "2027-01-13" },
      { from: "2027-01-19", to: "2027-01-20" },
    ]),
    [
      { from: "2027-01-12", last: "2027-01-12" },
      { from: "2027-01-19", last: "2027-01-19" },
    ],
  );
  assert.deepEqual(stayNights([{ from: "2027-01-12", to: "2027-01-12" }]), []);
});

test("a moved booking sends its old and new nights in one availability call", () => {
  const src = read("lib/booking-data.ts");
  const fn = src.slice(src.indexOf("export async function pushRanges"), src.indexOf("const viewOf"));
  assert.match(fn, /stayNights\(ranges\)/);
  assert.match(fn, /calendarAri\(propertyId, r\.from, r\.last\)/);
  assert.equal((fn.match(/queueAvailability\(/g) ?? []).length, 1, "one call for all the ranges");
  assert.doesNotMatch(fn, /for \([^)]*\)\s*await queueAvailability/);
  // Every edit that moves a booking goes through pushRanges, not one call per range.
  assert.doesNotMatch(src, /for \(const \w+ of (editRanges|resend)[^)]*\)\s*await pushNights/);
});
