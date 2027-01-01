// Claude Design v111 "Channels enhancements": calendar links, Check and
// connect, Price on this platform (with closing nights on some platforms),
// and the Inntopia guide. Each test fails if the rule it covers breaks.

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

import { buildIcs, cleanImportUrl, cleanName, exportUrl, mergeRanges, nightCount, parseIcs, privateHost, rangesOf, tokenOf, dueForRead } from "../lib/ical-rules.ts";
import { checkClosePick, derivedFor, guestPrice, minStayOk, needsOwnPlans, ownNight, readPriceInput } from "../lib/platform-price-rules.ts";
import { blocked, checklist, failureOf, inntopiaIdOk, parseConnectionTypes, parseContracts, platformWords } from "../lib/connect-check-rules.ts";
import { buildAri, joinDates, ownRestrictions } from "../lib/calendar-rules.ts";
import { buildAriDelta } from "../lib/ari-queue-rules.ts";
import { guideFor, platformById } from "../lib/channel-catalog.ts";
import { readFields, settingsFor } from "../lib/channel-rules.ts";
import { V111_DICTS, priceNote } from "../lib/v111-i18n.ts";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

// ---------------------------------------------------------------------------
// Calendar links

const ICS = [
  "BEGIN:VCALENDAR",
  "BEGIN:VEVENT",
  "DTSTART;VALUE=DATE:20270110",
  "DTEND;VALUE=DATE:20270113",
  "SUMMARY:Reserved",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "DTSTART;VALUE=DATE:20270112",
  "DTEND;VALUE=DATE:20270115",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "DTSTART:20270120T140000Z",
  "DTEND:20270121T100000Z",
  "STATUS:CANCELLED",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "DTSTART;VALUE=DATE:20261220",
  "DTEND;VALUE=DATE:20270103",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "DTSTART;VALUE=DATE:2027",
  " 0201",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

test("a platform's calendar: taken nights from today, cancelled left out, folded lines read", () => {
  const r = parseIcs(ICS, "2027-01-01");
  assert.deepEqual(mergeRanges(r), [
    { start: "2027-01-01", end: "2027-01-03" },
    { start: "2027-01-10", end: "2027-01-15" },
    { start: "2027-02-01", end: "2027-02-02" },
  ]);
  assert.equal(nightCount(mergeRanges(r)), 2 + 5 + 1);
  assert.equal(parseIcs("<html>Sign in</html>", "2027-01-01"), null, "a login page isn't a calendar");
  assert.deepEqual(parseIcs("BEGIN:VCALENDAR\r\nEND:VCALENDAR", "2027-01-01"), []);
});

test("nights far ahead are cut at 550 days", () => {
  const r = parseIcs("BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART;VALUE=DATE:20280601\nDTEND;VALUE=DATE:20290101\nEND:VEVENT\nEND:VCALENDAR", "2027-01-01");
  assert.deepEqual(r, [{ start: "2028-06-01", end: "2028-07-04" }]);
});

test("our calendar: one all-day event per run of taken nights, nothing about guests or prices", () => {
  const ics = buildIcs({ name: "Zamalek 7B", token: "abcdefghijklmnopqrstuvwx", ranges: rangesOf(["2027-01-05", "2027-01-06", "2027-01-09"]), now: new Date("2027-01-01T08:00:00Z") });
  assert.equal((ics.match(/BEGIN:VEVENT/g) ?? []).length, 2);
  assert.match(ics, /DTSTART;VALUE=DATE:20270105\r\nDTEND;VALUE=DATE:20270107/);
  assert.match(ics, /DTSTART;VALUE=DATE:20270109\r\nDTEND;VALUE=DATE:20270110/);
  assert.doesNotMatch(ics, /EGP|guest|Mona/i);
  assert.deepEqual(parseIcs(ics, "2027-01-01"), [
    { start: "2027-01-05", end: "2027-01-07" },
    { start: "2027-01-09", end: "2027-01-10" },
  ], "what we serve reads back the same");
});

test("calendar link address: web links only, no private addresses, no passwords in it", () => {
  assert.equal(cleanImportUrl("webcal://www.gathern.co/ical/123.ics"), "https://www.gathern.co/ical/123.ics");
  assert.equal(cleanImportUrl("https://example.com/cal.ics"), "https://example.com/cal.ics");
  for (const bad of ["ftp://example.com/a.ics", "https://user:pw@example.com/a.ics", "http://localhost/a.ics", "http://127.0.0.1/a", "http://10.0.0.5/a", "http://192.168.1.1/a", "http://169.254.169.254/latest", "http://[::1]/a", "https://example.com:8443/a", "not a link", "", 5])
    assert.equal(cleanImportUrl(bad), null, String(bad));
  assert.equal(privateHost("172.16.0.1"), true);
  assert.equal(privateHost("172.32.0.1"), false);
  assert.equal(privateHost("2130706433"), true, "a bare number can be a local address");
});

test("our link: a long random token in the address, anything else is not found", () => {
  assert.equal(exportUrl("https://app.getomnirent.com/", "abcdefghijklmnopqrstuvwx"), "https://app.getomnirent.com/cal/abcdefghijklmnopqrstuvwx.ics");
  assert.equal(tokenOf("abcdefghijklmnopqrstuvwx.ics"), "abcdefghijklmnopqrstuvwx");
  assert.equal(tokenOf("short.ics"), null);
  assert.equal(tokenOf("../../etc/passwd.ics"), null);
  assert.equal(tokenOf("abcdefghijklmnopqrstuvwx.html"), null);
});

test("platform name is required and kept short; links are read every 15 minutes", () => {
  assert.equal(cleanName("  Gathern  "), "Gathern");
  assert.equal(cleanName("   "), "");
  assert.equal(cleanName("x".repeat(100)).length, 60);
  const now = new Date("2027-01-01T08:00:00Z");
  assert.equal(dueForRead(null, now), true);
  assert.equal(dueForRead(new Date("2027-01-01T07:50:00Z"), now), false);
  assert.equal(dueForRead(new Date("2027-01-01T07:44:00Z"), now), true);
});

test("calendar link blocks count as a booked unit, so availability drops on every platform", () => {
  const src = read("lib/calendar-data.ts");
  assert.match(src, /icalTaken\(tx, \[\.\.\.new Set\(nights\.map\(\(n\) => n\.type\.id\)\)\]/, "the Channex availability counts calendar-link nights");
  assert.match(src, /\.\.\.blocks\.map\(\(b\) => \(\{ unitTypeId: b\.unitTypeId, arrival: b\.arrival, departure: b\.departure, status: "new", rooms: 1 \}\)\)/, "the Calendar grid counts them too");
  assert.match(read("lib/ical-data.ts"), /takenNights\(link\.unitTypeId, today, addDays\(today, DAYS_AHEAD\), link\.id\)/, "our link leaves out the nights it got from the same platform");
});

test("calendar links are read by the 15-minute job, which needs the cron secret", () => {
  const route = read("app/api/cron/channels/route.ts");
  assert.match(route, /timingSafeEqual/);
  assert.match(route, /CRON_SECRET/);
  assert.match(route, /readDue\(/);
  assert.match(route, /pullAllFeeds\(/, "missed bookings are checked in the same job");
  const wf = read(".github/workflows/channels-cron.yml");
  assert.match(wf, /\*\/15 \* \* \* \*/);
  assert.doesNotMatch(wf, /prisma|migrate/);
  const cal = read("app/cal/[file]/route.ts");
  assert.match(cal, /no-store/);
  assert.match(cal, /noindex/);
});

// ---------------------------------------------------------------------------
// Price on this platform

const pct = { mode: "up", kind: "pct", pct: 15, amount: 0 };
const fixed = { mode: "down", kind: "fixed", pct: 0, amount: 100 };

test("the platform price goes to Channex as a derived option: percent or fixed, up or down", () => {
  assert.deepEqual(derivedFor(pct), { rate: [["increase_by_percent", "15"]] });
  assert.deepEqual(derivedFor(fixed), { rate: [["decrease_by_amount", "100"]] });
  assert.deepEqual(derivedFor(pct, 10), { rate: [["increase_by_percent", "10"]] }, "a unit type's own value wins");
  assert.equal(derivedFor({ mode: "same", kind: "pct", pct: 15, amount: 0 }), null);
  assert.equal(derivedFor({ mode: "up", kind: "pct", pct: 80, amount: 0 }), null, "over 50% is never sent");
});

test("the guest price shown in the dialog", () => {
  assert.equal(guestPrice(4200, pct), 4830);
  assert.equal(guestPrice(4200, pct, 10), 4620);
  assert.equal(guestPrice(4200, fixed), 4100);
  assert.equal(guestPrice(50, fixed), 0, "never below zero");
  assert.equal(guestPrice(4200, { mode: "same", kind: "pct", pct: 0, amount: 0 }), 4200);
});

test("price form: each wrong field is marked", () => {
  const ok = readPriceInput({ mode: "up", kind: "pct", value: "15", types: { t1: "10", t2: "" }, minStay: "3" }, ["t1", "t2"], 2);
  assert.deepEqual(ok, { ok: true, input: { price: { mode: "up", kind: "pct", pct: 15, amount: 0 }, types: { t1: 10 }, minStay: 3 } });
  assert.deepEqual(readPriceInput({ mode: "up", kind: "pct", value: "80", types: {}, minStay: "" }, [], 1), { ok: false, errors: { value: true } });
  assert.deepEqual(readPriceInput({ mode: "down", kind: "fixed", value: "6000", types: {}, minStay: "" }, [], 1), { ok: false, errors: { value: true } });
  assert.deepEqual(readPriceInput({ mode: "up", kind: "fixed", value: "100", types: { t1: "9000" }, minStay: "" }, ["t1"], 1), { ok: false, errors: { types: ["t1"] } });
  assert.deepEqual(readPriceInput({ mode: "up", kind: "pct", value: "15", types: {}, minStay: "1" }, [], 1), { ok: false, errors: { minStay: true } });
  const fx = readPriceInput({ mode: "down", kind: "fixed", value: "100", types: {}, minStay: "" }, [], 1);
  assert.deepEqual(fx.input.price, { mode: "down", kind: "fixed", pct: 0, amount: 100 });
  // Unit types not linked to the platform are ignored.
  assert.deepEqual(readPriceInput({ mode: "up", kind: "pct", value: "15", types: { other: "10" } }, ["t1"], 1).input.types, {});
});

test("platform min stay: none, or longer than the general one, up to 30", () => {
  assert.equal(minStayOk(0, 1), true);
  assert.equal(minStayOk(2, 1), true);
  assert.equal(minStayOk(2, 2), false);
  assert.equal(minStayOk(1, 1), false);
  assert.equal(minStayOk(31, 1), false);
});

test("closing on some platforms: at least one, not all of them", () => {
  assert.deepEqual(checkClosePick([], ["abb", "bdc"]), { none: true });
  assert.deepEqual(checkClosePick(["abb", "bdc"], ["abb", "bdc"]), { all: true });
  assert.equal(checkClosePick(["abb"], ["abb", "bdc"]), null);
  assert.deepEqual(checkClosePick(["exp"], ["abb", "bdc"]), { none: true }, "a platform that isn't connected doesn't count");
});

test("a platform's own rate plans: only with its own min stay or closed nights", () => {
  assert.equal(needsOwnPlans(0, 0), false);
  assert.equal(needsOwnPlans(3, 0), true);
  assert.equal(needsOwnPlans(0, 2), true);
  assert.deepEqual(ownNight({ minStay: 2, stop: false }, 4, false), { min_stay_arrival: 4, stop_sell: false });
  assert.deepEqual(ownNight({ minStay: 5, stop: false }, 4, true), { min_stay_arrival: 5, stop_sell: true });
  assert.deepEqual(ownNight({ minStay: 1, stop: true }, 0, false), { min_stay_arrival: 1, stop_sell: true });
});

const night = (o = {}) => ({ price: 1000, minStay: 1, maxStay: 0, cta: false, ctd: false, stop: false, block: false, linked: false, unitsOpen: 1, booked: 0, left: 1, ...o });
const ids = { propertyId: "P", roomTypes: { t1: "RT" }, ratePlans: { t1: "STD" }, own: { t1: [{ plan: "ABB", minStay: 3, closed: ["2027-01-06"] }] } };

test("own rate plans get min stay and stop sell with every full send, closed nights closed there only", () => {
  const type = { id: "t1" };
  const nights = ["2027-01-05", "2027-01-06", "2027-01-07"].map((date) => ({ type, date, night: night() }));
  const ari = buildAri(ids, nights);
  const std = ari.restrictions.filter((r) => r.rate_plan_id === "STD");
  const own = ari.restrictions.filter((r) => r.rate_plan_id === "ABB");
  assert.ok(std.every((r) => r.stop_sell === false), "the shared plan stays open");
  assert.deepEqual(own.map((r) => [r.date_from, r.date_to, r.min_stay_arrival, r.stop_sell]), [
    ["2027-01-05", "2027-01-05", 3, false],
    ["2027-01-06", "2027-01-06", 3, true],
    ["2027-01-07", "2027-01-07", 3, false],
  ]);
  assert.ok(own.every((r) => r.rate === undefined), "the own plan follows the shared price");
  assert.deepEqual(ownRestrictions({ ...ids, own: undefined }, nights), []);
  assert.deepEqual(joinDates(ownRestrictions({ ...ids, own: { t1: [{ plan: "ABB", minStay: 0, closed: [] }] } }, nights)).length, 1, "same values join into one range");
});

test("a calendar save that changes min stay or closing also updates the own plans; a price change doesn't", () => {
  const type = { id: "t1" };
  const price = buildAriDelta(ids, [{ type, date: "2027-01-05", before: night(), after: night({ price: 1100 }) }]);
  assert.equal(price.restrictions.some((r) => r.rate_plan_id === "ABB"), false);
  const stop = buildAriDelta(ids, [{ type, date: "2027-01-05", before: night(), after: night({ stop: true }) }]);
  assert.deepEqual(stop.restrictions.find((r) => r.rate_plan_id === "ABB"), { property_id: "P", rate_plan_id: "ABB", date_from: "2027-01-05", date_to: "2027-01-05", min_stay_arrival: 3, stop_sell: true });
});

test("own rate plans survive a publish, and follow the standard rate's price", () => {
  assert.match(read("lib/channex-sync.ts"), /ownPlans: \{ not: Prisma\.DbNull \}[\s\S]*keepRates\.add\(id\)/);
  const payload = read("lib/channex-payload.ts");
  assert.match(payload, /inherit_rate: true,\n    inherit_min_stay_arrival: false,[\s\S]*inherit_stop_sell: false,/);
});

test("price labels on the platform cards: percent or fixed amount", () => {
  const t = { up: (n) => `+${n}%`, down: (n) => `−${n}%` };
  assert.equal(priceNote({ priceMode: "up", priceKind: "pct", pricePct: 15, priceAmount: 0 }, "EGP", "en", t), "+15%");
  assert.equal(priceNote({ priceMode: "up", priceKind: "fixed", pricePct: 0, priceAmount: 1500 }, "EGP", "en", t), "+ EGP 1,500 per night");
  assert.equal(priceNote({ priceMode: "same", priceKind: "pct", pricePct: 15, priceAmount: 0 }, "EGP", "en", t), null);
});

// ---------------------------------------------------------------------------
// Check and connect

test("Booking.com connection types: the checklist, and Connect held back while a required one is off", () => {
  const types = parseConnectionTypes({ connection_types: [{ type: "RESERVATIONS", status: "active" }, { type: "AVAILABILITY", status: "inactive" }, { type: "REVIEWS", active: false }, { type: "REPORTING", enabled: true }] });
  assert.deepEqual(types, { bookings: true, rates: false, reviews: false, reports: true });
  const items = checklist(types);
  assert.deepEqual(items.map((i) => [i.kind, i.state]), [
    ["bookings", "ok"],
    ["rates", "no"],
    ["reviews", "warn"],
    ["reports", "ok"],
    ["content", "na"],
  ]);
  assert.equal(blocked(items), true);
  assert.equal(blocked(checklist({ bookings: true, rates: true })), false, "optional ones off don't block");
  assert.deepEqual(parseConnectionTypes({ connection_types: { reservations: true, rates_and_availability: true } }), { bookings: true, rates: true });
  assert.equal(parseConnectionTypes({ currency: "EGP" }), null, "no types: no checklist");
});

test("a platform's refusal: the likely reason, in its own words", () => {
  assert.equal(failureOf("Connectivity partner not assigned"), "partner");
  assert.equal(failureOf("Hotel not found"), "id");
  assert.equal(failureOf("Property is already connected to another channel manager"), "cm");
  assert.equal(failureOf("Currency mismatch"), "currency");
  assert.equal(failureOf("timeout"), "reach");
  assert.equal(platformWords({ errors: { code: "x", details: { base: ["Connectivity partner not assigned"] } } }), "Connectivity partner not assigned");
});

test("Hotelbeds contracts and Inntopia IDs", () => {
  assert.deepEqual(parseContracts({ data: { attributes: { contracts: [{ id: 7, name: "Summer 2027", currency: "EUR", valid_from: "2027-05-01", valid_to: "2027-09-30" }] } } }), [
    { id: "7", title: "Summer 2027 · EUR", note: "2027-05-01 – 2027-09-30" },
  ]);
  assert.deepEqual(parseContracts({ data: { attributes: {} } }), []);
  assert.equal(inntopiaIdOk("40871"), true);
  assert.equal(inntopiaIdOk("40a71"), false);
  assert.equal(inntopiaIdOk("12"), false);
});

test("the contracts picked reach the platform's contract setting only", () => {
  const fields = readFields({ pid: "448812", contracts: "7,9", evil: "x" });
  assert.deepEqual(fields, { pid: "448812", contracts: "7,9" });
  const s = settingsFor([{ name: "hotel_code", type: "string", position: 0 }, { name: "contracts", type: "string", position: 1 }], fields);
  assert.deepEqual(s, { hotel_code: "448812", contracts: "7,9" });
  assert.deepEqual(settingsFor([{ name: "hotel_id", type: "string", position: 0 }], { pid: "1" }), { hotel_id: "1" });
});

test("Check and connect runs only for the platforms in the design, and checks the property's scope", () => {
  const act = read("app/actions/channels.ts");
  assert.match(act, /CHECK_PLATFORMS as readonly string\[\]\)\.includes\(p\.id\)/);
  assert.match(act, /propertyInScope\(current, input\.propertyId\)/);
});

// ---------------------------------------------------------------------------
// Inntopia guide

test("Inntopia connects by itself now: steps and the property ID field", () => {
  const p = platformById("inntopia");
  assert.equal(p.how, "ext");
  for (const lang of ["en", "ar"]) {
    const g = guideFor(p, lang);
    assert.equal(g.t, "ext");
    assert.ok(g.steps.length >= 3);
    assert.deepEqual(g.fields.map((f) => f.id), ["pid"]);
  }
});

// ---------------------------------------------------------------------------
// Words, database, configuration

test("Arabic and English have the same v111 words", () => {
  assert.deepEqual(Object.keys(V111_DICTS.ar).sort(), Object.keys(V111_DICTS.en).sort());
  assert.equal(V111_DICTS.en.icalWarn.includes("double booking"), true);
});

test("the database change is one additive migration", () => {
  const sql = read("prisma/migrations/20270101090000_channels_v111/migration.sql");
  assert.doesNotMatch(sql, /DROP TABLE|DROP COLUMN|ALTER COLUMN[^;]*TYPE|DELETE FROM/i);
  for (const t of ["IcalLink", "IcalBlock", "ChannelClosure"]) assert.match(sql, new RegExp(`CREATE TABLE "${t}"`));
  assert.ok(existsSync(new URL("../app/cal/[file]/route.ts", import.meta.url)));
});
