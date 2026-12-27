// Design v98: Ops › Leads, Ops › Properties (view only), the two new role
// modules with the new sidebar order, and landing page v2 (Terms and
// Privacy pages). Checks the rules both pages use, both languages, the
// migration, that every Leads action checks the module, and the landing
// links.

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

import {
  afterNote,
  checkNote,
  counts,
  inTab,
  isStale,
  keepAfter,
  matches,
  noteText,
  prettyMobile,
  unfinishedToLead,
  whatText,
  whatsappLink,
  whenText,
  PICKABLE,
} from "../lib/leads-rules.ts";
import { ANSWERS_AR, LEADS_DICTS } from "../lib/leads-i18n.ts";
import {
  agoText,
  isLive,
  kpis,
  lastUpdate,
  matchText,
  money,
  needsAttention,
  platformState,
  quantity,
  shownWith,
  sizeText,
  unitSize,
  unitsTotal,
} from "../lib/ops-properties-rules.ts";
import { OPS_PROPS_DICTS } from "../lib/ops-properties-i18n.ts";
import { MODULES } from "../lib/modules.ts";
import { DICTS, moduleName } from "../lib/i18n.ts";
import { CITIES, TYPES, UNITS_BEDS } from "../lib/signup-rules.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(root + p, "utf8");
const en = LEADS_DICTS.en;
const NOW = new Date("2026-12-11T12:00:00Z"); // 14:00 in Cairo

const lead = (o = {}) => ({
  id: "l1",
  name: "Heba Mansour",
  mobile: "+201002345566",
  email: "",
  source: "landing",
  type: "Apartments or chalets",
  units: "2 to 5",
  city: "North Coast (Sahel)",
  platforms: [],
  message: "",
  lang: "ar",
  at: "2026-12-11T08:42:00Z",
  status: "new",
  ownerId: null,
  account: null,
  notes: [],
  ...o,
});

// ---------------------------------------------------------------- Leads

test("leads: tabs by status, and All shows every lead", () => {
  assert.equal(inTab("new", lead()), true);
  assert.equal(inTab("contacted", lead()), false);
  assert.equal(inTab("converted", lead({ status: "converted" })), true);
  assert.equal(inTab("lost", lead({ status: "lost" })), true);
  for (const s of ["new", "contacted", "converted", "lost"]) assert.equal(inTab("all", lead({ status: s })), true);
  // Signed up is never picked by hand: it comes from signing up.
  assert.deepEqual(PICKABLE, ["new", "contacted", "lost"]);
});

test("leads: a New lead is late after a day; other statuses never are", () => {
  assert.equal(isStale(lead({ at: "2026-12-10T11:59:00Z" }), NOW), true);
  assert.equal(isStale(lead({ at: "2026-12-10T12:01:00Z" }), NOW), false);
  assert.equal(isStale(lead({ at: "2026-12-01T00:00:00Z", status: "contacted" }), NOW), false);
});

test("leads: the four numbers at the top", () => {
  const list = [
    lead({ id: "a" }),
    lead({ id: "b", at: "2026-12-09T10:00:00Z" }),
    lead({ id: "c", status: "contacted", at: "2026-12-01T10:00:00Z" }),
    lead({ id: "d", status: "converted", at: "2026-12-05T10:00:00Z" }),
  ];
  assert.deepEqual(counts(list, NOW), { fresh: 2, stale: 1, week: 3, converted: 1 });
});

test("leads: search by name, mobile (any way it's typed) or email", () => {
  const l = lead({ email: "tarek.g@example.com" });
  assert.equal(matches(l, "heba"), true);
  assert.equal(matches(l, "+20 100 234 5566"), true);
  assert.equal(matches(l, "01002345566"), true);
  assert.equal(matches(l, "0100 234"), true);
  assert.equal(matches(l, "TAREK.G"), true);
  assert.equal(matches(l, "karim"), false);
  assert.equal(matches(l, "  "), true);
});

test("leads: mobiles read as the design shows them, and WhatsApp links have digits only", () => {
  assert.equal(prettyMobile("+201002345566"), "+20 100 234 5566");
  assert.equal(prettyMobile("+966501239876"), "+966 50 123 9876");
  assert.equal(whatsappLink("+201002345566"), "https://wa.me/201002345566");
});

test("leads: times are Cairo time, as Today, Yesterday or a date", () => {
  assert.equal(whenText("2026-12-11T08:42:00Z", NOW, "en"), "Today 10:42");
  assert.equal(whenText("2026-12-10T16:30:00Z", NOW, "en"), "Yesterday 18:30");
  assert.equal(whenText("2026-12-05T12:20:00Z", NOW, "en"), "Dec 5, 14:20");
  assert.equal(whenText("2026-12-11T08:42:00Z", NOW, "ar"), "اليوم 10:42");
  // 23:30 UTC on the 10th is already the 11th in Cairo.
  assert.equal(whenText("2026-12-10T23:30:00Z", NOW, "en"), "Today 01:30");
});

test("leads: the landing page's English answers read in Arabic for Arabic readers", () => {
  assert.equal(whatText(lead(), "en"), "Apartments or chalets · 2 to 5 · North Coast (Sahel)");
  assert.equal(whatText(lead(), "ar"), "شقق أو شاليهات · 2 إلى 5 · الساحل الشمالي");
  for (const v of [...TYPES, ...CITIES, ...UNITS_BEDS, "2 to 5", "6 to 30", "More than 30"]) assert.ok(ANSWERS_AR[v], v);
  // Unfinished sign-ups have no answers yet.
  assert.equal(whatText(lead({ type: "", units: "", city: "" }), "en"), "");
});

test("leads: notes, status changes and sign-ups read in the timeline", () => {
  assert.equal(noteText({ at: "", by: "", kind: "status", text: "lost" }, en), "Status: Not interested");
  assert.equal(noteText({ at: "", by: "", kind: "converted", text: "Nile Stays" }, en), "Signed up with the same number: Nile Stays.");
  assert.equal(noteText({ at: "", by: "Mona", kind: "note", text: "Called" }, en), "Called");
  assert.equal(checkNote("   ", en), "Write the note first.");
  assert.equal(checkNote("ok", en), null);
});

test("leads: saving a note makes a New lead Contacted and gives it an owner", () => {
  assert.deepEqual(afterNote({ status: "new", ownerId: null }, "me"), { status: "contacted", ownerId: "me" });
  assert.deepEqual(afterNote({ status: "lost", ownerId: "x" }, "me"), { status: "lost", ownerId: "x" });
  assert.deepEqual(afterNote({ status: "contacted", ownerId: null }, "me"), { status: "contacted", ownerId: "me" });
});

test("leads: unfinished sign-ups become a lead an hour after the code, once per number", () => {
  const ago = (min) => new Date(NOW.getTime() - min * 60000);
  const codes = [
    { id: "a", phone: "+201000000001", verifiedAt: ago(61), usedAt: null }, // yes
    { id: "b", phone: "+201000000002", verifiedAt: ago(59), usedAt: null }, // under an hour
    { id: "c", phone: "+201000000003", verifiedAt: ago(120), usedAt: ago(100) }, // finished
    { id: "d", phone: "+201000000004", verifiedAt: null, usedAt: null }, // never verified
    { id: "e", phone: "+201000000005", verifiedAt: ago(90), usedAt: null }, // already a lead
    { id: "f", phone: "+201000000006", verifiedAt: ago(90), usedAt: null }, // has an account
    { id: "g", phone: "+201000000001", verifiedAt: ago(200), usedAt: null }, // same number again
    { id: "h", phone: "+201000000007", verifiedAt: ago(90), usedAt: null }, // this code is a lead
  ];
  const out = unfinishedToLead(
    codes,
    { leadCodeIds: new Set(["h"]), leadMobiles: new Set(["+201000000005"]), accountMobiles: new Set(["+201000000006"]) },
    NOW,
  );
  assert.deepEqual(
    out.map((c) => c.id),
    ["a"],
  );
});

test("leads: kept 12 months", () => {
  assert.equal(keepAfter(NOW).toISOString(), "2025-12-11T12:00:00.000Z");
});

test("texts: Leads and Properties have the same keys in Arabic and English, none empty", () => {
  for (const d of [LEADS_DICTS, OPS_PROPS_DICTS]) {
    assert.deepEqual(Object.keys(d.ar).sort(), Object.keys(d.en).sort());
    for (const lang of ["ar", "en"]) for (const [k, v] of Object.entries(d[lang])) assert.ok(String(v).trim(), `${lang}.${k}`);
  }
});

// ---------------------------------------------------------- Properties

test("properties: each platform's status for a property", () => {
  const ok = { unitTypeId: "u", confirmed: true, syncOn: true, status: "live" };
  assert.equal(platformState("WAITING", []), "wait");
  assert.equal(platformState("ATTENTION", [ok]), "attention");
  assert.equal(platformState("REJECTED", []), "attention");
  assert.equal(platformState("CONNECTED", [ok]), "ok");
  assert.equal(platformState("CONNECTED", [{ ...ok, syncOn: false, status: "off" }]), "ok");
  assert.equal(platformState("CONNECTED", [ok, { ...ok, confirmed: false }]), "issue");
  assert.equal(platformState("CONNECTED", [{ ...ok, status: "failed" }]), "issue");
  assert.equal(platformState("CONNECTED", []), "off");
  assert.equal(platformState(null, [ok]), "off");
});

test("properties: live when a matched unit is syncing; attention for issues or a refused update", () => {
  assert.equal(isLive([{ unitTypeId: "u", confirmed: true, syncOn: true, status: "live" }]), true);
  assert.equal(isLive([{ unitTypeId: "u", confirmed: true, syncOn: false, status: "live" }]), false);
  assert.equal(isLive([{ unitTypeId: "u", confirmed: false, syncOn: true, status: "live" }]), false);
  assert.equal(needsAttention(["ok", "wait", "off"], false), false);
  assert.equal(needsAttention(["ok", "issue"], false), true);
  assert.equal(needsAttention(["attention"], false), true);
  assert.equal(needsAttention([], true), true);
});

test("properties: size, units and the hostel count beds", () => {
  const t = OPS_PROPS_DICTS.en;
  const hostel = [
    { kind: "DORM", count: 16, capacity: 8, adults: 1, children: 0 }, // 2 dorms of 8
    { kind: "DORM", count: 12, capacity: 6, adults: 1, children: 0 },
    { kind: "DORM", count: 4, capacity: 4, adults: 1, children: 0 },
    { kind: "PRIVATE", count: 3, capacity: null, adults: 2, children: 0 },
  ];
  assert.equal(sizeText(hostel, t), "32 beds and 3 private rooms");
  assert.equal(quantity(hostel[0]), 2);
  assert.equal(unitsTotal(hostel), 8);
  assert.equal(unitSize(hostel[0], t), "8 beds");
  assert.equal(unitSize(hostel[3], t), "Sleeps 2");
  const apts = [
    { kind: "UNIT", count: 3, capacity: null, adults: 4, children: 0 },
    { kind: "UNIT", count: 3, capacity: null, adults: 2, children: 0 },
  ];
  assert.equal(sizeText(apts, t), "6 apartments");
  assert.equal(sizeText([{ kind: "ROOM", count: 1, capacity: null, adults: 2, children: 0 }, { kind: "ROOM", count: 1, capacity: null, adults: 2, children: 0 }], t), "2 rooms");
  assert.equal(sizeText(hostel, OPS_PROPS_DICTS.ar), "32 سريراً و3 غرف خاصة");
});

test("properties: which platforms a unit is matched on", () => {
  const t = OPS_PROPS_DICTS.en;
  const l = (platform, o = {}) => ({ platform, confirmed: true, status: "live", ...o });
  assert.deepEqual(matchText([l("Hostelworld"), l("Booking.com")], t), { text: "Hostelworld and Booking.com", bad: false });
  assert.deepEqual(matchText([l("Airbnb")], t), { text: "Airbnb only", bad: false });
  assert.deepEqual(matchText([], t), { text: "Not matched yet", bad: false });
  assert.deepEqual(matchText([l("Airbnb"), l("Booking.com", { confirmed: false })], t), { text: "Booking.com: match not confirmed", bad: true });
  assert.deepEqual(matchText([l("Airbnb"), l("Booking.com", { status: "failed" })], t), { text: "Sync didn’t start on Booking.com", bad: true });
});

test("properties: prices and the last update", () => {
  const t = OPS_PROPS_DICTS.en;
  assert.equal(money(1400, "EGP", "en"), "EGP 1,400");
  assert.equal(money(1400, "EGP", "ar"), "1,400 ج.م");
  assert.equal(money(90, "USD", "en"), "USD 90");
  const at = (min) => new Date(NOW.getTime() - min * 60000).toISOString();
  assert.equal(agoText(at(3), NOW, t), "3 min ago");
  assert.equal(agoText(at(150), NOW, t), "2 h ago");
  assert.equal(agoText(at(60 * 50), NOW, t), "2 days ago");
  assert.equal(lastUpdate({ live: true, syncedAt: at(3), failedAt: null }, NOW, t), "3 min ago, accepted");
  assert.equal(lastUpdate({ live: true, syncedAt: at(60), failedAt: at(40) }, NOW, t), "40 min ago, refused");
  assert.equal(lastUpdate({ live: true, syncedAt: at(10), failedAt: at(40) }, NOW, t), "10 min ago, accepted");
  assert.equal(lastUpdate({ live: false, syncedAt: at(3), failedAt: null }, NOW, t), "Not live yet");
});

test("properties: search, type filter, Needs attention only, and the numbers at the top", () => {
  const p = (o) => ({ id: "x", name: "Zamalek Flats", accountId: "a1", account: "Zamalek Flats", owner: "Hany Lotfy", mobile: "+201274567890", hostel: false, attention: false, units: 14, ...o });
  const list = [p({ id: "1" }), p({ id: "2", name: "Dahab Backpackers", accountId: "a2", account: "Dahab Backpackers", owner: "Mostafa", mobile: "+201112345678", hostel: true, attention: true, units: 8 })];
  assert.deepEqual(shownWith(list, { q: "", seg: "hostel", issues: false }).map((x) => x.id), ["2"]);
  assert.deepEqual(shownWith(list, { q: "", seg: "apt", issues: false }).map((x) => x.id), ["1"]);
  assert.deepEqual(shownWith(list, { q: "", seg: "all", issues: true }).map((x) => x.id), ["2"]);
  assert.deepEqual(shownWith(list, { q: "0127 456", seg: "all", issues: false }).map((x) => x.id), ["1"]);
  assert.deepEqual(shownWith(list, { q: "mostafa", seg: "all", issues: false }).map((x) => x.id), ["2"]);
  assert.deepEqual(kpis(list), { accounts: 2, properties: 2, units: 22, attention: 1 });
});

test("properties: the page is view only, nothing on it can change data", () => {
  const view = read("app/properties/PropertiesView.tsx");
  assert.doesNotMatch(view, /@\/app\/actions/);
  assert.doesNotMatch(read("lib/ops-properties-data.ts"), /\.(create|update|upsert|delete)(Many)?\(/);
});

// ------------------------------------------------ Modules, menu, access

test("the Leads and Properties modules exist, are inserted by a migration and granted to Super Admin", () => {
  const keys = MODULES.map((m) => m.key);
  assert.ok(keys.includes("leads"));
  assert.ok(keys.includes("properties_view"));
  const sql = read("prisma/migrations/20261211140000_leads_properties/migration.sql");
  assert.match(sql, /'module_leads', 'leads'/);
  assert.match(sql, /'module_properties_view', 'properties_view'/);
  assert.match(sql, /SELECT 'role_super_admin', "id" FROM "Module"/);
  // Ops manager and CS manager get Onboarding, Leads and Properties (design v98).
  assert.match(sql, /lower\(r\."name"\) IN \('ops manager', 'cs manager'\)/);
  assert.match(sql, /m\."key" IN \('onboarding', 'leads', 'properties_view'\)/);
  // Additive only.
  assert.doesNotMatch(sql, /DROP |DELETE FROM|ALTER COLUMN/);
  assert.equal(moduleName(DICTS.ar, { key: "leads", name: "Leads" }), "العملاء المحتملون");
  assert.equal(moduleName(DICTS.en, { key: "properties_view", name: "x" }), "Properties (view only)");
});

test("the sidebar follows the v98 order and each link needs its module", () => {
  const shell = read("components/ops/AppShell.tsx");
  const order = ['key: "onboarding", module: "onboarding"', 'key: "leads", module: "leads"', 'key: "properties", module: "properties_view"', 'key: "brokers", module: "brokers"'].map((s) => shell.indexOf(s));
  assert.ok(order.every((i) => i > 0), "all four top links");
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.match(shell, /canAccess\(user\.moduleKeys, "leads"\) \? await newLeadsCount/);
});

test("only roles with the module can open the pages, and every Leads action checks it", () => {
  assert.match(read("app/leads/page.tsx"), /canAccess\(me\.moduleKeys, "leads"\)/);
  assert.match(read("app/properties/page.tsx"), /canAccess\(me\.moduleKeys, "properties_view"\)/);
  const src = read("app/actions/leads.ts");
  assert.match(src, /^"use server";/);
  // Design v106: changing anything needs "view and act", not only access.
  assert.match(src, /canAct\(user\.actKeys, "leads"\)/);
  const bodies = src.split(/\nexport async function /).slice(1);
  // v108: delete for good became archive + restore (Ossama chose archive only).
  assert.equal(bodies.length, 5);
  for (const b of bodies) {
    const name = b.slice(0, b.indexOf("("));
    assert.match(b, /\): Promise<Done> \{\n\s*const me = await member\(\);\s*\n\s*if \(!me\) return signedOut;/, name);
    assert.match(b, /isRowId\(input\?\.id\)/, `${name} checks the lead id`);
  }
  // Status can only be one Ops may pick: "Signed up" comes from signing up.
  assert.match(src, /\(PICKABLE as unknown\[\]\)\.includes\(input\.status\)/);
});

test("signing up with a lead's mobile moves the lead to Signed up", () => {
  const route = read("app/api/site/signup/route.ts");
  assert.match(route, /await convertLeads\(phone, user\.broker\)/);
  const data = read("lib/leads-data.ts");
  assert.match(data, /status: "converted", brokerId: broker\.id/);
  // v108: Ops can no longer delete a lead for good (Ossama chose archive
  // only); the 12-month clean-up is the only thing that removes leads.
  assert.doesNotMatch(data, /prisma\.lead\.delete\(/);
  assert.equal((data.match(/prisma\.lead\.deleteMany\(/g) ?? []).length, 1);
});

// ------------------------------------------------------ Landing page v2

test("landing: Terms and Privacy pages exist and are linked from the footer and sign-up", () => {
  for (const f of ["terms.html", "privacy.html", "legal.js", "legal-text.js", "legal.css"]) assert.ok(existsSync(root + "public/site/" + f), f);
  const home = read("public/site/index.html");
  assert.match(home, /href="terms\.html" data-t="foot_terms"/);
  assert.match(home, /href="privacy\.html" data-t="foot_privacy"/);
  const signup = read("public/site/signup.js");
  assert.match(signup, /href="terms\.html\?lang=/);
  assert.match(signup, /href="privacy\.html\?lang=/);
  assert.match(read("public/site/terms.html"), /data-doc="terms"/);
  assert.match(read("public/site/privacy.html"), /data-doc="privacy"/);
});

test("landing: both legal pages have Arabic and English and never name the connection partner", () => {
  const ctx = { window: {} };
  vm.runInNewContext(read("public/site/legal-text.js"), ctx);
  for (const kind of ["terms", "privacy"]) {
    for (const lang of ["ar", "en"]) {
      const d = ctx.window.LEGAL[kind][lang];
      assert.ok(d.title && d.intro && d.sections.length >= 5, `${kind}.${lang}`);
    }
    assert.equal(ctx.window.LEGAL[kind].ar.sections.length, ctx.window.LEGAL[kind].en.sections.length, kind);
  }
  assert.doesNotMatch(read("public/site/legal-text.js"), /channex/i);
});
