// The three screens Claude Design added on 26 Dec 2026 for gaps found in the
// staging test run: the owner's reset link states (OwnerResetLink), the
// account paused after the trial (AccountPaused) and Ops set-up calls
// (OpsOnbCalls).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { resetLinkState, splitAround, RESET_DICTS, RESET_LINKS_PER_HOUR, REPLACED_WITHIN_MS } from "../lib/reset-link-rules.ts";
import { isPausedOn, pausedAccess, readOnlyDaysLeft, showPaidNotice, pauseDate, daysText, PAUSE_DICTS, READ_ONLY_DAYS } from "../lib/pause-rules.ts";
import {
  callState,
  callDays,
  checkReschedule,
  callShort,
  callCounts,
  info,
  inTab,
  onPage,
  noteText,
  dayLabel,
  TABS,
} from "../lib/onboarding-rules.ts";
import { ONBOARDING_DICTS } from "../lib/onboarding-i18n.ts";

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const keys = (o) => Object.keys(o).sort();

// ---------------------------------------------------------------------------
// Reset link

const facts = (o = {}) => ({ found: true, type: "RESET", expired: false, usedAt: null, nextLinkAt: null, accountActive: true, ...o });

test("reset link: unknown, other link types and inactive accounts are broken", () => {
  assert.equal(resetLinkState(facts({ found: false })), "broken");
  assert.equal(resetLinkState(facts({ type: "SETUP" })), "broken");
  assert.equal(resetLinkState(facts({ accountActive: false })), "broken");
});

test("reset link: unused and in time works; past 60 minutes is expired", () => {
  assert.equal(resetLinkState(facts()), "form");
  assert.equal(resetLinkState(facts({ expired: true })), "expired");
});

test("reset link: used to change the password is 'used', replaced by a newer link is 'expired'", () => {
  const usedAt = new Date("2026-12-26T10:00:00Z");
  assert.equal(resetLinkState(facts({ usedAt })), "used");
  // A newer request a minute later doesn't make it "replaced".
  assert.equal(resetLinkState(facts({ usedAt, nextLinkAt: new Date(usedAt.getTime() + 60_000) })), "used");
  // The newer link made in the same write marks the old one as replaced.
  assert.equal(resetLinkState(facts({ usedAt, nextLinkAt: new Date(usedAt.getTime() + 20) })), "expired");
  assert.equal(resetLinkState(facts({ usedAt, nextLinkAt: new Date(usedAt.getTime() + REPLACED_WITHIN_MS + 1) })), "used");
});

test("reset link texts: same keys in both languages, design wording, email placeholder", () => {
  assert.deepEqual(keys(RESET_DICTS.en), keys(RESET_DICTS.ar));
  assert.equal(RESET_DICTS.en.expiredTitle, "This reset link has expired");
  assert.equal(RESET_DICTS.en.usedTitle, "This link was already used");
  assert.equal(RESET_DICTS.en.brokenTitle, "This link doesn’t work");
  assert.equal(RESET_DICTS.ar.sentTitle, "راجع بريدك");
  assert.equal(RESET_LINKS_PER_HOUR, 3);
  assert.deepEqual(splitAround(RESET_DICTS.en.sentKnown), ["We sent a new link to ", ". It works for 60 minutes. Can’t find it? Check your spam folder."]);
  assert.deepEqual(splitAround("no email"), ["no email", ""]);
});

test("reset page: the replacing link is looked for around the time the old one was marked used", () => {
  // Found on staging: the next newer link can be an older link that was
  // itself replaced, so "the next link after this one" called a replaced link
  // "already used". The lookup must use a window around usedAt.
  const look = src("lib/reset-link.ts");
  assert.match(look, /gte: new Date\(token\.usedAt\.getTime\(\) - REPLACED_WITHIN_MS\)/);
  assert.match(look, /lte: new Date\(token\.usedAt\.getTime\(\) \+ REPLACED_WITHIN_MS\)/);
});

test("reset page: unusable links show the state screen, not a jump to Forgot password", () => {
  const page = src("app/broker/reset-password/page.tsx");
  assert.ok(!page.includes('redirect("/broker/forgot-password")'));
  assert.ok(page.includes("resetPageState(secret)"));
  assert.ok(page.includes("<ResetLinkState"));
  const action = src("app/actions/broker-auth.ts");
  // A typed email always gets "sent", so it can't reveal who has an account.
  assert.match(action, /await sendResetLinkIfAllowed\(email, RESET_LINKS_PER_HOUR\);\s*return "sent";/);
});

// ---------------------------------------------------------------------------
// Paused after the trial

test("paused: only after the trial's last day, and only while no payment covers today", () => {
  assert.equal(isPausedOn({ trialEnd: null, paidUntil: null }, "2026-12-29"), false); // Ops-added broker
  assert.equal(isPausedOn({ trialEnd: "2026-12-28", paidUntil: null }, "2026-12-28"), false); // last day
  assert.equal(isPausedOn({ trialEnd: "2026-12-28", paidUntil: null }, "2026-12-29"), true);
  assert.equal(isPausedOn({ trialEnd: "2026-12-28", paidUntil: "2027-01-27" }, "2026-12-29"), false);
  assert.equal(isPausedOn({ trialEnd: "2026-12-28", paidUntil: "2027-01-27" }, "2027-01-27"), false);
  assert.equal(isPausedOn({ trialEnd: "2026-12-28", paidUntil: "2027-01-27" }, "2027-01-28"), true);
});

test("paused access: edit drops to view except plan and billing; view and none stay", () => {
  const areas = { home: "edit", props: "edit", cal: "edit", chan: "view", book: "edit", guests: "edit", team: "edit", bill: "edit" };
  assert.deepEqual(pausedAccess(areas), { home: "view", props: "view", cal: "view", chan: "view", book: "view", guests: "view", team: "view", bill: "edit" });
  assert.deepEqual(pausedAccess({ ...areas, props: "none" }).props, "none");
  // The input isn't changed.
  assert.equal(areas.props, "edit");
});

test("paused: read-only days count down from the trial's end and never show 0", () => {
  const end = new Date("2026-12-28T12:00:00Z");
  assert.equal(readOnlyDaysLeft(end, new Date("2026-12-28T13:00:00Z")), READ_ONLY_DAYS);
  assert.equal(readOnlyDaysLeft(end, new Date("2027-01-07T13:00:00Z")), 20);
  assert.equal(readOnlyDaysLeft(end, new Date("2027-03-01T13:00:00Z")), 1);
  assert.equal(daysText(30, "en"), "30 more days");
  assert.equal(daysText(1, "en"), "1 more day");
  assert.equal(daysText(30, "ar"), "30 يوماً");
  assert.equal(daysText(5, "ar"), "5 أيام");
  assert.equal(daysText(2, "ar"), "يومين");
});

test("payment received notice: after the trial, within 7 days, not voided", () => {
  const end = new Date("2026-12-28T12:00:00Z");
  const now = new Date("2027-01-02T12:00:00Z");
  assert.equal(showPaidNotice({ createdAt: new Date("2027-01-01T09:00:00Z"), voidedAt: null }, end, now), true);
  assert.equal(showPaidNotice({ createdAt: new Date("2027-01-01T09:00:00Z"), voidedAt: new Date() }, end, now), false);
  assert.equal(showPaidNotice({ createdAt: new Date("2026-12-20T09:00:00Z"), voidedAt: null }, end, now), false); // paid during the trial
  assert.equal(showPaidNotice({ createdAt: new Date("2026-12-29T09:00:00Z"), voidedAt: null }, end, new Date("2027-01-10T12:00:00Z")), false);
  assert.equal(showPaidNotice(null, end, now), false);
});

test("paused texts: same keys in both languages, design wording", () => {
  assert.deepEqual(keys(PAUSE_DICTS.en), keys(PAUSE_DICTS.ar));
  assert.equal(pauseDate("2026-12-28", "en"), "Dec 28");
  assert.equal(pauseDate("2026-12-28", "en", true), "Dec 28, 2026");
  assert.equal(pauseDate("2026-12-28", "ar", true), "28 ديسمبر 2026");
  assert.equal(PAUSE_DICTS.en.cardTitle, "Your account is read-only until you choose a plan");
  assert.equal(PAUSE_DICTS.en.lockedTitle, "Your account is read-only");
});

test("paused: the session applies it, sync holds the queue, and a payment resends", () => {
  const auth = src("lib/broker-auth.ts");
  assert.ok(auth.includes("return withPause(user, broker, accessOf(user, role));"));
  const queue = src("lib/ari-queue.ts");
  assert.match(queue, /if \(await accountPaused\(brokerId, now\)\) return \{ sent: 0, failed: 0, waiting: free\.length \};/);
  const ops = src("app/actions/onboarding.ts");
  assert.equal((ops.match(/if \(saved\.wasPaused\) resumeAfterReply\(input\.brokerId\);/g) ?? []).length, 2);
  // "Call me back" still works while paused.
  assert.ok(src("app/actions/home.ts").includes('current.paused && allows(current.roleAccess.areas, "home", "edit")'));
});

test("suspended by Ops: sign-in says so and offers WhatsApp; a deactivated person keeps the old text", () => {
  const action = src("app/actions/broker-auth.ts");
  assert.ok(action.includes('if (user.broker.status !== "ACTIVE") return { ...state, alert: { kind: "suspended", whatsapp: await supportLink() } };'));
  assert.ok(action.includes('if (user.status !== "ACTIVE") return { ...state, alert: { kind: "deactivated" } };'));
});

// ---------------------------------------------------------------------------
// Ops set-up calls

const T = ONBOARDING_DICTS.en;
const call = (o = {}) => ({ id: "c1", day: "2026-12-27", time: "14:00", lang: "ar", status: "booked", booked: "2026-12-24", ...o });
const account = (o = {}) => ({
  id: "a1",
  name: "Nile Stays",
  owner: "Karim Fawzy",
  mobile: "0100 123 4567",
  hostel: false,
  city: "",
  units: 4,
  signed: "2026-12-20",
  step: 2,
  stepSince: "2026-12-26",
  waiting: null,
  trialEnd: "2027-01-03",
  live: null,
  paidUntil: null,
  c2: null,
  c9: null,
  ownerId: null,
  call: null,
  ...o,
});

test("call state: today, booked later, passed unmarked, missed, done", () => {
  const today = "2026-12-27";
  assert.equal(callState(call(), today), "today");
  assert.equal(callState(call({ day: "2026-12-29" }), today), "booked");
  assert.equal(callState(call({ day: "2026-12-26" }), today), "passed");
  assert.equal(callState(call({ status: "missed", day: "2026-12-26" }), today), "missed");
  assert.equal(callState(call({ status: "done" }), today), "done");
});

test("reschedule days: 7 days from today, no Fridays", () => {
  const days = callDays("2026-12-27"); // a Sunday
  assert.deepEqual(days, ["2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-02", "2027-01-03"]);
});

test("reschedule checks: same time, a past time today, unknown day or time", () => {
  const today = "2026-12-27";
  assert.deepEqual(checkReschedule({ day: "2026-12-27", time: "14:00" }, call(), today, "09:00"), { ok: false, error: "same" });
  assert.deepEqual(checkReschedule({ day: "2026-12-27", time: "12:00" }, call(), today, "13:10"), { ok: false, error: "past" });
  assert.deepEqual(checkReschedule({ day: "2027-01-01", time: "12:00" }, call(), today, "09:00"), { ok: false, error: "invalid" }); // Friday
  assert.deepEqual(checkReschedule({ day: "2026-12-28", time: "09:30" }, call(), today, "09:00"), { ok: false, error: "invalid" });
  assert.deepEqual(checkReschedule({ day: "2026-12-28", time: "14:00" }, call(), today, "09:00"), { ok: true, day: "2026-12-28", time: "14:00" });
  // A missed call can be moved to its old time.
  assert.equal(checkReschedule({ day: "2026-12-28", time: "14:00" }, call({ status: "missed", day: "2026-12-28" }), today, "09:00").ok, true);
});

test("call labels in the table", () => {
  const today = "2026-12-27";
  assert.equal(callShort(call(), today, "en"), "Today 14:00 · Arabic");
  assert.equal(callShort(call({ day: "2026-12-28", lang: "en" }), today, "en"), "Tomorrow 14:00 · English");
  assert.equal(callShort(call({ day: "2026-12-29" }), today, "en"), "Tue, Dec 29 14:00 · Arabic");
  assert.equal(callShort(call({ status: "missed", day: "2026-12-26" }), today, "en"), "Missed · Sat, Dec 26");
  assert.equal(callShort(call({ status: "done" }), today, "en"), "Done");
  assert.equal(dayLabel("2026-12-27", today, "en"), "Today · Sun, Dec 27");
  assert.equal(dayLabel("2026-12-28", today, "ar"), "غداً · الاثنين 28 ديسمبر");
});

test("calls need action: today's call, a missed call, an unmarked past call; done ones don't", () => {
  const today = "2026-12-27";
  assert.ok(info(account({ call: call() }), today, T).acts.includes("Set-up call today at 14:00"));
  assert.ok(info(account({ call: call({ status: "missed" }) }), today, T).acts.includes(T.actCallMissed));
  assert.ok(info(account({ call: call({ day: "2026-12-26" }) }), today, T).acts.some((x) => x.startsWith("Set-up call on Sat, Dec 26")));
  assert.equal(info(account({ call: call({ status: "done" }) }), today, T).acts.length, 0);
  assert.equal(info(account({ call: call({ day: "2026-12-29" }) }), today, T).acts.length, 0);
});

test("Set-up calls tab: open calls only, and they keep a live account on the page", () => {
  assert.ok(TABS.includes("calls"));
  const today = "2026-12-27";
  const open = account({ call: call() });
  const done = account({ call: call({ status: "done" }) });
  assert.equal(inTab("calls", open, info(open, today, T)), true);
  assert.equal(inTab("calls", done, info(done, today, T)), false);
  assert.equal(inTab("calls", account(), info(account(), today, T)), false);
  const liveLong = account({ live: "2026-11-01", paidUntil: "2027-06-01", call: call({ status: "missed" }) });
  assert.equal(onPage(liveLong, info(liveLong, today, T)), true);
  assert.deepEqual(callCounts([{ a: open }, { a: done }, { a: account({ call: call({ status: "missed" }) }) }], today), { today: 1, missed: 1 });
});

test("call timeline notes read in both languages", () => {
  const plan = (id) => id;
  assert.equal(noteText({ kind: "call", out: "booked", day: "2026-12-27", time: "14:00" }, "en", plan), "Owner booked a set-up call from Home for Sun, Dec 27 14:00.");
  assert.equal(noteText({ kind: "call", out: "missed", why: "noans" }, "en", plan), "Call missed: the owner didn’t answer.");
  assert.equal(noteText({ kind: "call", out: "moved", day: "2026-12-28", time: "11:00" }, "ar", plan), "تغيّر موعد المكالمة إلى الاثنين 28 ديسمبر 11:00.");
  assert.equal(noteText({ kind: "call", out: "done", note: "Linked Airbnb." }, "en", plan), "Set-up call done. Linked Airbnb.");
});

test("onboarding texts keep the same keys in both languages", () => {
  assert.deepEqual(keys(ONBOARDING_DICTS.en), keys(ONBOARDING_DICTS.ar));
});

test("My profile › Change password: the hourly limit says so instead of a generic error", () => {
  // Found while running scenario 10.11 on staging: after 3 links in an hour
  // the button showed "Something went wrong".
  const team = src("lib/team-data.ts");
  const fn = team.slice(team.indexOf("export async function sendPasswordLink"), team.indexOf("export async function signOutOtherDevices"));
  assert.match(fn, /if \(recent >= RESET_LINKS_PER_HOUR\) return \{ ok: false, error: RESET_DICTS\[lang\]\.limit \};/);
  assert.ok(!fn.includes("error: t.failed"));
});

test("owner menu: Reviews is hidden when the plan doesn't include it", () => {
  // Ossama, 27 Dec 2026: hide pages the plan doesn't pay for, instead of
  // showing the upgrade page from the menu.
  const shell = src("components/broker/BrokerShell.tsx");
  assert.match(shell, /areas\[SECTION_AREA\[l\.key\]\] !== "none" && \(l\.key !== "reviews" \|\| reviews\)/);
  assert.equal((shell.match(/reviews=\{reviews\}/g) || []).length, 2, "desktop menu and phone menu");
  const menu = src("lib/plan-menu.ts");
  assert.match(menu, /accountModules\(site, \{[^}]*\}, now\)\.reviews/);
});
