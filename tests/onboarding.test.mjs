// Ops › Onboarding, offline payments and the set-password link states
// (Claude Design v96): who is on the page and what each account needs, the
// day 2 and day 9 check-ins, the trial and paid periods, the three forms'
// checks, the timeline wording, both languages, the module and migration,
// that every Ops action checks the Onboarding module, and which screen a
// set-password link shows.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  addMonths,
  checkCheckin,
  checkPayment,
  counts,
  dateText,
  defaultKind,
  extendedTrialEnd,
  inTab,
  info,
  localMobile,
  matches,
  metaText,
  noteText,
  onPage,
  paidPeriod,
  stepText,
  stepWidth,
  toCents,
  trialText,
} from "../lib/onboarding-rules.ts";
import { ONBOARDING_DICTS } from "../lib/onboarding-i18n.ts";
import { LINK_DICTS, linkState, maskEmail } from "../lib/password-link-rules.ts";
import { HOME_DICTS } from "../lib/home-i18n.ts";
import { MODULES } from "../lib/modules.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(root + p, "utf8");
const en = ONBOARDING_DICTS.en;
const TODAY = "2026-12-09";

// An apartment owner setting up, as on the design (Nile Stays).
const acc = (over = {}) => ({
  id: "a1",
  name: "Nile Stays",
  owner: "Karim Fawzy",
  mobile: "0100 123 4567",
  hostel: false,
  city: "Cairo",
  units: 6,
  signed: "2026-12-07",
  step: 2,
  stepSince: "2026-12-08",
  waiting: null,
  trialEnd: "2026-12-21",
  live: null,
  paidUntil: null,
  c2: null,
  c9: null,
  ownerId: null,
  ...over,
});
const at = (a) => info(a, TODAY, en);

test("an account setting up on time needs nothing", () => {
  const i = at(acc());
  assert.deepEqual(i.acts, []);
  assert.equal(i.needs, false);
  assert.equal(i.c2, "na");
  assert.equal(i.trialLeft, 12);
  assert.equal(trialText(acc(), i, "en"), "Trial: 12 days left");
  assert.equal(stepText(acc(), i, "en"), "3 of 6 · Prices and rules");
  assert.equal(stepWidth(acc()), 33);
});

test("day 2 and day 9 check-ins: go-live day is day 1", () => {
  // Went live Dec 8: day 2 is Dec 9 (today), day 9 is Dec 16.
  const a = acc({ live: "2026-12-08", step: 4 });
  const i = at(a);
  assert.equal(i.liveDay, 2);
  assert.equal(i.c2, "today");
  assert.equal(i.c9, "later");
  assert.deepEqual(i.acts, ["Day 2 check-in due today"]);
  assert.equal(stepText(a, i, "en"), "Live · day 2");
  assert.equal(stepWidth(a), 100);

  // Live Nov 26: day 2 overdue unless logged, day 9 (Dec 4) 5 days overdue.
  const late = at(acc({ live: "2025-11-26".replace("2025", "2026"), c2: "done" }));
  assert.equal(late.c2, "done");
  assert.equal(late.c9, "overdue");
  assert.ok(late.acts.includes("Day 9 check-in 5 day overdue"));
  assert.equal(at(acc({ live: "2026-12-06" })).c2, "overdue");
  assert.equal(at(acc({ live: "2026-11-26", c9: "missed" })).c9, "missed");
});

test("trial ending, ended and paid", () => {
  const ending = at(acc({ trialEnd: "2026-12-11" }));
  assert.ok(ending.trialEnding);
  assert.ok(ending.acts.includes("Trial ends in 2 days"));

  const ended = acc({ trialEnd: "2026-12-04", live: "2026-11-26", c2: "done", c9: "missed" });
  const i = at(ended);
  assert.ok(i.paused);
  assert.deepEqual(i.acts, ["Trial ended, sync paused"]);
  assert.equal(trialText(ended, i, "en"), "Trial ended Dec 4, 2026 · sync paused");

  const paid = acc({ trialEnd: "2026-12-08", paidUntil: "2027-06-08", live: "2026-11-30", c2: "done" });
  const p = at(paid);
  assert.ok(p.paid && !p.paused && !p.trialEnding);
  assert.equal(trialText(paid, p, "en"), "Paid until Jun 8, 2027");
  assert.equal(trialText(paid, p, "ar"), "مدفوع حتى 8 يونيو 2027");

  // A paid period that ran out counts as ended again.
  assert.ok(at(acc({ trialEnd: "2026-10-01", paidUntil: "2026-12-08" })).paused);
});

test("stuck on a step, or waiting for a platform, for 3 days or more", () => {
  assert.deepEqual(at(acc({ step: 4, stepSince: "2026-12-07" })).acts, []);
  assert.deepEqual(at(acc({ step: 4, stepSince: "2026-12-06" })).acts, ["Stuck on “Check before going live” for 3 days"]);
  assert.deepEqual(at(acc({ step: 3, stepSince: "2026-12-05", waiting: "Booking.com" })).acts, ["Waiting for Booking.com for 4 days"]);
  assert.equal(stepText(acc({ step: 3, waiting: "Booking.com" }), at(acc()), "en"), "4 of 6 · Waiting for Booking.com");
  // Live accounts are never "stuck".
  assert.deepEqual(at(acc({ live: "2026-12-03", stepSince: "2026-11-01", c2: "done" })).acts, []);
});

test("who is on the page and in each tab", () => {
  const setting = acc();
  const day10 = acc({ live: "2026-11-30", c2: "done", c9: "done", trialEnd: "2026-12-30" });
  const day11 = acc({ live: "2026-11-29", c2: "done", c9: "done", trialEnd: "2026-12-30" });
  const paidLate = acc({ live: "2026-11-15", c2: "done", c9: "done", trialEnd: "2026-11-24", paidUntil: "2027-05-24" });
  const endedLate = acc({ live: "2026-11-15", c2: "done", c9: "done", trialEnd: "2026-11-24" });
  assert.ok(onPage(setting, at(setting)));
  assert.ok(onPage(day10, at(day10)));
  assert.ok(!onPage(day11, at(day11)), "more than 10 days live and nothing due: off the page");
  assert.ok(!onPage(paidLate, at(paidLate)));
  assert.ok(onPage(endedLate, at(endedLate)), "trial ended unpaid stays on the page");

  assert.ok(inTab("setup", setting, at(setting)));
  assert.ok(!inTab("first10", setting, at(setting)));
  assert.ok(inTab("first10", day10, at(day10)));
  assert.ok(inTab("trial", endedLate, at(endedLate)));
  assert.ok(inTab("action", endedLate, at(endedLate)));
  assert.ok(!inTab("action", setting, at(setting)));
  assert.ok(inTab("all", setting, at(setting)));

  const list = [setting, day10, endedLate].map((a) => ({ a, i: at(a) }));
  const c = counts(list, TODAY);
  assert.deepEqual([c.act, c.fresh, c.live, c.paid], [1, 3, 2, 0]);
  assert.deepEqual(c.tabs, { action: 1, calls: 0, setup: 1, first10: 1, trial: 1, all: 3 });
});

test("search by account, owner or mobile, ignoring spaces", () => {
  assert.ok(matches(acc(), "nile"));
  assert.ok(matches(acc(), "KARIM"));
  assert.ok(matches(acc(), "01001234567"));
  assert.ok(matches(acc(), "0100 123"));
  assert.ok(!matches(acc(), "zamalek"));
  assert.ok(matches(acc(), "  "));
  assert.equal(localMobile("+201001234567"), "0100 123 4567");
  assert.equal(localMobile("+447700900123"), "+447700900123");
});

test("the check-in dialog starts on the check-in that is due, and needs a note for 'needs help'", () => {
  assert.equal(defaultKind(at(acc({ live: "2026-12-08" }))), "d2");
  assert.equal(defaultKind(at(acc({ live: "2026-11-26", c2: "done" }))), "d9");
  assert.equal(defaultKind(at(acc())), "");
  assert.deepEqual(checkCheckin({ kind: "", out: "", note: "" }, en), { kind: en.errKind, out: en.errOut });
  assert.deepEqual(checkCheckin({ kind: "d2", out: "help", note: "  " }, en), { note: en.errNote });
  assert.deepEqual(checkCheckin({ kind: "other", out: "noans", note: "" }, en), {});
  assert.deepEqual(checkCheckin({ kind: "d5", out: "ok", note: "" }, en), { kind: en.errKind });
});

test("offline payment: every field is checked, a reference needed for every method (design v106)", () => {
  const plans = ["solo", "growth", "business", "hostel"];
  const ok = { plan: "growth", units: "6", months: "6", amount: "3000", paidOn: TODAY, method: "bank", ref: "TRX-1" };
  assert.deepEqual(checkPayment(ok, plans, TODAY, en), {});
  // Design v106 changed this deliberately: cash needs a reference too.
  assert.deepEqual(checkPayment({ ...ok, method: "cash", ref: "" }, plans, TODAY, en), { ref: en.errRef });
  assert.deepEqual(checkPayment({ ...ok, ref: " " }, plans, TODAY, en), { ref: en.errRef });
  assert.deepEqual(checkPayment({ ...ok, paidOn: "2026-12-10" }, plans, TODAY, en), { paidOn: en.errFuture });
  assert.deepEqual(checkPayment({ ...ok, paidOn: "" }, plans, TODAY, en), { paidOn: en.errPaidOn });
  assert.deepEqual(checkPayment({ ...ok, paidOn: "2026-02-30" }, plans, TODAY, en), { paidOn: en.errPaidOn });
  assert.deepEqual(checkPayment({ ...ok, plan: "gold" }, plans, TODAY, en), { plan: en.errPlan });
  for (const units of ["0", "1.5", "-2", "", "abc"]) assert.ok(checkPayment({ ...ok, units }, plans, TODAY, en).units, units);
  for (const months of ["2", "", "6.0", "24"]) assert.ok(checkPayment({ ...ok, months }, plans, TODAY, en).months, months);
  for (const amount of ["0", "-5", "1.234", "", "abc", "1e3"]) assert.ok(checkPayment({ ...ok, amount }, plans, TODAY, en).amount, amount);
  assert.deepEqual(checkPayment({ ...ok, amount: "1500.50" }, plans, TODAY, en), {});
  // Stored in piastres in a 32-bit column: 8+ digit amounts would overflow it.
  assert.ok(checkPayment({ ...ok, amount: "12345678" }, plans, TODAY, en).amount, "8 digits refused");
  assert.deepEqual(checkPayment({ ...ok, amount: "9999999.99" }, plans, TODAY, en), {});
  assert.ok(toCents("9999999.99") < 2 ** 31, "largest amount fits the column");
  assert.ok(checkPayment({ ...ok, method: "card" }, plans, TODAY, en).method);
  assert.equal(toCents("1500.5"), 150050);
  assert.equal(toCents("1500.05"), 150005);
  assert.equal(toCents("3000"), 300000);
});

test("the paid period starts after the trial or current period, or today", () => {
  // Trial ends Dec 11 (still on): 6 months from Dec 12 to Jun 11.
  assert.deepEqual(paidPeriod({ trialEnd: "2026-12-11", paidUntil: null }, 6, TODAY), { from: "2026-12-12", until: "2027-06-11" });
  // Trial already ended: from today.
  assert.deepEqual(paidPeriod({ trialEnd: "2026-12-04", paidUntil: null }, 1, TODAY), { from: "2026-12-09", until: "2027-01-08" });
  // Renewal: the day after the current paid period.
  assert.deepEqual(paidPeriod({ trialEnd: "2026-11-24", paidUntil: "2027-05-24" }, 12, TODAY), { from: "2027-05-25", until: "2028-05-24" });
  // Month ends don't spill into the next month.
  assert.equal(addMonths("2027-01-31", 1), "2027-02-28");
  assert.equal(addMonths("2028-01-31", 1), "2028-02-29");
});

test("extending a trial counts from its end, or from today once it ended", () => {
  assert.equal(extendedTrialEnd("2026-12-12", 7, TODAY), "2026-12-19");
  assert.equal(extendedTrialEnd("2026-12-04", 3, TODAY), "2026-12-12");
  assert.equal(extendedTrialEnd(TODAY, 14, TODAY), "2026-12-23");
});

test("timeline notes read the same as on the design, in both languages", () => {
  const plan = (id) => ({ growth: "Growth" })[id] ?? id;
  assert.equal(noteText({ kind: "checkin", check: "d2", out: "ok", note: "Asked for help with weekend prices." }, "en", plan), "Day 2: all good. Asked for help with weekend prices.");
  assert.equal(noteText({ kind: "checkin", check: "d9", out: "noans", note: "" }, "en", plan), "Day 9: no answer");
  assert.equal(
    noteText({ kind: "payment", amountCents: 300000, method: "bank", plan: "growth", months: 6, until: "2027-06-11" }, "en", plan),
    "Paid EGP 3,000 (Bank transfer) for Growth, 6 months. Active until Jun 11, 2027.",
  );
  assert.equal(noteText({ kind: "trial", until: "2026-12-19" }, "ar", plan), "مُدّدت التجربة حتى 19 ديسمبر 2026.");
  assert.equal(noteText({ kind: "callback" }, "en", plan), en.nCallback);
  assert.equal(dateText("2026-12-09", "ar"), "9 ديسمبر 2026");
  assert.equal(metaText(acc(), "en"), "Cairo · Apartments · 6 units");
  assert.equal(metaText(acc({ hostel: true, units: 52, city: "" }), "ar"), "هوستل · 52 سريراً وغرفة");
});

test("both languages have every Onboarding and password-link word, filled the same way", () => {
  for (const dicts of [ONBOARDING_DICTS, LINK_DICTS]) {
    assert.deepEqual(Object.keys(dicts.ar).sort(), Object.keys(dicts.en).sort());
    for (const k of Object.keys(dicts.en)) {
      const a = JSON.stringify(dicts.ar[k]).match(/\{\w+\}/g)?.sort() ?? [];
      const e = JSON.stringify(dicts.en[k]).match(/\{\w+\}/g)?.sort() ?? [];
      assert.deepEqual(a, e, k);
    }
  }
  assert.equal(ONBOARDING_DICTS.ar.steps.length, 6);
  for (const k of ["planTitle", "planTrial", "planPay", "planWhatsapp", "planCall", "planCalled"]) {
    assert.ok(HOME_DICTS.en[k] && HOME_DICTS.ar[k], k);
  }
});

test("Onboarding is a module, granted to Super Admin by its migration", () => {
  assert.ok(MODULES.some((m) => m.key === "onboarding"));
  const sql = read("prisma/migrations/20261210120000_ops_onboarding/migration.sql");
  assert.match(sql, /'module_onboarding', 'onboarding'/);
  assert.match(sql, /SELECT 'role_super_admin', "id" FROM "Module"/);
  assert.doesNotMatch(sql, /DROP |DELETE FROM|ALTER COLUMN|RENAME/i, "additive only");
  for (const col of ["paidUntil", "opsOwnerId", "checkinDay2", "checkinDay9", "setupStep", "setupStepSince", "setupWaiting"]) assert.match(sql, new RegExp(`"${col}"`));
  assert.match(sql, /CREATE TABLE "OnboardingNote"/);
  assert.match(sql, /CREATE TABLE "BrokerPayment"/);
});

test("every Onboarding action checks the module before doing anything", () => {
  const src = read("app/actions/onboarding.ts");
  assert.match(src, /^"use server";/);
  // Design v106: changes need "view and act"; payments are their own module.
  assert.match(src, /canAct\(user\.actKeys, "onboarding"\)/);
  assert.match(src, /canAct\(user\.actKeys, "payments"\)/);
  const bodies = src.split(/\nexport async function /).slice(1);
  // 5 from v96 and v106, plus the 3 set-up call actions (Claude Design OpsOnbCalls).
  assert.equal(bodies.length, 8);
  for (const b of bodies) {
    const name = b.slice(0, b.indexOf("("));
    const who = /^(recordPayment|voidOfflinePayment)$/.test(name) ? "payer" : "manager";
    assert.match(b, new RegExp(`\\): Promise<[^\\n]*\\{\\n\\s*const me = await ${who}\\(\\);\\s*\\n\\s*if \\(!me\\) return signedOut;`), name);
    assert.match(b, /isRowId\(input\?\.brokerId\)/, `${name} checks the account id`);
  }
  // The checks run again on the server, not only in the browser.
  assert.match(src, /checkPayment\(/);
  assert.match(src, /checkCheckin\(/);
  // The page itself is hidden from roles without the module, and so is the badge.
  assert.match(read("app/onboarding/page.tsx"), /canAccess\(me\.moduleKeys, "onboarding"\)/);
  assert.match(read("components/ops/AppShell.tsx"), /canAccess\(user\.moduleKeys, "onboarding"\) \? await needsActionCount/);
});

test("only Onboarding people can be made team owner, and only trial accounts are touched", () => {
  const src = read("lib/onboarding-data.ts");
  const owner = src.slice(src.indexOf("export async function saveOwner"));
  assert.match(owner, /module: \{ key: "onboarding" \}/);
  assert.match(src, /const onTrial = \{ trialEndsAt: \{ not: null \}, status: "ACTIVE" \}/);
  assert.match(src.slice(src.indexOf("async function account(")), /where: \{ id: brokerId, \.\.\.onTrial \}/);
  // Extending is for unpaid accounts only.
  assert.match(src.slice(src.indexOf("export async function saveExtension")), /if \(!found \|\| found\.i\.paid\) return null;/);
});

test("set-password link: which screen shows", () => {
  const base = { found: true, type: "SETUP", expired: false, used: false, hasPassword: false, brokerActive: true, userActive: true };
  assert.equal(linkState(base), "form");
  assert.equal(linkState({ ...base, expired: true }), "expired");
  assert.equal(linkState({ ...base, used: true }), "expired", "replaced by a newer link: send another");
  assert.equal(linkState({ ...base, used: true, hasPassword: true }), "used");
  assert.equal(linkState({ ...base, found: false }), "invalid");
  assert.equal(linkState({ ...base, brokerActive: false }), "invalid");
  assert.equal(linkState({ ...base, type: "RESET" }), "invalid");
  const invite = { ...base, type: "INVITE", userActive: false };
  assert.equal(linkState(invite), "form");
  assert.equal(linkState({ ...invite, expired: true }), "inviteExpired");
  assert.equal(linkState({ ...invite, used: true, hasPassword: true, userActive: true }), "used");
  assert.equal(maskEmail("karim@nilestays.com"), "k•••@nilestays.com");
  assert.equal(maskEmail("nope"), "•••");
});

test("a new password link: owners only, 3 an hour, never for someone with a password", () => {
  const src = read("lib/password-link.ts");
  const send = src.slice(src.indexOf("export async function sendNewPasswordLink"));
  assert.match(send, /token\.type !== "SETUP"/);
  assert.match(send, /passwordHash \|\| token\.brokerUser\.status !== "ACTIVE"\) return "used"/);
  assert.match(send, /if \(recent >= LINKS_PER_HOUR\) return "limit"/);
  // The new link goes to the email on the account, never one from the browser.
  assert.match(send, /email: token\.brokerUser\.email/);
  assert.match(read("app/actions/broker-auth.ts"), /export async function brokerSendNewLink\(token: unknown\)/);
});

test("Home's Choose your plan opens the dialog, and Call me back reaches Ops", () => {
  const app = read("app/broker/(home)/HomeApp.tsx");
  assert.match(app, /onClick=\{\(\) => setDlg\("plan"\)\}/);
  assert.match(app, /function PlanDialog/);
  const actions = read("app/actions/home.ts");
  assert.match(actions.slice(actions.indexOf("export async function askCallBack")), /requestCallback\(current\.broker\.id/);
});
