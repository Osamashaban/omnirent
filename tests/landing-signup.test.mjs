// Landing page and owner self sign-up (Claude Design "Landing page and
// sign-up v1"): code limits, answer checks, plan choice, email links and the
// migration.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  CODE_LOCK_MS,
  CODE_MAX_WRONG,
  CODE_TTL_MS,
  SETUP_LINK_TTL_MS,
  WELCOME_TTL_MS,
  cleanEmail,
  cleanName,
  leadPhone,
  newCode,
  parseLead,
  parseSignup,
  sendDecision,
  signupPhone,
  trialEndsAt,
  trialPlanFor,
} from "../lib/signup-rules.ts";
import { brokerLinkBase } from "../lib/broker-rules.ts";
import { ownerSetupEmail } from "../lib/broker-emails.ts";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const settings = JSON.parse(readFileSync(join(repoRoot, "lib", "site-config.json"), "utf8"));
const MIN = 60 * 1000;
const now = new Date("2026-12-07T12:00:00Z");
const ago = (ms) => ({ createdAt: new Date(now.getTime() - ms) });

test("limits match the handoff", () => {
  assert.equal(CODE_TTL_MS, 10 * MIN);
  assert.equal(CODE_MAX_WRONG, 5);
  assert.equal(CODE_LOCK_MS, 15 * MIN);
  assert.equal(SETUP_LINK_TTL_MS, 24 * 60 * MIN);
  assert.equal(WELCOME_TTL_MS, 5 * MIN);
});

test("mobile numbers: Egyptian mobiles and the listed Gulf codes", () => {
  assert.equal(signupPhone("+201012345678"), "+201012345678");
  assert.equal(signupPhone("+20 101-234-5678"), "+201012345678");
  assert.equal(signupPhone("+2001012345678"), "+201012345678"); // leading 0 typed
  assert.equal(signupPhone("+201312345678"), null); // 13 is not a mobile prefix
  assert.equal(signupPhone("+20101234567"), null);
  assert.equal(signupPhone("+966512345678"), "+966512345678");
  assert.equal(signupPhone("+9665123"), null);
  assert.equal(signupPhone("+441234567890"), null);
  assert.equal(signupPhone(42), null);
  assert.equal(leadPhone("+2020" + "1012345678"), "+201012345678");
  assert.equal(leadPhone("+441234567890"), "+441234567890");
  assert.equal(leadPhone("+20123"), null);
});

test("codes are 6 digits", () => {
  assert.equal(newCode(() => 0), "100000");
  assert.equal(newCode(() => 0.999999), "999999");
  for (let i = 0; i < 50; i++) assert.match(newCode(), /^\d{6}$/);
});

test("sending codes: 60 seconds apart, 5 per 15 minutes, none while locked", () => {
  assert.deepEqual(sendDecision([], null, now), { ok: true });
  assert.deepEqual(sendDecision([ago(30 * 1000)], null, now), { ok: false, retryIn: 30 });
  assert.deepEqual(sendDecision([ago(61 * 1000)], null, now), { ok: true });
  const five = [1, 2, 3, 4, 5].map((m) => ago(m * MIN));
  assert.deepEqual(sendDecision(five, null, now), { ok: false, retryIn: 10 * 60 });
  assert.deepEqual(sendDecision([ago(16 * MIN), ...five.slice(1)], null, now), { ok: true });
  const lock = new Date(now.getTime() + 14 * MIN);
  assert.deepEqual(sendDecision([], lock, now), { ok: false, retryIn: 14 * 60 });
});

test("name and email rules", () => {
  assert.equal(cleanName("  Mona   Adel "), "Mona Adel");
  assert.equal(cleanName("Mona"), null);
  assert.equal(cleanName("A".repeat(40) + " " + "B".repeat(40)), null);
  assert.equal(cleanEmail(" Mona@Example.COM "), "mona@example.com");
  assert.equal(cleanEmail("mona@example"), null);
  assert.equal(cleanEmail("a".repeat(115) + "@x.com"), null);
});

const good = {
  name: "Mona Adel",
  email: "mona@example.com",
  type: "Apartments or chalets",
  units: "2 to 5",
  city: "Alexandria",
  platforms: ["Airbnb", "Airbnb", "Booking.com"],
  plan: "growth",
  lang: "en",
};

test("sign-up answers: only what the page offers", () => {
  const r = parseSignup(good, settings);
  assert.equal(r.ok, true);
  assert.deepEqual(r.value.platforms, ["Airbnb", "Booking.com"]);
  assert.equal(r.value.kind, "apartment");
  assert.equal(parseSignup({ ...good, city: "<script>" }, settings).field, "city");
  assert.equal(parseSignup({ ...good, units: "Up to 20" }, settings).field, "units");
  assert.equal(parseSignup({ ...good, type: "Hostel", units: "Up to 20" }, settings).ok, true);
  assert.equal(parseSignup({ ...good, platforms: ["Myspace"] }, settings).field, "platforms");
  assert.equal(parseSignup({ ...good, email: "nope" }, settings).field, "email");
  assert.equal(parseSignup({ ...good, lang: "fr" }, settings).value.lang, "ar");
});

test("plan: kept when it fits the property type, else the trial plan", () => {
  assert.equal(trialPlanFor("solo", "apartment", settings), "solo");
  assert.equal(trialPlanFor("hostel", "apartment", settings), "growth");
  assert.equal(trialPlanFor("growth", "hostel", settings), "hostel");
  assert.equal(trialPlanFor(null, "hostel", settings), "hostel");
  assert.equal(trialPlanFor("made-up", "apartment", settings), "growth");
});

test("trial length comes from the settings, 14 when missing", () => {
  assert.equal(trialEndsAt(now, 14).toISOString(), "2026-12-21T12:00:00.000Z");
  assert.equal(trialEndsAt(now, 0).toISOString(), "2026-12-21T12:00:00.000Z");
  assert.equal(trialEndsAt(now, 30).toISOString(), "2027-01-06T12:00:00.000Z");
});

test("talk to us form", () => {
  const lead = { name: "Ali", mobile: "+201012345678", type: "Hostel", city: "Dahab", units: "21 to 50", platforms: [], lang: "en" };
  assert.equal(parseLead(lead).ok, true);
  assert.equal(parseLead({ ...lead, name: "A" }).field, "name");
  assert.equal(parseLead({ ...lead, type: "Castle" }).field, "type");
  assert.equal(parseLead({ ...lead, city: "" }).field, "city");
  assert.equal(parseLead({ ...lead, message: "x".repeat(5000) }).value.message.length, 2000);
});

test("links from the landing page go to the matching app address", () => {
  assert.equal(brokerLinkBase("https://getomnirent.com"), "https://app.getomnirent.com");
  assert.equal(brokerLinkBase("https://www.getomnirent.com"), "https://app.getomnirent.com");
  assert.equal(brokerLinkBase("https://staging.getomnirent.com"), "https://app.staging.getomnirent.com");
  assert.equal(brokerLinkBase("https://app.staging.getomnirent.com"), "https://app.staging.getomnirent.com");
  assert.equal(brokerLinkBase("https://ops.getomnirent.com"), "https://app.getomnirent.com");
  assert.equal(brokerLinkBase("https://omnirent-git-x.vercel.app"), "https://omnirent-git-x.vercel.app/broker");
});

test("set-your-password email: both languages, 24 hours, link escaped", () => {
  for (const lang of ["ar", "en"]) {
    const e = ownerSetupEmail({ lang, to: "m@x.com", firstName: "<b>Mona", link: "https://app.getomnirent.com/set-password?token=a&b" });
    assert.match(e.html, /24/);
    assert.doesNotMatch(e.html, /<b>Mona/);
    assert.match(e.html, /token=a&amp;b/);
    assert.match(e.text, /24/);
  }
});

test("migration is additive and keeps every broker", () => {
  const sql = readFileSync(join(repoRoot, "prisma", "migrations", "20261207120000_landing_signup", "migration.sql"), "utf8");
  assert.doesNotMatch(sql, /DROP TABLE|DROP COLUMN|DELETE FROM/i);
  assert.match(sql, /ALTER COLUMN "mainCityId" DROP NOT NULL/);
  assert.match(sql, /CREATE TABLE "PhoneCode"/);
  assert.match(sql, /CREATE TABLE "Lead"/);
});

test("the site files from the design are all there, with no em dashes or Channex", () => {
  for (const f of ["index.html", "signup.html", "styles.css", "app.js", "signup.js", "i18n.js", "assets/logo-mark.svg"]) {
    const path = join(repoRoot, "public", "site", f);
    assert.ok(existsSync(path), f);
    const text = readFileSync(path, "utf8");
    assert.doesNotMatch(text, /Channex/i, f);
    assert.doesNotMatch(text, /—/, f);
  }
});
