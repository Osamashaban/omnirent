// Ops › Settings › Trial and plans (Claude Design v97): reading the stored
// settings safely, what the landing page gets, every field check, the plan
// and feature dialogs, the change list (public or internal, both languages),
// the shape the server accepts, the module and migration, and that every
// reader of the settings goes through the database instead of the file.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  applyForm,
  changes,
  changesBoth,
  checkFeature,
  checkForm,
  checkPlan,
  checkReminder,
  checkWhatsapp,
  errorTab,
  hideBlock,
  historyDate,
  newId,
  normalize,
  publicSettings,
  signupPlans,
  toForm,
  validate,
  whatsappDisplay,
  whatsappLinkFor,
} from "../lib/trial-plans-rules.ts";
import { TRIAL_PLANS_DICTS } from "../lib/trial-plans-i18n.ts";
import { MODULES } from "../lib/modules.ts";
import { DICTS, moduleName } from "../lib/i18n.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(root + p, "utf8");
const en = TRIAL_PLANS_DICTS.en;
const ar = TRIAL_PLANS_DICTS.ar;

const BASE = {
  trialDays: 14,
  trialPlan: "growth",
  hostelTrialPlan: "hostel",
  cardRequired: false,
  reminderDays: [7, 3, 1],
  pausedReadOnlyDays: 30,
  annualDiscountPercent: 0,
  plans: [],
  features: [],
  whatsappCountry: "+20",
  whatsappNumber: "",
};
const fileSettings = (() => {
  const { _note, ...rest } = JSON.parse(read("lib/site-config.json"));
  void _note;
  return normalize(rest, BASE);
})();

// A valid page form, built from the real starting values.
function goodForm() {
  const f = toForm(fileSettings);
  f.wa = { cc: "+20", num: "0100 555 0199" };
  return f;
}

test("the starting values come from site-config.json and pass every check once a WhatsApp number is set", () => {
  assert.equal(fileSettings.trialDays, 14);
  assert.deepEqual(fileSettings.plans.map((p) => p.id), ["solo", "growth", "business", "hostel"]);
  assert.deepEqual(validate(goodForm(), en), {});
  // Without a number, only the contact tab complains.
  assert.deepEqual(Object.keys(validate(toForm(fileSettings), en)), ["wa"]);
});

test("broken stored settings fall back field by field instead of breaking the site", () => {
  const s = normalize({ trialDays: "30", plans: "nope", reminderDays: [3, -1, 2.5, "x"], cardRequired: true, whatsappNumber: 5 }, fileSettings);
  assert.equal(s.trialDays, 14);
  assert.deepEqual(s.plans, fileSettings.plans);
  assert.deepEqual(s.reminderDays, [3]);
  assert.equal(s.cardRequired, false, "card at sign-up stays off until online payment exists");
  assert.equal(s.whatsappNumber, "");
  assert.deepEqual(normalize(null, fileSettings), fileSettings);
  // Plans without an id are dropped; bad prices mean "coming soon".
  const p = normalize({ plans: [{ en: "x" }, { id: "a", unit: "bed", pricePerUnit: -5, status: "weird" }] }, fileSettings).plans;
  assert.equal(p.length, 1);
  assert.equal(p[0].pricePerUnit, null);
  assert.equal(p[0].status, "live");
  assert.equal(p[0].unit, "bed");
});

test("saving keeps the landing page fields this page doesn't edit, and new plans start plain", () => {
  const f = goodForm();
  f.trial.days = "30";
  f.plans.push({ id: "pro", ar: "برو", en: "Pro", unit: "apt", price: "450", status: "live", hidden: false, inc: ["calendar", "beds"] });
  const s = applyForm(f, fileSettings);
  assert.equal(s.trialDays, 30);
  const growth = s.plans.find((p) => p.id === "growth");
  assert.equal(growth.for_en, "3 to 30 apartments");
  assert.equal(growth.highlight, true);
  const pro = s.plans.find((p) => p.id === "pro");
  assert.equal(pro.pricePerUnit, 450);
  assert.equal(pro.cta, "trial");
  assert.deepEqual(pro.include, ["calendar"], "a beds-only feature can't be on an apartment plan");
  assert.deepEqual(s.featuredPlatforms, fileSettings.featuredPlatforms, "platform lists are kept");
  assert.equal(s.whatsappNumber, "0100 555 0199");
  // And it reads back as the same form.
  const back = toForm(normalize(JSON.parse(JSON.stringify(s)), fileSettings));
  assert.equal(back.trial.days, "30");
  assert.deepEqual(back.plans.find((p) => p.id === "pro").inc, ["calendar"]);
});

test("the landing page never sees hidden plans; existing customers' pages still can", () => {
  const f = goodForm();
  f.plans.find((p) => p.id === "business").hidden = true;
  const s = applyForm(f, fileSettings);
  assert.deepEqual(publicSettings(s).plans.map((p) => p.id), ["solo", "growth", "hostel"]);
  assert.ok(!("hidden" in publicSettings(s).plans[0]));
  assert.ok(!("whatsappCountry" in publicSettings(s)));
  assert.deepEqual(signupPlans(s).map((p) => p.id), ["solo", "growth", "hostel"]);
  assert.equal(s.plans.length, 4);
});

test("the WhatsApp number shows ready to use", () => {
  assert.equal(whatsappDisplay({ whatsappCountry: "+20", whatsappNumber: " 0100 555 0199 " }), "0100 555 0199");
  assert.equal(whatsappDisplay({ whatsappCountry: "+966", whatsappNumber: "0501234567" }), "+966 501234567");
  assert.equal(whatsappDisplay({ whatsappCountry: "+20", whatsappNumber: "" }), "");
  assert.equal(whatsappLinkFor("+20", "0100 555 0199"), "https://wa.me/201005550199");
  assert.equal(whatsappLinkFor("+971", "50 123 4567"), "https://wa.me/971501234567");
  assert.equal(checkWhatsapp("+20", "0100 555 0199", en), null);
  assert.equal(checkWhatsapp("+20", "0130 555 0199", en), en.eWaEgypt);
  assert.equal(checkWhatsapp("+20", "0100 555 019", en), en.eWaEgypt);
  assert.equal(checkWhatsapp("+966", "0501234567", en), null);
  assert.equal(checkWhatsapp("+966", "12", en), en.eWa);
});

test("free trial checks: length, trial plans, reminders and read-only days", () => {
  for (const [days, ok] of [["1", true], ["90", true], ["0", false], ["91", false], ["", false], ["7.5", false], ["abc", false]]) {
    const f = goodForm();
    f.trial.days = days;
    f.trial.reminders = [];
    assert.equal(!validate(f, en).days, ok, `trial length ${days}`);
  }
  let f = goodForm();
  f.trial.aptPlan = "hostel";
  f.trial.hostelPlan = "growth";
  let e = validate(f, en);
  assert.equal(e.aptPlan, en.eAptPlan);
  assert.equal(e.hostelPlan, en.eHostelPlan);
  f = goodForm();
  f.plans.find((p) => p.id === "growth").status = "soon";
  assert.equal(validate(f, en).aptPlan, en.eAptPlan, "a coming-soon plan can't be the trial plan");
  f = goodForm();
  f.plans.find((p) => p.id === "growth").hidden = true;
  assert.equal(validate(f, en).aptPlan, en.eAptPlan, "a hidden plan can't be the trial plan");
  f = goodForm();
  f.trial.days = "7";
  e = validate(f, en);
  assert.equal(e.reminders, "Every reminder day must be less than the trial length (7).");
  assert.equal(errorTab(e), "trial");
  f = goodForm();
  f.trial.readOnly = "366";
  assert.equal(validate(f, en).readOnly, en.eReadOnly);
  f.trial.readOnly = "0";
  assert.equal(validate(f, en).readOnly, undefined);
});

test("plans checks: discount, and at least one live visible plan", () => {
  let f = goodForm();
  f.discount = "51";
  let e = validate(f, en);
  assert.equal(e.discount, en.eDiscount);
  assert.equal(errorTab(e), "plans");
  f.discount = "50";
  assert.equal(validate(f, en).discount, undefined);
  f = goodForm();
  f.plans.forEach((p) => (p.status = "soon"));
  e = validate(f, en);
  assert.equal(e.plans, en.ePlans);
  f = goodForm();
  f.wa.num = "123";
  assert.equal(errorTab(validate(f, en)), "contact");
});

test("the plan dialog: names required and unique, whole-number price, trial plans stay live with the same unit", () => {
  const f = goodForm();
  const growth = f.plans.find((p) => p.id === "growth");
  const blank = { id: "", ar: " ", en: "", unit: "apt", price: "", status: "soon", hidden: false, inc: [] };
  assert.deepEqual(checkPlan(blank, f, null, en), { ar: en.eArName, en: en.eEnName });
  assert.equal(checkPlan({ ...blank, ar: "جديد", en: "growth " }, f, null, en).en, en.eNameTaken);
  assert.equal(checkPlan({ ...blank, ar: "نمو", en: "New" }, f, null, en).en, en.eNameTaken);
  assert.equal(checkPlan({ ...blank, ar: "x".repeat(41), en: "New" }, f, null, en).ar, en.eNameLong);
  for (const [price, ok] of [["", true], ["450", true], ["0", false], ["4.5", false], ["-3", false], ["1000001", false]]) {
    assert.equal(!checkPlan({ ...blank, ar: "ج", en: "N", price }, f, null, en).price, ok, `price ${price}`);
  }
  assert.equal(checkPlan({ ...growth, status: "soon" }, f, growth, en).status, en.eTrialPlanStatus);
  assert.equal(checkPlan({ ...growth, unit: "bed" }, f, growth, en).status, en.eTrialPlanStatus);
  assert.deepEqual(checkPlan({ ...growth, price: "300" }, f, growth, en), {});
  const solo = f.plans.find((p) => p.id === "solo");
  assert.deepEqual(checkPlan({ ...solo, status: "soon" }, f, solo, en), {});
});

test("a trial plan or the last live plan can't be hidden", () => {
  const f = goodForm();
  assert.equal(hideBlock(f.plans.find((p) => p.id === "growth"), f, en), en.trialPlanNoHide);
  assert.equal(hideBlock(f.plans.find((p) => p.id === "solo"), f, en), null);
  f.trial.aptPlan = "solo";
  f.plans.forEach((p) => p.id !== "solo" && (p.status = "soon"));
  f.trial.aptPlan = "x";
  assert.equal(hideBlock(f.plans.find((p) => p.id === "solo"), f, en), en.lastLivePlan);
});

test("the feature dialog: both texts, 80 characters at most", () => {
  assert.deepEqual(checkFeature({ id: "a", ar: "", en: " ", for: "both" }, en), { ar: en.eArText, en: en.eEnText });
  assert.deepEqual(checkFeature({ id: "a", ar: "ن".repeat(80), en: "x".repeat(80), for: "bed" }, en), {});
  assert.deepEqual(checkFeature({ id: "a", ar: "ن".repeat(81), en: "x".repeat(81), for: "bed" }, en), { ar: en.eLong, en: en.eLong });
});

test("adding a reminder: below the trial length, no repeats, five at most", () => {
  const f = goodForm();
  assert.equal(checkReminder("10", f, en), null);
  assert.equal(checkReminder("14", f, en), "A number from 1 to 13.");
  assert.equal(checkReminder("0", f, en), "A number from 1 to 13.");
  assert.equal(checkReminder("x", f, en), "A number from 1 to 13.");
  assert.equal(checkReminder("3", f, en), en.eRemDup);
  f.trial.reminders = [10, 7, 5, 3, 1];
  assert.equal(checkReminder("2", f, en), en.eRemMax);
});

test("new ids come from the English name and never clash", () => {
  assert.equal(newId("Pro Plus!", ["solo"], "plan"), "pro-plus");
  assert.equal(newId("Solo", ["solo", "solo-2"], "plan"), "solo-3");
  assert.equal(newId("بلس", [], "plan"), "plan");
});

test("the change list: public changes need the confirmation, reminder and read-only days don't", () => {
  const a = goodForm();
  const b = goodForm();
  assert.deepEqual(changes(a, b, "en"), []);
  b.trial.reminders = [5, 1];
  b.trial.readOnly = "45";
  let list = changes(a, b, "en");
  assert.deepEqual(list, [
    { pub: false, t: "Reminder days: 7, 3, 1 → 5, 1" },
    { pub: false, t: "Read-only days after the trial: 30 → 45" },
  ]);
  b.trial.days = "30";
  b.plans.find((p) => p.id === "solo").price = "300";
  b.plans.find((p) => p.id === "business").hidden = true;
  b.features = b.features.filter((f) => f.id !== "alerts");
  b.plans.forEach((p) => (p.inc = p.inc.filter((k) => k !== "alerts")));
  b.wa.num = "0111 222 3333";
  list = changes(a, b, "en");
  assert.equal(list[0].t, "Trial length: 14 → 30 days (new sign-ups only)");
  assert.ok(list.some((c) => c.pub && c.t === "Plan Solo: price coming soon → EGP 300, card lines"));
  assert.ok(list.some((c) => c.pub && c.t.startsWith("Plan Business: hidden")));
  assert.ok(list.some((c) => c.pub && c.t === "Feature removed: Double-booking alerts"));
  assert.ok(list.some((c) => c.pub && c.t === "WhatsApp number: 0100 555 0199 → 0111 222 3333"));
  const both = changesBoth(a, b);
  assert.equal(both.length, list.length);
  assert.equal(both[0].ar, "مدة التجربة: 14 ← 30 يوماً (للتسجيلات الجديدة فقط)");
  assert.equal(changes(a, b, "ar").find((c) => c.t.startsWith("باقة فردي")).t, "باقة فردي: السعر قريباً ← 300 ج.م، سطور البطاقة");
});

test("moving plans and features is a change; a new plan is named", () => {
  const a = goodForm();
  const b = goodForm();
  [b.plans[0], b.plans[1]] = [b.plans[1], b.plans[0]];
  [b.features[0], b.features[1]] = [b.features[1], b.features[0]];
  b.plans.push({ id: "pro", ar: "برو", en: "Pro", unit: "apt", price: "", status: "soon", hidden: false, inc: [] });
  const list = changes(a, b, "en").map((c) => c.t);
  assert.ok(list.includes("New plan: Pro"));
  assert.ok(list.includes("Plan order changed"));
  assert.ok(list.includes("Feature order changed"));
});

test("the server accepts only the page's own shape", () => {
  assert.equal(checkForm(goodForm()), true);
  const bad = [
    null,
    "x",
    { ...goodForm(), plans: "x" },
    (() => { const f = goodForm(); f.plans[0].id = "Bad Id"; return f; })(),
    (() => { const f = goodForm(); f.plans[1].id = f.plans[0].id; return f; })(),
    (() => { const f = goodForm(); f.plans[0].inc = ["nope"]; return f; })(),
    (() => { const f = goodForm(); f.plans[0].unit = "room"; return f; })(),
    (() => { const f = goodForm(); f.plans[0].hidden = "yes"; return f; })(),
    (() => { const f = goodForm(); f.trial.reminders = [3, 3]; return f; })(),
    (() => { const f = goodForm(); f.trial.reminders = [1, 2, 3, 4, 5, 6]; return f; })(),
    (() => { const f = goodForm(); f.trial.days = 30; return f; })(),
    (() => { const f = goodForm(); f.wa.cc = "+1"; return f; })(),
    (() => { const f = goodForm(); f.features[0].for = "rooms"; return f; })(),
    (() => { const f = goodForm(); f.plans = Array.from({ length: 21 }, (_, i) => ({ ...f.plans[0], id: `p${i}` })); return f; })(),
  ];
  bad.forEach((f, i) => assert.equal(checkForm(f), false, `case ${i}`));
});

test("history dates are Cairo time in the viewer's language", () => {
  const d = new Date("2026-12-02T09:20:00Z");
  assert.equal(historyDate(d, "en"), "Dec 2, 2026, 11:20");
  assert.match(historyDate(d, "ar"), /2026/);
  assert.match(historyDate(d, "ar"), /ديسمبر/);
});

test("both languages have every word", () => {
  assert.deepEqual(Object.keys(ar).sort(), Object.keys(en).sort());
  for (const [k, v] of Object.entries(ar)) if (typeof v === "string") assert.ok(v.length > 0, k);
  assert.equal(moduleName(DICTS.ar, { key: "trial_plans", name: "Trial and plans" }), "التجربة والباقات");
  assert.equal(DICTS.en.trialPlansNav, "Trial and plans");
});

test("the Trial and plans module exists, is inserted by a migration and granted to Super Admin", () => {
  assert.ok(MODULES.some((m) => m.key === "trial_plans"));
  const dir = "prisma/migrations/";
  const sql = readdirSync(root + dir).filter((d) => d.includes("trial_plans")).map((d) => read(`${dir}${d}/migration.sql`)).join("\n");
  assert.match(sql, /'module_trial_plans', 'trial_plans'/);
  assert.match(sql, /INSERT INTO "RoleModule"[\s\S]*'role_super_admin'/);
  assert.doesNotMatch(sql, /DROP|DELETE|ALTER TABLE "(?!Site)/, "additive only");
});

test("only roles with the module can open or save the page", () => {
  const page = read("app/settings/trial-plans/page.tsx");
  assert.match(page, /canAccess\(me\.moduleKeys, "trial_plans"\)/);
  const action = read("app/actions/trial-plans.ts");
  // Design v106: saving needs "view and act".
  assert.match(action, /canAct\(me\.actKeys, "trial_plans"\)/);
  assert.match(action, /checkForm\(form\)/);
  assert.match(action, /validate\(form/);
  const shell = read("components/ops/AppShell.tsx");
  assert.match(shell, /module: "trial_plans", href: "\/settings\/trial-plans"/);
});

test("every reader of the trial and plan settings uses what Ops saved, not the file", () => {
  for (const p of [
    "app/site/config.json/route.ts",
    "app/api/site/signup/route.ts",
    "lib/owner-signup.ts",
    "lib/home-data.ts",
    "lib/onboarding-data.ts",
    "app/broker/set-password/page.tsx",
    "app/actions/onboarding.ts",
  ]) {
    const src = read(p);
    assert.doesNotMatch(src, /site-config\.json/, `${p} still reads the file`);
  }
  assert.match(read("app/site/config.json/route.ts"), /publicSettings\(await getSiteSettings\(\)\)/);
  assert.match(read("lib/owner-signup.ts"), /\(await getSiteSettings\(\)\)\.trialDays/);
});

// ---------------------------------------------------------------------------
// Plans with modules (Claude Design v105)

test("v105: each plan's modules round-trip through the form", () => {
  const f = goodForm();
  assert.deepEqual(f.plans.find((p) => p.id === "business").mods, { waAlerts: true, team: "0", reviews: true });
  assert.equal(f.plans.find((p) => p.id === "growth").mods.team, "10");
  f.plans.find((p) => p.id === "growth").mods.reviews = true;
  const s = applyForm(f, fileSettings);
  assert.equal(s.plans.find((p) => p.id === "growth").modules.reviews, true);
  const back = toForm(normalize(JSON.parse(JSON.stringify(s)), fileSettings));
  assert.equal(back.plans.find((p) => p.id === "growth").mods.reviews, true);
});

test("v105: account extras are kept but never reach the landing page", () => {
  const f = goodForm();
  f.extras = [{ id: "x1", acc: "b1", mod: "reviews", until: "2027-03-16", by: "Ops", note: "Pilot", at: "2026-12-16T10:00:00.000Z" }];
  const s = applyForm(f, fileSettings);
  assert.equal(s.extras.length, 1);
  assert.equal(s.extras[0].brokerId, "b1");
  assert.ok(!("extras" in publicSettings(s)));
  assert.ok(!JSON.stringify(publicSettings(s)).includes("Pilot"));
  assert.equal(toForm(s).extras[0].note, "Pilot");
});

test("v105: the change list names module changes and extras (extras internal)", () => {
  const a = goodForm();
  const b = structuredClone(a);
  b.plans.find((p) => p.id === "growth").mods.reviews = true;
  b.extras = [{ id: "x1", acc: "b1", mod: "reviews", until: "", by: "Ops", note: "", at: "" }];
  const c = changes(a, b, "en", { onPlan: { growth: 3 }, accounts: { b1: { name: "Nile Stays" } } });
  const plan = c.find((x) => x.t.includes(b.plans.find((p) => p.id === "growth").en));
  assert.ok(plan && plan.pub);
  assert.match(plan.t, /3/);
  const extra = c.find((x) => x.t.includes("Nile Stays"));
  assert.ok(extra && !extra.pub);
  assert.equal(changesBoth(a, b, { accounts: { b1: { name: "Nile Stays" } } }).length, c.length);
});

test("v105: the form check refuses bad modules and bad extras", () => {
  const f = goodForm();
  f.plans[0].mods.team = "7";
  assert.equal(checkForm(f), false);
  const g = goodForm();
  g.extras = [{ id: "x1", acc: "b1", mod: "inbox", until: "", by: "", note: "", at: "" }];
  assert.equal(checkForm(g), false);
  assert.equal(checkForm(goodForm()), true);
});
