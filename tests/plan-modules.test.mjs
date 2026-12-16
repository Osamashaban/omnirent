// Plans with modules (Claude Design v105): what each plan includes, extras
// added by Ops for one account, the team limit, and the Channex cost.

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  accountModules,
  addDaysIso,
  cairoDay,
  extraActive,
  extraBlock,
  planCost,
  readExtras,
  readPlanModules,
  teamFull,
} from "../lib/plan-modules.ts";

const settings = (extras = [], plans = undefined) => ({
  plans: plans ?? [
    { id: "solo", modules: { waAlerts: true, team: 1, reviews: false } },
    { id: "growth", modules: { waAlerts: true, team: 10, reviews: false } },
    { id: "business", modules: { waAlerts: true, team: 0, reviews: true } },
  ],
  extras,
  trialPlan: "growth",
  hostelTrialPlan: "hostel",
});
const now = new Date("2026-12-16T10:00:00Z");

test("starting modules: only Business has Reviews; Growth's team is 10", () => {
  assert.deepEqual(readPlanModules("business", null), { waAlerts: true, team: 0, reviews: true });
  assert.deepEqual(readPlanModules("growth", null), { waAlerts: true, team: 10, reviews: false });
  assert.equal(readPlanModules("solo", null).team, 1);
  assert.equal(readPlanModules("hostel", null).team, 3);
});

test("stored modules win over the starting values; bad values fall back", () => {
  assert.equal(readPlanModules("growth", { reviews: true }).reviews, true);
  assert.equal(readPlanModules("growth", { team: 7 }).team, 10);
  assert.equal(readPlanModules("growth", { waAlerts: "yes" }).waAlerts, true);
});

test("an account gets its plan's modules", () => {
  const m = accountModules(settings(), { id: "b1", planId: "business", propertyKind: "apartment" }, now);
  assert.equal(m.reviews, true);
  assert.deepEqual(m.fromExtra, {});
  const g = accountModules(settings(), { id: "b1", planId: "growth", propertyKind: "apartment" }, now);
  assert.equal(g.reviews, false);
});

test("an account without a plan uses the trial plan for its kind", () => {
  assert.equal(accountModules(settings(), { id: "b1", planId: null, propertyKind: "apartment" }, now).planId, "growth");
  assert.equal(accountModules(settings(), { id: "b1", planId: null, propertyKind: "hostel" }, now).planId, "hostel");
});

test("an extra adds Reviews to one account until its end day, then stops", () => {
  const extras = [{ id: "x1", brokerId: "b1", module: "reviews", until: "2027-03-16", byName: "Ops", note: "", createdAt: "" }];
  const on = accountModules(settings(extras), { id: "b1", planId: "growth", propertyKind: "apartment" }, now);
  assert.equal(on.reviews, true);
  assert.equal(on.fromExtra.reviews, "2027-03-16");
  // Another account doesn't get it.
  assert.equal(accountModules(settings(extras), { id: "b2", planId: "growth", propertyKind: "apartment" }, now).reviews, false);
  // Still on all of the last day in Cairo, off the day after.
  assert.equal(accountModules(settings(extras), { id: "b1", planId: "growth", propertyKind: "apartment" }, new Date("2027-03-16T21:00:00Z")).reviews, true);
  assert.equal(accountModules(settings(extras), { id: "b1", planId: "growth", propertyKind: "apartment" }, new Date("2027-03-16T23:00:00Z")).reviews, false);
});

test("an extra with no end day keeps working", () => {
  assert.equal(extraActive({ until: "" }, "2030-01-01"), true);
  assert.equal(extraActive({ until: "2026-12-15" }, "2026-12-16"), false);
});

test("an extra already in the plan doesn't show as an extra", () => {
  const extras = [{ id: "x1", brokerId: "b1", module: "reviews", until: "", byName: "", note: "", createdAt: "" }];
  const m = accountModules(settings(extras), { id: "b1", planId: "business", propertyKind: "apartment" }, now);
  assert.equal(m.reviews, true);
  assert.equal(m.fromExtra.reviews, undefined);
});

test("bad extras are dropped when read", () => {
  const x = readExtras([null, { id: "a", brokerId: "b", module: "inbox" }, { id: "a", brokerId: "b", module: "reviews", until: "Mar 16" }]);
  assert.equal(x.length, 1);
  assert.equal(x[0].until, "");
  assert.deepEqual(readExtras("nope"), []);
});

test("Ops can't add an extra the plan has, a second one, or for no account", () => {
  const today = "2026-12-16";
  const growth = readPlanModules("growth", null);
  assert.equal(extraBlock({ brokerId: "b1", module: "reviews" }, null, [], today), "noAccount");
  assert.equal(extraBlock({ brokerId: "b1", module: "waAlerts" }, growth, [], today), "inPlan");
  assert.equal(extraBlock({ brokerId: "b1", module: "reviews" }, growth, [{ brokerId: "b1", module: "reviews", until: "" }], today), "hasExtra");
  assert.equal(extraBlock({ brokerId: "b1", module: "reviews" }, growth, [{ brokerId: "b1", module: "reviews", until: "2026-12-01" }], today), null);
  assert.equal(extraBlock({ brokerId: "b1", module: "reviews" }, growth, [], today), null);
});

test("team limit: 0 means any size", () => {
  assert.equal(teamFull(1, 0), false);
  assert.equal(teamFull(1, 1), true);
  assert.equal(teamFull(10, 9), false);
  assert.equal(teamFull(10, 10), true);
  assert.equal(teamFull(0, 500), false);
});

test("Channex cost per unit: $0.50, plus $0.50 with Reviews", () => {
  assert.equal(planCost({ waAlerts: true, team: 1, reviews: false }), 0.5);
  assert.equal(planCost({ waAlerts: true, team: 0, reviews: true }), 1);
});

test("Cairo day and adding days", () => {
  assert.equal(cairoDay(new Date("2026-12-16T22:30:00Z")), "2026-12-17");
  assert.equal(addDaysIso("2026-12-16", 90), "2027-03-16");
});
