// Claude Design v109 (Ossama's rule 2026-12-27): email always, WhatsApp is
// the owner's switch per category and only on plans with WhatsApp.

import { test } from "node:test";
import assert from "node:assert/strict";

import { receiptOnWhatsApp, recipients, DEFAULT_PREFS } from "../lib/alert-rules.ts";
import { ALERT_DICTS } from "../lib/alert-i18n.ts";
import { ONBOARDING_DICTS } from "../lib/onboarding-i18n.ts";

test("payment receipt goes on WhatsApp only when asked, in the plan and switched on", () => {
  assert.equal(receiptOnWhatsApp({ asked: true, waPlan: true, rcptWa: true }), true);
  assert.equal(receiptOnWhatsApp({ asked: false, waPlan: true, rcptWa: true }), false);
  assert.equal(receiptOnWhatsApp({ asked: true, waPlan: false, rcptWa: true }), false, "plan without WhatsApp");
  assert.equal(receiptOnWhatsApp({ asked: true, waPlan: true, rcptWa: false }), false, "owner turned receipts off");
});

test("a new owner gets urgent alerts by email only until they switch WhatsApp on", () => {
  const owner = {
    id: "o", name: "Mona", email: "m@example.com", mobile: "+201001234567", kind: "owner",
    areas: { chan: "edit", book: "edit", prop: "edit", guest: "edit" }, propertyIds: null, seesMoney: true,
    prefs: { ...DEFAULT_PREFS },
  };
  for (const level of ["urgent", "important", "info"]) {
    const [d] = recipients([owner], level, "request", null);
    assert.deepEqual([d.email, d.wa], [true, false], level);
  }
  const [on] = recipients([{ ...owner, prefs: { ...DEFAULT_PREFS, urgWa: true } }], "urgent", "request", null);
  assert.equal(on.wa, true);
});

test("every v109 text exists in Arabic and English", () => {
  for (const k of ["lvUrgentSub", "lvReceipts", "lvReceiptsDesc", "waPaidNote", "waUpgrade", "waPaidToast", "tWaOn", "tWaOff", "alwaysOn"]) {
    assert.ok(ALERT_DICTS.en[k] && ALERT_DICTS.ar[k], k);
    assert.notEqual(ALERT_DICTS.en[k], ALERT_DICTS.ar[k], k);
  }
  for (const k of ["rcptNoPlan", "rcptOwnerOff", "sendReceiptHelp", "paidSent", "paidNotSent", "rcptMailSubject", "rcptMailBody", "rcptMailButton"]) {
    assert.ok(ONBOARDING_DICTS.en[k] && ONBOARDING_DICTS.ar[k], k);
  }
  assert.equal(ALERT_DICTS.en.tWaOff, "{l}: WhatsApp off. Email keeps working.");
  assert.equal(ONBOARDING_DICTS.en.paidNotSent, "Payment recorded. We sent the receipt by email.");
});

test("losing WhatsApp turns every WhatsApp switch off and keeps the rest", async () => {
  const { withWhatsAppOff } = await import("../lib/alert-rules.ts");
  const off = withWhatsAppOff({ ...DEFAULT_PREFS, urgWa: true, rcptWa: true, infEmail: true });
  assert.deepEqual(
    [off.urgWa, off.impWa, off.infWa, off.rcptWa, off.impEmail, off.infEmail],
    [false, false, false, false, true, true],
  );
  assert.equal(withWhatsAppOff({ ...DEFAULT_PREFS }), null, "nothing to change");
  assert.equal(withWhatsAppOff(null), null);
});

test("every place that sees an account without WhatsApp resets the switches", async () => {
  const { readFileSync } = await import("node:fs");
  const data = readFileSync(new URL("../lib/alert-data.ts", import.meta.url), "utf8");
  assert.match(data, /if \(!waAllowed\) await resetWhatsAppSwitches\(a\.brokerId\)/, "alert sending");
  assert.match(data, /on && !\(await waAllowedOrReset\(u\.broker\)\)/, "saving a switch");
  const page = readFileSync(new URL("../app/broker/settings/page.tsx", import.meta.url), "utf8");
  assert.ok(page.indexOf("await waAllowedOrReset(current.broker)") < page.indexOf("alertPrefs: true"), "settings page resets before reading the switches");
  const onb = readFileSync(new URL("../lib/onboarding-data.ts", import.meta.url), "utf8");
  assert.match(onb, /const waPlan = broker \? await waAllowedOrReset\(broker\)/, "record payment");
});

test("WhatsApp is only for paying accounts whose plan includes it", async () => {
  const { whatsAppAllowed } = await import("../lib/plan-modules.ts");
  const now = new Date("2026-12-27T12:00:00Z");
  const withWa = { planId: "growth", waAlerts: true, reviews: false, team: 10, fromExtra: {} };
  const noWa = { ...withWa, waAlerts: false };
  assert.equal(whatsAppAllowed(withWa, new Date("2027-01-26T00:00:00Z"), now), true, "paid plan with WhatsApp");
  assert.equal(whatsAppAllowed(withWa, new Date("2026-12-27T00:00:00Z"), now), true, "paid until today");
  assert.equal(whatsAppAllowed(withWa, null, now), false, "trial, even when the trial plan includes WhatsApp");
  assert.equal(whatsAppAllowed(withWa, new Date("2026-12-26T00:00:00Z"), now), false, "payment ran out");
  assert.equal(whatsAppAllowed(noWa, new Date("2027-01-26T00:00:00Z"), now), false, "paid plan without WhatsApp");
  assert.equal(whatsAppAllowed({ ...noWa, fromExtra: { waAlerts: "2027-02-01" } }, null, now), true, "extra granted by Ops");
});
