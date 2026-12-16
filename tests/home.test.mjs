// Home page and set-up checklist (Claude Design App_Home, v94): the six
// steps and their statuses, the three checks before going live, the daily
// dashboard numbers, the set-up call slots, both languages, and that every
// Home action checks the signed-in broker.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  activity,
  ago,
  barColor,
  callDays,
  canGoLive,
  checkCall,
  checks,
  dayChip,
  doneCount,
  dowLabel,
  fill,
  longDate,
  money,
  nightRange,
  outlook,
  shortDate,
  stages,
  testNight,
  todayNumbers,
  trialDaysLeft,
} from "../lib/home-rules.ts";
import { HOME_DICTS } from "../lib/home-i18n.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(root + p, "utf8");

// A broker who has done everything up to the check before going live.
const ready = () => ({
  hostel: false,
  hasProperty: true,
  hasCity: true,
  hasAddress: true,
  hasTimes: true,
  unitTypes: 2,
  unitsDetailed: true,
  basePrice: true,
  weekendPrices: true,
  coveredDays: 90,
  platforms: [
    { id: "abb", name: "Airbnb", state: "connected" },
    { id: "bdc", name: "Booking.com", state: "connected" },
  ],
  unmatched: 0,
  matched: 2,
  unpricedNights: 0,
  bookingsOk: true,
  live: false,
  liveDay: 0,
});

const fresh = () => ({
  ...ready(),
  hasProperty: false,
  hasAddress: false,
  hasTimes: false,
  unitTypes: 0,
  unitsDetailed: false,
  basePrice: false,
  weekendPrices: false,
  coveredDays: 0,
  platforms: [],
  matched: 0,
});

test("a new account: step 1 is next, nothing is done, Go live is blocked", () => {
  const s = stages(fresh());
  assert.deepEqual(
    s.map((x) => x.status),
    ["current", "todo", "todo", "todo", "todo", "todo"],
  );
  assert.equal(doneCount(s), 0);
  assert.equal(canGoLive(fresh()), false);
});

test("ready to check: steps 1 to 4 done, step 5 is next, Go live allowed", () => {
  const s = stages(ready());
  assert.deepEqual(
    s.map((x) => x.status),
    ["done", "done", "done", "done", "current", "todo"],
  );
  assert.equal(doneCount(s), 4);
  assert.equal(canGoLive(ready()), true);
});

test("a platform waiting for confirmation shows step 4 as waiting, and Go live stays blocked", () => {
  const f = { ...ready(), platforms: [{ id: "abb", name: "Airbnb", state: "connected" }, { id: "bdc", name: "Booking.com", state: "waiting" }] };
  const s = stages(f);
  assert.equal(s[3].status, "waiting");
  assert.equal(s[3].items[1].key, "wait");
  assert.equal(canGoLive(f), false);
});

test("prices: fewer than 90 covered days keeps step 3 open", () => {
  const f = { ...ready(), coveredDays: 41 };
  const s = stages(f);
  assert.equal(s[2].status, "current");
  assert.equal(s[2].items.find((i) => i.key === "days").ok, false);
});

test("check 1: an unmatched unit blocks Go live", () => {
  const f = { ...ready(), unmatched: 1 };
  assert.equal(checks(f).matched, false);
  assert.equal(canGoLive(f), false);
});

test("check 1: with no platform connected nothing counts as matched", () => {
  const f = { ...ready(), platforms: [] };
  assert.equal(checks(f).matched, false);
  assert.equal(canGoLive(f), false);
});

test("check 2: nights with no price block Go live until they get a price", () => {
  const f = { ...ready(), unpricedNights: 12 };
  assert.equal(checks(f).priced, false);
  assert.equal(canGoLive(f), false);
  assert.equal(canGoLive({ ...f, unpricedNights: 0 }), true);
});

test("check 3: hostels stay blocked until they confirm their Hostelworld bookings", () => {
  const f = { ...ready(), hostel: true, bookingsOk: false };
  assert.equal(checks(f).bookings, false);
  assert.equal(canGoLive(f), false);
  assert.equal(canGoLive({ ...f, bookingsOk: true }), true);
});

test("already live: Go live can't run again; step 6 finishes on day 9", () => {
  const f = { ...ready(), live: true, liveDay: 3 };
  assert.equal(canGoLive(f), false);
  const s = stages(f);
  assert.equal(s[4].status, "done");
  assert.equal(s[5].status, "current");
  assert.equal(s[5].items.find((i) => i.key === "s6c").ok, true);
  assert.equal(s[5].items.find((i) => i.key === "s6e").ok, false);
  assert.equal(stages({ ...f, liveDay: 9 })[5].status, "done");
});

test("only the first unfinished step is open; later ones wait even when an earlier one is unfinished", () => {
  const f = { ...ready(), hasAddress: false };
  const s = stages(f);
  assert.equal(s[0].status, "current");
  assert.equal(s[1].status, "done");
  assert.equal(s.filter((x) => x.status === "current" || x.status === "waiting").length, 1);
});

test("unpriced nights are summarised as a count and a first-to-last range", () => {
  assert.equal(nightRange([]), null);
  assert.deepEqual(nightRange(["2027-01-12", "2027-01-09", "2027-01-20"]), { n: 3, from: "2027-01-09", to: "2027-01-20" });
});

test("set-up call: next three days from tomorrow, skipping Friday and Saturday", () => {
  // Thursday 22 Oct 2026, as on the design: Sun 25, Mon 26, Tue 27.
  assert.deepEqual(callDays("2026-10-22"), ["2026-10-25", "2026-10-26", "2026-10-27"]);
  assert.equal(dayChip("2026-10-25", "en"), "Sun, Oct 25");
  assert.equal(dayChip("2026-10-25", "ar"), "الأحد 25 أكتوبر");
});

test("set-up call: only an offered day, an offered time and ar/en are accepted", () => {
  const today = "2026-10-22";
  assert.deepEqual(checkCall({ day: "2026-10-25", time: "10:00", lang: "ar" }, today), { day: "2026-10-25", time: "10:00", lang: "ar" });
  assert.equal(checkCall({ day: "2026-10-23", time: "10:00", lang: "ar" }, today), null, "Friday");
  assert.equal(checkCall({ day: "2026-10-22", time: "10:00", lang: "ar" }, today), null, "today");
  assert.equal(checkCall({ day: "2026-10-25", time: "09:00", lang: "ar" }, today), null);
  assert.equal(checkCall({ day: "2026-10-25", time: "10:00", lang: "fr" }, today), null);
  assert.equal(checkCall({ day: 1, time: "10:00", lang: "en" }, today), null);
});

test("dates read the way the design writes them", () => {
  assert.equal(longDate("2026-10-22", "en"), "Thursday, Oct 22, 2026");
  assert.equal(longDate("2026-10-22", "ar"), "الخميس 22 أكتوبر 2026");
  assert.equal(shortDate("2027-01-09", "en"), "Jan 9");
  assert.equal(shortDate("2027-01-09", "ar"), "9 يناير");
  assert.equal(dowLabel("2026-10-22", "en"), "Th");
  assert.equal(dowLabel("2026-10-22", "ar"), "خ");
  assert.equal(money(186400, "en"), "EGP 186,400");
  assert.equal(money(186400, "ar"), "186,400 ج.م");
});

test("trial days left rounds up and disappears once the trial ends", () => {
  const now = new Date("2026-10-22T10:00:00Z");
  assert.equal(trialDaysLeft(new Date("2026-11-03T10:00:00Z"), now), 12);
  assert.equal(trialDaysLeft(new Date("2026-11-03T09:00:00Z"), now), 12);
  assert.equal(trialDaysLeft(new Date("2026-10-22T09:00:00Z"), now), null);
  assert.equal(trialDaysLeft(null, now), null);
});

const stay = (o) => ({ id: "x", arrival: "2026-10-22", departure: "2026-10-24", cancelled: false, rooms: 1, guests: 2, nightly: [], bookedAt: "2026-10-01", cancelledAt: null, ...o });

test("today's numbers: arriving, departing, staying over and guests in-house", () => {
  const today = "2026-10-22";
  const rows = [
    stay({ id: "a", arrival: today, departure: "2026-10-25", guests: 3 }),
    stay({ id: "b", arrival: "2026-10-20", departure: today }),
    stay({ id: "c", arrival: "2026-10-20", departure: "2026-10-26", guests: 4 }),
    stay({ id: "d", arrival: today, departure: "2026-10-23", cancelled: true }),
  ];
  assert.deepEqual(todayNumbers(rows, today), { arriving: 1, departing: 1, staying: 1, inHouse: 7, unitsTonight: 2 });
});

test("today's activity counts bookings that arrived today and cancellations made today", () => {
  const today = "2026-10-22";
  const rows = [stay({ bookedAt: today }), stay({ bookedAt: today, cancelled: true, cancelledAt: today }), stay({ cancelled: true, cancelledAt: "2026-10-21" })];
  assert.deepEqual(activity(rows, today), { newBookings: 2, cancellations: 1 });
});

test("14-day outlook: occupancy per night, nights sold, revenue and average price", () => {
  const today = "2026-10-22";
  const rows = [
    stay({ arrival: today, departure: "2026-10-24", nightly: [{ d: "2026-10-22", p: 1000 }, { d: "2026-10-23", p: 1200 }] }),
    stay({ arrival: "2026-10-23", departure: "2026-10-24", nightly: [{ d: "2026-10-23", p: 800 }] }),
    stay({ arrival: today, departure: "2026-10-30", cancelled: true, nightly: [] }),
  ];
  const o = outlook(rows, 2, today);
  assert.equal(o.dates.length, 14);
  assert.equal(o.occ[0], 50);
  assert.equal(o.occ[1], 100);
  assert.equal(o.occ[2], 0);
  assert.equal(o.nights, 3);
  assert.equal(o.revenue, 3000);
  assert.equal(o.avgPrice, 1000);
  assert.equal(outlook([], 0, today).avgOcc, 0, "no units, no division by zero");
  assert.equal(barColor(95), "#3B6D11");
  assert.equal(barColor(60), "#54821C"); // design v106: primary green darkened for contrast
  assert.equal(barColor(10), "#C0DD97");
});

test("sync time reads as minutes, hours or days ago", () => {
  const now = new Date("2026-10-22T12:00:00Z");
  assert.deepEqual(ago(new Date("2026-10-22T11:59:40Z"), now), { k: "justNow", n: 0 });
  assert.deepEqual(ago(new Date("2026-10-22T11:58:00Z"), now), { k: "minAgo", n: 2 });
  assert.deepEqual(ago(new Date("2026-10-22T09:00:00Z"), now), { k: "hoursAgo", n: 3 });
  assert.deepEqual(ago(new Date("2026-10-18T12:00:00Z"), now), { k: "daysAgo", n: 4 });
});

test("the test booking is one night, six months ahead", () => {
  assert.deepEqual(testNight("2026-10-22"), { arrival: "2027-04-22", departure: "2027-04-23" });
});

test("both languages have every Home word, filled the same way", () => {
  const ar = HOME_DICTS.ar;
  const en = HOME_DICTS.en;
  assert.deepEqual(Object.keys(ar).sort(), Object.keys(en).sort());
  for (const k of Object.keys(en)) {
    const holes = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    assert.equal(holes(ar[k]), holes(en[k]), k);
    assert.ok(ar[k].length > 0, k);
  }
  assert.equal(fill(en.doneOf, { a: 2 }), "2 of 6 done");
  assert.equal(fill(ar.doneOf, { a: 2 }), "تم 2 من 6");
});

test("the screens never show the connection partner's name", () => {
  for (const f of ["app/broker/(home)/HomeApp.tsx", "lib/home-i18n.ts"]) assert.doesNotMatch(read(f), /channex/i, f);
});

test("every Home action checks the signed-in broker before doing anything", () => {
  const src = read("app/actions/home.ts");
  assert.match(src, /^"use server";/);
  const bodies = src.split(/\nexport async function /).slice(1);
  assert.ok(bodies.length >= 8, `found ${bodies.length} actions`);
  for (const b of bodies) {
    const name = b.slice(0, b.indexOf("("));
    const lines = b.split("\n").slice(1, 4).join("\n");
    assert.match(lines, /const current = await getCurrentBroker\(\);\s*\n\s*if \(!current\) return signedOut;/, name);
    assert.doesNotMatch(b, /brokerId:\s*(input|id|platform)\b/, `${name} never takes the broker from the browser`);
  }
});

test("Go live re-reads the checks on the server, and the test booking can only cancel itself", () => {
  const src = read("lib/home-data.ts");
  const start = src.slice(src.indexOf("export async function startGoLive"), src.indexOf("export async function goLivePlatform"));
  assert.match(start, /canGoLive\(g\.facts\)/);
  const cancel = src.slice(src.indexOf("export async function cancelTestBooking"));
  assert.match(cancel, /teamNote: \{ in: \[HOME_DICTS\.ar\.testGuest, HOME_DICTS\.en\.testGuest\] \}/);
  assert.match(cancel, /bookedAt: \{ gte:/);
});

test("Home is the first item in the side menu and where sign-in and sign-up land", () => {
  const shell = read("components/broker/BrokerShell.tsx");
  const nav = shell.slice(shell.indexOf("function SideNav"));
  // The menu is a list since Account settings (v103) hides areas a role lacks.
  assert.ok(nav.indexOf('href: "/broker",') > -1 && nav.indexOf('href: "/broker",') < nav.indexOf('href: "/broker/properties"'));
  assert.match(read("app/actions/broker-auth.ts"), /redirect\("\/broker\?new=1"\)/);
  assert.match(read("app/broker/auth/welcome/route.ts"), /\/\?new=1/);
});

test("the Home database change has its migration", () => {
  const dir = "prisma/migrations/20261208120000_home_onboarding/migration.sql";
  assert.ok(existsSync(root + dir));
  const sql = read(dir);
  assert.match(sql, /"liveAt"/);
  assert.match(sql, /"homeChecklistHidden"/);
  assert.match(sql, /"bookingsConfirmedAt"/);
  assert.match(sql, /CREATE TABLE "SetupCall"/);
  assert.doesNotMatch(sql, /\bDROP\b|DELETE FROM/i);
});
