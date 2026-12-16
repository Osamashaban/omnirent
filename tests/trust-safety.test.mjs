// Claude Design v106 "Honest and safe": Ops access levels and invites,
// expected payment amounts and voids, staging WhatsApp, the one sync status,
// safe manual bookings, booking stages and the checks before publishing.

import { test } from "node:test";
import assert from "node:assert/strict";

import { canAct, roleWithinAccess } from "../lib/access.ts";
import { checkInviteEmail, canApproveInvite, canCancelInvite } from "../lib/user-rules.ts";
import { expectedCents, replayPayments, checkPayment } from "../lib/onboarding-rules.ts";
import { ONBOARDING_DICTS } from "../lib/onboarding-i18n.ts";
import { deliverTo } from "../lib/whatsapp.ts";
import { unitSync, combineSync, savedMessage, saveLabel, bookingSource, clashCause, syncLabel, SYNC_DICTS } from "../lib/sync-status.ts";
import { farFromRate, bookingFees, lifeStage, stageActions, attentionFor } from "../lib/booking-safety.ts";
import { findClash } from "../lib/booking-rules.ts";
import { reviewChecks, openChecks, cleanOk, unitsHold } from "../lib/review-checks.ts";
import { blankForm, blankRate, blankUnit } from "../lib/property-rules.ts";

test("access: view is not act, nobody grants more than they have", () => {
  assert.equal(canAct(["payments"], "payments"), true);
  assert.equal(canAct(["onboarding"], "payments"), false);
  assert.equal(canAct(null, "payments"), false);
  assert.equal(roleWithinAccess({ payments: "view" }, { payments: "act" }, false), true);
  assert.equal(roleWithinAccess({ payments: "act" }, { payments: "view" }, false), false);
  assert.equal(roleWithinAccess({ leads: "view" }, {}, false), false);
  assert.equal(roleWithinAccess({ leads: "act" }, {}, true), true);
});

test("invites: company emails only, outside emails need a second Super Admin", () => {
  assert.equal(checkInviteEmail("sara@getomnirent.com", false), "ok");
  assert.equal(checkInviteEmail("Sara@GetOmnirent.com ", false), "ok");
  assert.equal(checkInviteEmail("sara@gmail.com", false), "outsideDomain");
  assert.equal(checkInviteEmail("sara@gmail.com", true), "needsApproval");
  assert.equal(checkInviteEmail("x@getomnirent.com.evil.com", true), "needsApproval");
  const invite = { approvalNeeded: true, requestedById: "u1", status: "INVITED" };
  assert.equal(canApproveInvite({ id: "u1", isSuperAdmin: true }, invite), false, "not your own request");
  assert.equal(canApproveInvite({ id: "u2", isSuperAdmin: false }, invite), false);
  assert.equal(canApproveInvite({ id: "u2", isSuperAdmin: true }, invite), true);
  assert.equal(canApproveInvite({ id: "u2", isSuperAdmin: true }, { ...invite, status: "ACTIVE" }), false);
  assert.equal(canCancelInvite({ status: "INVITED", hasPassword: false }), true);
  assert.equal(canCancelInvite({ status: "INVITED", hasPassword: true }), false);
  assert.equal(canCancelInvite({ status: "ACTIVE", hasPassword: true }), false);
});

test("payments: expected amount, reason for a difference, replay after a void", () => {
  assert.equal(expectedCents(300, 2, 6, 15), 360000);
  assert.equal(expectedCents(300, 2, 12, 15), 612000);
  assert.equal(expectedCents(null, 2, 6, 15), null);
  const t = ONBOARDING_DICTS.en;
  const f = { plan: "p", units: "2", months: "6", amount: "3600", method: "cash", paidOn: "2026-12-10", ref: "R-1", why: "" };
  assert.deepEqual(checkPayment(f, ["p"], "2026-12-16", t, 360000), {});
  assert.ok(checkPayment({ ...f, ref: "" }, ["p"], "2026-12-16", t, 360000).ref, "cash needs a reference too");
  assert.ok(checkPayment({ ...f, amount: "3000" }, ["p"], "2026-12-16", t, 360000).why);
  assert.deepEqual(checkPayment({ ...f, amount: "3000", why: "Agreed discount" }, ["p"], "2026-12-16", t, 360000), {});
  const r = replayPayments("2026-12-31", [
    { id: "a", months: 1, recordedOn: "2026-12-10" },
    { id: "b", months: 1, recordedOn: "2026-12-11" },
  ]);
  assert.deepEqual(r.periods.a, { from: "2027-01-01", until: "2027-01-31" });
  assert.deepEqual(r.periods.b, { from: "2027-02-01", until: "2027-02-28" });
  assert.equal(r.paidUntil, "2027-02-28");
  assert.equal(replayPayments("2026-12-31", []).paidUntil, null);
});

test("WhatsApp: only production messages real numbers", () => {
  assert.equal(deliverTo("+20 100 123 4567", { VERCEL_ENV: "production" }), "201001234567");
  assert.equal(deliverTo("+20 100 123 4567", { VERCEL_ENV: "preview" }), null);
  assert.equal(deliverTo("+20 100 123 4567", { VERCEL_ENV: "preview", WHATSAPP_TEST_NUMBER: "+966 50 000 0000" }), "966500000000");
  assert.equal(deliverTo("+20 100 123 4567", {}), null);
});

test("sync status: Synced only when the channel accepted, errors are never hidden", () => {
  const live = { platform: "Airbnb", state: "CONNECTED", link: { syncOn: true, status: "live" } };
  assert.equal(unitSync([]).state, "none");
  assert.equal(unitSync([{ platform: "Booking.com", state: "WAITING", link: null }]).state, "waiting");
  assert.equal(unitSync([{ platform: "Airbnb", state: "CONNECTED", link: { syncOn: false, status: "off" } }]).state, "connected");
  assert.deepEqual(unitSync([live]), { state: "synced", live: ["Airbnb"] });
  assert.equal(unitSync([live], true).error, "update");
  const off = unitSync([live, { platform: "Booking.com", state: "ATTENTION", link: null }]);
  assert.equal(off.state, "error");
  assert.equal(off.platform, "Booking.com");
  assert.equal(combineSync([unitSync([live]), off]).state, "error");
  assert.equal(combineSync([]).state, "none");
  const t = SYNC_DICTS.en;
  assert.equal(syncLabel(off, t, null, new Date()), "Error: connection turned off");
  assert.equal(syncLabel(unitSync([live]), t, new Date("2026-12-16T10:00:00Z"), new Date("2026-12-16T10:02:00Z")), "Synced · last update 2 min ago");
  assert.equal(saveLabel(false, t), "Save");
  assert.equal(saveLabel(true, t), "Save and send to channels");
  assert.equal(savedMessage({ live: false, sent: [], failed: [], lang: "en" }, t), "Saved in Omnirent. Nothing goes to channels before go-live.");
  assert.equal(savedMessage({ live: true, sent: ["Airbnb", "Booking.com"], failed: [], lang: "en" }, t), "Sent to Airbnb and Booking.com. We tell you if a channel rejects it.");
  assert.equal(
    savedMessage({ live: true, sent: ["Airbnb"], failed: ["Booking.com"], lang: "en" }, t),
    "Sent to Airbnb. We tell you if a channel rejects it. Didn’t reach Booking.com because the connection is off: reconnect.",
  );
  assert.equal(bookingSource({ platform: "direct", bookedAt: "2026-12-01", liveSince: null }), "manual");
  assert.equal(bookingSource({ platform: "abb", bookedAt: "2026-11-01", liveSince: "2026-12-01" }), "imported");
  assert.equal(bookingSource({ platform: "abb", bookedAt: "2026-12-05", liveSince: "2026-12-01" }), "channel");
  assert.equal(clashCause("manual", "manual"), "manual");
  assert.equal(clashCause("channel", "imported"), "channels");
  assert.equal(clashCause("manual", "channel"), "mixed");
  for (const k of Object.keys(SYNC_DICTS.en)) assert.ok(SYNC_DICTS.ar[k], `Arabic text for ${k}`);
});

test("manual bookings: linked units, price warning, fees in the total", () => {
  const b = (code, unitTypeId, link, arrival, departure) => ({ id: code, code, guest: code, unitTypeId, apt: 1, arrival, departure, cancelled: false, propertyId: "p1", link });
  const whole = { id: "w", count: 1, propertyId: "p1", link: "whole" };
  const room = { id: "r", count: 1, propertyId: "p1", link: "room" };
  const range = { arrival: "2026-12-21", departure: "2026-12-23" };
  assert.equal(findClash(range, room, [b("OM-1005", "w", "whole", "2026-12-20", "2026-12-23")])?.linked, true);
  assert.equal(findClash(range, whole, [b("OM-1006", "r", "room", "2026-12-22", "2026-12-24")])?.code, "OM-1006");
  assert.equal(findClash(range, whole, [b("OM-1007", "w", "whole", "2026-12-21", "2026-12-23")])?.linked, false);
  assert.equal(findClash(range, room, [b("OM-1008", "r2", "room", "2026-12-21", "2026-12-23")]), null, "another room doesn't close it");
  assert.equal(findClash(range, room, [{ ...b("OM-1009", "w", "whole", "2026-12-20", "2026-12-23"), cancelled: true }]), null);
  assert.equal(farFromRate(500, 500), false);
  assert.equal(farFromRate(649, 500), false);
  assert.equal(farFromRate(651, 500), true);
  assert.equal(farFromRate(340, 500), true);
  assert.equal(farFromRate(340, null), false);
  const fees = [
    { name: "Cleaning fee", kind: "fee", logic: "per_booking", amount: 250, inclusive: false },
    { name: "Linen", kind: "fee", logic: "per_night", amount: 10, inclusive: false },
    { name: "Included", kind: "fee", logic: "per_booking", amount: 99, inclusive: true },
    { name: "VAT", kind: "tax", logic: "percent", amount: 14, inclusive: false },
  ];
  assert.deepEqual(bookingFees(fees, 3, 2, 1500), [
    { name: "Cleaning fee", amount: 250 },
    { name: "Linen", amount: 30 },
  ]);
  assert.deepEqual(bookingFees(fees, 0, 2, 0), []);
});

test("booking stages: in order, only the allowed actions, one attention list", () => {
  const s = (status, extra = {}) => lifeStage({ status, checkedInAt: null, checkedOutAt: null, noShowAt: null, ...extra });
  assert.equal(s("pend"), "request");
  assert.equal(s("conf"), "confirmed");
  assert.equal(s("conf", { checkedInAt: "x" }), "in");
  assert.equal(s("conf", { checkedInAt: "x", checkedOutAt: "y" }), "out");
  assert.equal(s("canc"), "cancelled");
  assert.equal(s("canc", { noShowAt: "z" }), "noshow");
  const today = "2026-12-12";
  const on = { arrival: "2026-12-12" };
  assert.deepEqual(stageActions("request", "direct", on, today), ["confirm", "cancel"]);
  assert.deepEqual(stageActions("confirmed", "direct", on, today), ["checkin", "noshow", "cancel"]);
  assert.deepEqual(stageActions("confirmed", "direct", { arrival: "2026-12-20" }, today), ["cancel"], "no check-in before the day");
  assert.deepEqual(stageActions("in", "direct", on, today), ["checkout"]);
  assert.deepEqual(stageActions("out", "direct", on, today), []);
  assert.deepEqual(stageActions("confirmed", "abb", on, today), ["checkin"], "platform bookings are cancelled on the platform");
  const base = { platform: "direct", stage: "request", arrival: today, adults: 3, children: 0, maxGuests: 2, due: 1750, payState: "unpaid", conflictReason: "", nightlyAvg: 500, unitRate: 500 };
  const kinds = (b, ctx = {}) => attentionFor({ ...base, ...b }, { today, guestBlocked: false, doubleBooked: false, ...ctx }).map((a) => a.kind);
  assert.deepEqual(kinds({}, { guestBlocked: true }), ["confirmToday", "unpaid", "overCap", "dnr"]);
  assert.deepEqual(kinds({ stage: "confirmed", payState: "paid", due: 0, adults: 2 }), []);
  assert.deepEqual(kinds({ stage: "cancelled" }, { guestBlocked: true }), []);
  assert.deepEqual(kinds({ stage: "confirmed", payState: "paid", due: 0, adults: 2, conflictReason: "Moving guest" }, { doubleBooked: true }), ["conflict"]);
  assert.deepEqual(kinds({ stage: "confirmed", payState: "ota", due: 0, adults: 2, platform: "abb", nightlyAvg: 5000 }), ["farRate"]);
});

test("checks before publishing: warnings, errors and links", () => {
  const names = { unit: "Unit", whole: "Whole apartment", standardRate: "Standard", nonRefundable: "Non-refundable" };
  const rate = (price, nr) => ({ ...blankRate("Standard", "Non-refundable"), price: String(price), derived: nr !== undefined, adjustment: "decrease_percent", adjustValue: String(nr ?? 10) });
  const unit = (name, price, adults, nr) => ({ ...blankUnit(name, rate(price, nr)), adults: String(adults), children: "0" });
  const form = {
    ...blankForm(names, null),
    rentMode: "BOTH",
    whole: unit("Whole apartment", 300, 2, 67),
    units: [unit("Master room", 500, 2), unit("Room 2", 400, 2)],
    maxGuests: "6",
  };
  const checks = reviewChecks(form);
  assert.deepEqual(checks.map((c) => [c.id, c.kind]), [["price", "warn"], ["nr", "warn"], ["cap", "warn"], ["max", "error"], ["links", "confirm"]]);
  assert.equal(unitsHold(form), 4);
  assert.equal(openChecks(checks, ["price", "nr", "cap", "links", "max"]).map((c) => c.id).join(), "max", "errors can't be accepted");
  assert.deepEqual(cleanOk(checks, ["price", "max", "bogus", 3, "price"]), ["price"]);
  const fixed = { ...form, whole: unit("Whole apartment", 950, 4, 20), maxGuests: "4" };
  assert.deepEqual(reviewChecks(fixed).map((c) => c.id), ["links"]);
  assert.equal(openChecks(reviewChecks(fixed), ["links"]).length, 0);
  const plain = { ...blankForm(names, null), rentMode: "WHOLE", units: [{ ...unit("Studio", 600, 2), count: "3" }], maxGuests: "" };
  assert.deepEqual(reviewChecks(plain), []);
  assert.equal(unitsHold(plain), 6);
});
