// Fixes from the full staging test run (scenarios file v2, 26 Dec 2026):
// Ops Listing cost (design CostList), where Ops sign-in lands, view-only
// roles in Ops and the owner app, the Close account button, archived
// properties, the never-set-password message and the landing trial line.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  listingCost,
  includedRates,
  extraRates,
  isBilled,
  rentalUnits,
  totals,
  monthOptions,
  pickMonth,
  countedAt,
  setupText,
  costNote,
  toCsv,
  money,
  PLATFORM_FEE,
} from "../lib/listing-cost-rules.ts";
import { LISTING_COST_DICTS } from "../lib/listing-cost-i18n.ts";
import { opsLandingPath, LANDING_ORDER } from "../lib/ops-landing.ts";
import { closeConfirmed } from "../lib/team-rules.ts";
import { MODULES } from "../lib/modules.ts";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const en = LISTING_COST_DICTS.en;
const ar = LISTING_COST_DICTS.ar;

// --- Listing cost ----------------------------------------------------------

test("listing cost: $0.50 per rental unit, $7 per hotel or hostel", () => {
  assert.equal(listingCost({ billing: "unit", units: 1, rates: 2 }), 0.5);
  assert.equal(listingCost({ billing: "unit", units: 4, rates: 8 }), 2);
  assert.equal(listingCost({ billing: "unit", units: 6, rates: 4 }), 3);
  assert.equal(listingCost({ billing: "property", units: 5, rates: 40 }), 7);
});

test("listing cost: 10 rates per unit included, then $0.10 a rate, extras up to $21", () => {
  // The design's Gouna Lagoon Villa: 1 unit, 12 rates = $0.70.
  assert.equal(includedRates({ billing: "unit", units: 1 }), 10);
  assert.equal(extraRates({ billing: "unit", units: 1, rates: 12 }), 2);
  assert.equal(listingCost({ billing: "unit", units: 1, rates: 12 }), 0.7);
  assert.equal(listingCost({ billing: "unit", units: 2, rates: 20 }), 1);
  assert.equal(includedRates({ billing: "property", units: 3 }), 200);
  assert.equal(listingCost({ billing: "property", units: 3, rates: 210 }), 8);
  assert.equal(listingCost({ billing: "unit", units: 1, rates: 1000 }), 21.5);
});

test("listing cost: only published properties with a connected channel are billed", () => {
  assert.equal(isBilled({ draft: false, links: 1, connections: 0 }), true);
  assert.equal(isBilled({ draft: false, links: 0, connections: 1 }), true);
  assert.equal(isBilled({ draft: false, links: 0, connections: 0 }), false);
  assert.equal(isBilled({ draft: true, links: 2, connections: 1 }), false);
});

test("listing cost: rental units count whole units and rooms, not hostel beds", () => {
  assert.equal(rentalUnits([{ kind: "WHOLE", count: 1 }, { kind: "ROOM", count: 3 }]), 4);
  assert.equal(rentalUnits([{ kind: "UNIT", count: 6 }]), 6);
  assert.equal(rentalUnits([{ kind: "DORM", count: 4 }, { kind: "PRIVATE", count: 2 }]), 0);
});

const row = (o) => ({
  id: "x",
  name: "x",
  type: "Apartment",
  channexType: "apartment",
  billing: "unit",
  setup: "",
  units: "1",
  rates: 2,
  cost: 0.5,
  wouldCost: 0.5,
  extra: 0,
  billed: true,
  draft: false,
  ...o,
});

test("listing cost: totals add the $130 platform fee and count only billed rows", () => {
  const t = totals([
    row({ cost: 0.5 }),
    row({ units: "4", cost: 2 }),
    row({ billing: "property", units: "3 room types", cost: 7 }),
    row({ billed: false, cost: 0, wouldCost: 3, units: "6" }),
  ]);
  assert.equal(t.listings, 9.5);
  assert.equal(t.total, 9.5 + PLATFORM_FEE);
  assert.equal(t.billedCount, 3);
  assert.equal(t.notBilledCount, 1);
  assert.equal(t.billedUnits, 5);
  assert.equal(t.billedProperties, 1);
});

test("listing cost: notes under the monthly cost, as in the design", () => {
  assert.deepEqual(costNote(row({ draft: true, billed: false, rates: null }), en), { text: "Draft", warn: false });
  assert.equal(costNote(row({ billed: false, cost: 0, wouldCost: 3 }), en).text, "Starts when the first channel connects ($3.00)");
  assert.deepEqual(costNote(row({ extra: 2, cost: 0.7, rates: 12 }), en), { text: "+$0.20 for 2 rates over 10", warn: true });
  assert.equal(costNote(row({}), en).text, "");
  assert.equal(costNote(row({ extra: 2, cost: 0.7, rates: 12 }), ar).text, "+0.20$ لسعرين فوق 10");
});

test("listing cost: setup text", () => {
  assert.equal(setupText("WHOLE", [{ kind: "UNIT", count: 1 }], "unit", en), "Whole unit");
  assert.equal(setupText("BOTH", [{ kind: "WHOLE", count: 1 }, { kind: "ROOM", count: 3 }], "unit", en), "Whole + 3 rooms");
  assert.equal(setupText("WHOLE", [{ kind: "UNIT", count: 2 }, { kind: "UNIT", count: 4 }], "unit", en), "2 types · 6 units");
  assert.equal(setupText("ROOMS", [{ kind: "DORM", count: 2 }, { kind: "PRIVATE", count: 1 }], "property", en), "2 room types");
  assert.equal(setupText("WHOLE", [{ kind: "UNIT", count: 1 }], "unit", ar), "وحدة كاملة");
});

test("listing cost: the month picker offers this month and last month only", () => {
  const now = new Date("2026-12-26T20:00:00Z");
  assert.deepEqual(monthOptions(now), ["2026-12", "2026-11"]);
  assert.deepEqual(monthOptions(new Date("2027-01-05T00:00:00Z")), ["2027-01", "2026-12"]);
  assert.equal(pickMonth(undefined, now), "2026-12");
  assert.equal(pickMonth("2026-11", now), "2026-11");
  assert.equal(pickMonth("2020-01", now), "2026-12");
  assert.equal(pickMonth("'; drop", now), "2026-12");
  assert.equal(countedAt("2026-11", now).toISOString(), "2026-11-30T23:59:59.999Z");
  assert.equal(countedAt("2026-12", now).toISOString(), now.toISOString());
  assert.equal(en.month("2026-10"), "October 2026");
  assert.equal(ar.month("2026-10"), "أكتوبر 2026");
});

test("listing cost: CSV quotes commas and stops formulas", () => {
  const csv = toCsv(["Property", "Monthly"], [["Villa, Gouna", "0.70"], ["=HYPERLINK(1)", "1.00"]]);
  assert.equal(csv, 'Property,Monthly\r\n"Villa, Gouna",0.70\r\n\'=HYPERLINK(1),1.00\r\n');
  assert.equal(money(133.7), "$133.70");
});

test("listing cost: the module exists, its migration only adds and gives it to Super Admin", () => {
  assert.ok(MODULES.some((m) => m.key === "listing_cost"));
  const sql = read("prisma/migrations/20261226200000_listing_cost_module/migration.sql");
  assert.match(sql, /'listing_cost'/);
  assert.match(sql, /SELECT 'role_super_admin', "id" FROM "Module"\s+ON CONFLICT DO NOTHING;/);
  assert.doesNotMatch(sql, /\b(DROP|DELETE|ALTER|UPDATE)\b/i);
});

test("listing cost: the page and the CSV both check the module", () => {
  assert.match(read("app/listing-cost/page.tsx"), /canAccess\(me\.moduleKeys, "listing_cost"\)/);
  assert.match(read("app/listing-cost/export/route.ts"), /!canAccess\(me\.moduleKeys, "listing_cost"\)\) return new Response\("Not found", \{ status: 404 \}\)/);
  assert.match(read("components/ops/AppShell.tsx"), /module: "listing_cost", href: "\/listing-cost"/);
});

// --- Ops sign-in lands on Alerts --------------------------------------------

test("Ops sign-in opens the first module in the sidebar's order, Alerts first", () => {
  assert.equal(LANDING_ORDER[0].module, "alerts");
  assert.equal(opsLandingPath(["brokers", "alerts", "users_roles"]), "/alerts");
  assert.equal(opsLandingPath(["users_roles", "brokers"]), "/brokers");
  assert.equal(opsLandingPath(["listing_cost"]), "/listing-cost");
  assert.equal(opsLandingPath(["ops_dashboard"]), null);
  assert.equal(opsLandingPath([]), null);
  assert.equal(opsLandingPath(null), null);
});

// --- View-only roles --------------------------------------------------------

test("Ops pages hide actions for roles with View only", () => {
  const pages = {
    "app/alerts/page.tsx": "alerts",
    "app/leads/page.tsx": "leads",
    "app/brokers/page.tsx": "brokers",
    "app/settings/users/page.tsx": "users_roles",
    "app/settings/roles/page.tsx": "users_roles",
    "app/settings/property-types/page.tsx": "property_types",
    "app/settings/countries/page.tsx": "countries_cities",
    "app/settings/trial-plans/page.tsx": "trial_plans",
  };
  for (const [file, key] of Object.entries(pages)) {
    assert.match(read(file), new RegExp(`canAct\\(me\\.actKeys, "${key}"\\)`), file);
  }
  // Users: a view-only role can't manage or approve anyone.
  const users = read("app/settings/users/page.tsx");
  assert.match(users, /canManage: mayAct && /);
  assert.match(users, /canApprove: mayAct && /);
  // Trial and plans: every control inside the tabs is switched off.
  assert.match(read("app/settings/trial-plans/TrialPlansView.tsx"), /<fieldset disabled=\{!canAct\}/);
});

test("owner app pages hide edit actions for team members with View", () => {
  assert.match(read("app/broker/properties/page.tsx"), /const canEdit = current\.access\.areas\.props === "edit";/);
  assert.match(read("app/broker/properties/[id]/page.tsx"), /readOnly=\{current\.access\.areas\.chan !== "edit"\}/);
  assert.match(read("app/broker/calendar/page.tsx"), /readOnly=\{current\.access\.areas\.cal !== "edit"\}/);
  assert.match(read("app/broker/channels/page.tsx"), /readOnly=\{current\.access\.areas\.chan !== "edit"\}/);
  assert.match(read("app/broker/bookings/page.tsx"), /readOnly/);
  // Calendar: no edit panel or bulk edit when read only.
  const cal = read("app/broker/calendar/CalendarApp.tsx");
  assert.match(cal, /panel && si && !readOnly/);
  assert.match(cal, /bulk && !readOnly/);
  // Channels: a read-only view can't open any dialog.
  assert.match(read("app/broker/channels/useChannels.ts"), /readOnly/);
});

// --- Close account, archived properties, sign-in, landing -------------------

test("Close now stays off until CLOSE (or إغلاق) is typed", () => {
  assert.equal(closeConfirmed(""), false);
  assert.equal(closeConfirmed("close"), false);
  assert.equal(closeConfirmed(" CLOSE "), true);
  assert.equal(closeConfirmed("إغلاق"), true);
  assert.match(read("app/broker/settings/SettingsApp.tsx"), /disabled=\{busy \|\| !closeConfirmed\(dlg\.conf \?\? ""\)\}/);
});

test("archived properties leave the main list and show under the Archived filter", () => {
  assert.match(read("app/broker/properties/page.tsx"), /\(status \? r\.status === status : r\.status !== "archived"\)/);
});

test("an owner who never set a password is told the account isn't activated", () => {
  assert.match(
    read("app/actions/broker-auth.ts"),
    /if \(user && !user\.passwordHash && user\.status !== "DEACTIVATED" && user\.broker\.status === "ACTIVE"\)/,
  );
});

test("landing: the trial line names the plan, not the platform count", () => {
  const i18n = read("public/site/i18n.js");
  assert.match(i18n, /price_trial_plan: "Your free trial includes everything in \{plan\}\."/);
  assert.match(i18n, /price_trial_plan: "تجربتك المجانية تشمل كل ما في باقة \{plan\}\."/);
  assert.match(read("public/site/app.js"), /d\("price_trial_plan"\)\.replace\("\{plan\}"/);
});

test("wording matches the design: role name, delete role, one plan", async () => {
  const { DICTS } = await import("../lib/i18n.ts");
  assert.equal(DICTS.en.enterRoleName, "Enter the role name.");
  assert.equal(DICTS.ar.enterRoleName, "أدخل اسم الدور.");
  assert.equal(DICTS.en.deleteRoleBody, "No active user has it. This can’t be undone.");
  const { TRIAL_PLANS_DICTS } = await import("../lib/trial-plans-i18n.ts");
  assert.equal(TRIAL_PLANS_DICTS.en.inOnePlan, "In 1 plan");
  assert.match(read("app/settings/trial-plans/TrialPlansView.tsx"), /used === 1 \? t\.inOnePlan : fill\(t\.inPlans/);
});

test("default Ops manager and CS manager roles are added by a migration that only adds", () => {
  const sql = read("prisma/migrations/20261226210000_default_ops_roles/migration.sql");
  assert.match(sql, /'role_ops_manager', 'Ops manager'/);
  assert.match(sql, /'role_cs_manager', 'CS manager'/);
  assert.match(sql, /ON CONFLICT \("name"\) DO NOTHING/);
  // CS manager has no Brokers, Trial and plans or Users access.
  const cs = sql.slice(sql.lastIndexOf("INSERT INTO"));
  assert.doesNotMatch(cs, /brokers|trial_plans|users_roles/);
  // Only Super Admin gets Trial and plans by default.
  assert.doesNotMatch(sql, /trial_plans|users_roles/);
  assert.doesNotMatch(sql, /\b(DROP|DELETE|ALTER|UPDATE)\b/i);
});
