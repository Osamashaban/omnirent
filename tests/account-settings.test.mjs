// Account settings (Claude Design App_Account_Settings, v102 + v103): team
// roles and what each one opens, the invite and role forms, closing the
// account, the "dash" for roles that hide prices or guest contacts, property
// scoping, both languages, and that every broker action checks the person's
// role on the server.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { TEAM_DICTS, fill } from "../lib/team-i18n.ts";
import {
  AREAS,
  DEFAULT_ROLES,
  allAccess,
  allows,
  checkMember,
  checkRole,
  closeConfirmed,
  egyptMobile,
  firstAllowedPath,
  isFixedKind,
  localMobile,
  memberLine,
  people,
  propertyVisible,
  propsLabel,
  readAccess,
  roleName,
} from "../lib/team-rules.ts";
import { scopeBookings, scopeCalendar, scopeChannels, scopeHome } from "../lib/team-scope.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(root + p, "utf8");
const en = TEAM_DICTS.en;
const ar = TEAM_DICTS.ar;

// ---------------------------------------------------------------------------
// Roles

test("Owner and Admin open everything and can't be changed", () => {
  for (const kind of ["owner", "admin"]) {
    assert.ok(isFixedKind(kind));
    const a = readAccess(kind, { home: "none" });
    for (const area of AREAS) assert.equal(a[area], "edit");
  }
  assert.equal(isFixedKind("manager"), false);
  assert.equal(isFixedKind("custom"), false);
});

test("the two editable templates match the design", () => {
  const manager = DEFAULT_ROLES.find((r) => r.kind === "manager");
  const front = DEFAULT_ROLES.find((r) => r.kind === "front");
  assert.deepEqual(manager.access, { home: "view", props: "edit", cal: "edit", chan: "edit", book: "edit", guests: "edit", team: "none", bill: "none" });
  assert.equal(manager.seesMoney, true);
  assert.deepEqual(front.access, { home: "view", props: "view", cal: "view", chan: "none", book: "edit", guests: "edit", team: "none", bill: "none" });
  assert.equal(front.seesMoney, false);
  assert.equal(front.seesContacts, true);
});

test("view lets someone see, only edit lets them change", () => {
  const a = { ...allAccess("none"), cal: "view", book: "edit" };
  assert.equal(allows(a, "cal", "view"), true);
  assert.equal(allows(a, "cal", "edit"), false);
  assert.equal(allows(a, "book", "edit"), true);
  assert.equal(allows(a, "team", "view"), false);
});

test("a stored access map with junk falls back to None", () => {
  const a = readAccess("custom", { home: "admin", props: "edit", cal: 3 });
  assert.equal(a.home, "none");
  assert.equal(a.props, "edit");
  assert.equal(a.cal, "none");
  assert.equal(a.bill, "none");
});

test("a role without Home starts on the first page it has", () => {
  assert.equal(firstAllowedPath(allAccess("edit")), "/broker");
  assert.equal(firstAllowedPath({ ...allAccess("none"), cal: "view", book: "view" }), "/broker/calendar");
  assert.equal(firstAllowedPath(allAccess("none")), "/broker/settings");
});

test("built-in role names are translated, custom names stay as typed", () => {
  assert.equal(roleName({ kind: "front", name: null }, en), "Front desk");
  assert.equal(roleName({ kind: "front", name: null }, ar), "الاستقبال");
  assert.equal(roleName({ kind: "custom", name: "Cleaning" }, ar), "Cleaning");
  assert.equal(people(0, en), "No one");
  assert.equal(people(2, en), "2 people");
  assert.equal(people(5, en), "5 people");
});

// ---------------------------------------------------------------------------
// Forms

const ctx = { isNew: true, teamMobiles: ["+201001234567"], teamEmails: ["hoda@nilestays.com"], takenElsewhere: false, roleIds: ["r1"], propertyIds: ["p1", "p2"] };
const member = { name: "Nada Ali", mobile: "", email: "nada@example.com", roleId: "r1", mode: "all", propertyIds: [], auto: true };

test("invite form: happy path has no errors", () => {
  assert.deepEqual(checkMember(member, ctx, en), {});
});

test("invite form: each wrong field gets the design's message", () => {
  assert.equal(checkMember({ ...member, name: "  " }, ctx, en).name, en.eName);
  assert.equal(checkMember({ ...member, mobile: "0123" }, ctx, en).mob, en.eMob);
  assert.equal(checkMember({ ...member, mobile: "010 0123 4567" }, ctx, en).mob, en.eMobTaken);
  assert.equal(checkMember({ ...member, email: "" }, ctx, en).email, en.eEmail);
  assert.equal(checkMember({ ...member, email: "not-an-email" }, ctx, en).email, en.eEmailBad);
  assert.equal(checkMember({ ...member, email: "HODA@nilestays.com" }, ctx, en).email, en.eEmailTaken);
  assert.equal(checkMember(member, { ...ctx, takenElsewhere: true }, en).email, en.eEmailOther);
  assert.equal(checkMember({ ...member, roleId: "owner-role" }, ctx, en).role, en.eRole);
  assert.equal(checkMember({ ...member, mode: "some", propertyIds: [] }, ctx, en).sel, en.eSel);
  // A property of another company doesn't count as chosen.
  assert.equal(checkMember({ ...member, mode: "some", propertyIds: ["other"] }, ctx, en).sel, en.eSel);
});

test("editing someone doesn't check the email again (only they can change it)", () => {
  assert.deepEqual(checkMember({ ...member, email: "" }, { ...ctx, isNew: false }, en), {});
});

test("Egyptian mobiles are read with or without +20 and spaces", () => {
  assert.equal(egyptMobile("010 1234 5678"), "+201012345678");
  assert.equal(egyptMobile("+20 101 234 5678"), "+201012345678");
  assert.equal(egyptMobile("1012345678"), "+201012345678");
  assert.equal(egyptMobile(""), "");
  assert.equal(egyptMobile("0131234567"), null);
  assert.equal(localMobile("+201012345678"), "01012345678");
});

test("role form: a name and at least one area", () => {
  const f = { name: "Cleaning", access: { ...allAccess("none"), cal: "view" }, seesMoney: false, seesContacts: false };
  assert.deepEqual(checkRole(f, ["Owner", "Admin"], en), {});
  assert.equal(checkRole({ ...f, name: "" }, [], en).name, en.eRoleName);
  assert.equal(checkRole({ ...f, name: "admin" }, ["Admin"], en).name, en.eRoleNameTaken);
  assert.equal(checkRole({ ...f, access: allAccess("none") }, [], en).p, en.eAreas);
});

test("closing needs the word typed exactly, in either language", () => {
  assert.equal(closeConfirmed("CLOSE"), true);
  assert.equal(closeConfirmed(" إغلاق "), true);
  assert.equal(closeConfirmed("close"), false);
  assert.equal(closeConfirmed(""), false);
});

test("member lines: invite days left, deactivated date, last seen", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  assert.equal(memberLine({ status: "INVITED", lastLoginAt: null, deactivatedAt: null, inviteExpiresAt: new Date("2026-12-16T12:00:00Z") }, en, "en", now), "Invite expires in 5 days");
  assert.equal(memberLine({ status: "INVITED", lastLoginAt: null, deactivatedAt: null, inviteExpiresAt: new Date("2026-12-10T12:00:00Z") }, en, "en", now), en.inviteExpired);
  assert.equal(memberLine({ status: "ACTIVE", lastLoginAt: null, deactivatedAt: null, inviteExpiresAt: null }, en, "en", now), en.lastNever);
  assert.equal(memberLine({ status: "ACTIVE", lastLoginAt: new Date("2026-12-11T11:58:00Z"), deactivatedAt: null, inviteExpiresAt: null }, en, "en", now), "Now");
  assert.match(memberLine({ status: "DEACTIVATED", lastLoginAt: null, deactivatedAt: new Date("2026-12-01T10:00:00Z"), inviteExpiresAt: null }, en, "en", now), /^Deactivated /);
});

test("properties line: all, one, some + new ones", () => {
  const props = [{ id: "p1", name: "Zamalek 7B" }, { id: "p2", name: "Maadi" }, { id: "p3", name: "Dahab" }];
  assert.equal(propsLabel({ allProperties: true, propertyIds: [], autoAddProperties: true }, props, en), en.allProperties);
  assert.equal(propsLabel({ allProperties: false, propertyIds: ["p1"], autoAddProperties: false }, props, en), "Zamalek 7B");
  assert.equal(propsLabel({ allProperties: false, propertyIds: ["p1", "p2"], autoAddProperties: true }, props, en), "2 of 3 properties + new ones");
});

// ---------------------------------------------------------------------------
// What other pages show ("Dash for now", Ossama 2026-12-11)

const booking = (id, propertyId, guestId) => ({
  id,
  propertyId,
  guestId,
  rate: 900,
  nightly: [{ d: "2026-12-20", p: 900 }],
  cleaning: 100,
  tax: 50,
  total: 1050,
  commission: 150,
  paid: 500,
  payments: [{ kind: "payment", amount: 500, method: "cash", date: "2026-12-11" }],
  cancel: null,
  events: [
    { kind: "payment", params: { a: 500, m: "cash" }, by: "Karim", at: "" },
    { kind: "moved", params: { a: 1, b: 2 }, by: "Karim", at: "" },
  ],
});
const bookingsData = () => ({
  today: "2026-12-11",
  bookings: [booking("b1", "p1", "g1"), booking("b2", "p2", "g2")],
  requests: [
    { id: "r1", propertyId: "p1", total: 2000, payout: 1700 },
    { id: "r2", propertyId: "p2", total: 3000, payout: 2600 },
  ],
  guests: [
    { id: "g1", name: "Ahmed", phone: "+201001112222", email: "a@x.com", emailKind: "real" },
    { id: "g2", name: "Sara", phone: "+201003334444", email: "s@x.com", emailKind: "real" },
  ],
  properties: [{ id: "p1", name: "A" }, { id: "p2", name: "B" }],
  units: [{ id: "u1", propertyId: "p1" }, { id: "u2", propertyId: "p2" }],
  platforms: [],
});
const everything = { propertyIds: null, seesMoney: true, seesContacts: true };

test("Owner-type access leaves Bookings and Guests untouched", () => {
  const d = bookingsData();
  assert.deepEqual(scopeBookings(d, everything), d);
});

test("no prices: every amount on Bookings becomes a dash, nothing else changes", () => {
  const d = scopeBookings(bookingsData(), { ...everything, seesMoney: false });
  const b = d.bookings[0];
  for (const v of [b.rate, b.cleaning, b.tax, b.total, b.commission, b.paid, b.nightly[0].p, b.payments[0].amount, b.events[0].params.a]) assert.ok(Number.isNaN(v));
  assert.equal(b.events[1].params.a, 1, "an apartment number in the history is not money");
  assert.ok(Number.isNaN(d.requests[0].total) && Number.isNaN(d.requests[0].payout));
  assert.equal(d.guests[0].phone, "+201001112222");
});

test("no guest contacts: phone and email are emptied, the name stays", () => {
  const d = scopeBookings(bookingsData(), { ...everything, seesContacts: false });
  assert.equal(d.guests[0].name, "Ahmed");
  assert.equal(d.guests[0].phone, "");
  assert.equal(d.guests[0].email, "");
  assert.equal(d.bookings[0].total, 1050);
});

test("chosen properties: only their bookings, requests, guests and units", () => {
  const d = scopeBookings(bookingsData(), { ...everything, propertyIds: ["p1"] });
  assert.deepEqual(d.bookings.map((b) => b.id), ["b1"]);
  assert.deepEqual(d.requests.map((r) => r.id), ["r1"]);
  assert.deepEqual(d.guests.map((g) => g.id), ["g1"]);
  assert.deepEqual(d.properties.map((p) => p.id), ["p1"]);
  assert.deepEqual(d.units.map((u) => u.id), ["u1"]);
});

test("Calendar: chosen properties only, and no prices means dashes", () => {
  const data = {
    today: "2026-12-11",
    properties: [{ id: "p1" }, { id: "p2" }],
    types: [
      { id: "t1", propertyId: "p1", price: 900, derived: { adjustment: "pct", value: 10 } },
      { id: "t2", propertyId: "p2", price: 700, derived: null },
    ],
    overrides: { "t1|2026-12-20": { price: 1000 }, "t2|2026-12-20": { price: 800 }, "t1|2026-12-21": { stop: true } },
    booked: { "t1|2026-12-20": 1, "t2|2026-12-20": 1 },
    notes: { "t2|2026-12-20": "x" },
    bookings: [{ id: "b1", propertyId: "p1", total: 1050, rate: null }, { id: "b2", propertyId: "p2", total: 50, rate: 5 }],
    platforms: [],
    failed: 0,
    // Design v111: calendar-link blocks and nights closed on some platforms.
    blocks: [{ id: "k1", unitTypeId: "t1" }, { id: "k2", unitTypeId: "t2" }],
    closures: { "t1|2026-12-22": [{ id: "abb", name: "Airbnb" }], "t2|2026-12-22": [{ id: "abb", name: "Airbnb" }] },
  };
  const d = scopeCalendar(data, { propertyIds: ["p1"], seesMoney: false, seesContacts: true });
  assert.deepEqual(d.blocks.map((b) => b.id), ["k1"]);
  assert.deepEqual(Object.keys(d.closures), ["t1|2026-12-22"]);
  assert.deepEqual(d.types.map((t) => t.id), ["t1"]);
  assert.ok(Number.isNaN(d.types[0].price));
  assert.deepEqual(Object.keys(d.overrides).sort(), ["t1|2026-12-20", "t1|2026-12-21"]);
  assert.ok(Number.isNaN(d.overrides["t1|2026-12-20"].price));
  assert.equal(d.overrides["t1|2026-12-21"].stop, true);
  assert.deepEqual(Object.keys(d.booked), ["t1|2026-12-20"]);
  assert.deepEqual(d.notes, {});
  assert.deepEqual(d.bookings.map((b) => b.id), ["b1"]);
  assert.ok(Number.isNaN(d.bookings[0].total));
  assert.equal(d.bookings[0].rate, null);
});

test("Channels: chosen properties only", () => {
  const data = {
    accounts: [],
    conns: [{ propertyId: "p1" }, { propertyId: "p2" }],
    props: [{ id: "p1" }, { id: "p2" }],
    units: [{ id: "u1", propertyId: "p1" }, { id: "u2", propertyId: "p2" }],
    listings: [{ propertyId: null }, { propertyId: "p2" }],
    links: [{ unitTypeId: "u1" }, { unitTypeId: "u2" }],
    future: { "u1|abb": [], "u2|abb": [] },
    unlisted: ["u2|abb"],
    example: { unit: "x", price: 500, currency: "EGP" },
    issues: [],
    notices: [],
    // Design v111: calendar links, one per unit type.
    ical: [{ id: "i1", unitTypeId: "u1" }, { id: "i2", unitTypeId: "u2" }],
  };
  const d = scopeChannels(data, { propertyIds: ["p1"], seesMoney: false, seesContacts: true });
  assert.deepEqual(d.ical.map((k) => k.id), ["i1"]);
  assert.deepEqual(d.props.map((p) => p.id), ["p1"]);
  assert.equal(d.conns.length, 1);
  assert.deepEqual(d.links.map((l) => l.unitTypeId), ["u1"]);
  assert.deepEqual(Object.keys(d.future), ["u1|abb"]);
  assert.deepEqual(d.unlisted, []);
  assert.equal(d.listings.length, 1);
  assert.ok(Number.isNaN(d.example.price));
});

test("Home: revenue and average price show a dash for roles without prices", () => {
  const data = { kpis: [{ k: "Occupancy", v: "50%" }, { k: "Revenue", v: "EGP 9,000" }] };
  assert.deepEqual(scopeHome(data, { seesMoney: false }, ["Revenue"]).kpis, [{ k: "Occupancy", v: "50%" }, { k: "Revenue", v: "–" }]);
  assert.equal(scopeHome(data, { seesMoney: true }, ["Revenue"]), data);
});

test("property scope: null means every property", () => {
  assert.equal(propertyVisible({ propertyIds: null }, "p9"), true);
  assert.equal(propertyVisible({ propertyIds: ["p1"] }, "p1"), true);
  assert.equal(propertyVisible({ propertyIds: ["p1"] }, "p2"), false);
  assert.equal(propertyVisible({ propertyIds: ["p1"] }, null), false);
});

test("money formatters write a hidden amount as a dash", async () => {
  const { formatMoney } = await import("../lib/property-rules.ts");
  const { money } = await import("../lib/home-rules.ts");
  assert.equal(formatMoney(NaN, "EGP", "en"), "–");
  assert.equal(formatMoney(1500, "EGP", "en"), "EGP 1,500");
  assert.equal(money(NaN, "ar"), "–");
  assert.match(read("lib/booking-i18n.ts"), /money: \(\(n: number, cur = "EGP"\) => \(!Number\.isFinite\(n\) \? "–"/);
  assert.match(read("lib/booking-i18n.ts"), /money: \(n: number, cur = "EGP"\) => \(!Number\.isFinite\(n\) \? "–"/);
});

// ---------------------------------------------------------------------------
// Both languages

test("Arabic and English have the same keys", () => {
  const keys = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v, `${p}${k}.`) : [`${p}${k}`])).sort();
  assert.deepEqual(keys(ar), keys(en));
  for (const k of keys(ar)) {
    const v = k.split(".").reduce((o, x) => o[x], ar);
    assert.ok(typeof v === "string" && v.length > 0, k);
  }
  assert.equal(fill(en.noAccess, { r: "Manager", n: "Karim" }), "Your role (Manager) doesn’t include this section. Ask Karim for it.");
});

// ---------------------------------------------------------------------------
// Server checks

const actionFns = (file) => {
  const src = read(file);
  return src
    .split("export async function ")
    .slice(1)
    .map((part) => ({ name: part.slice(0, part.indexOf("(")), body: part }));
};

test("every Account settings action checks the signed-in person and their role", () => {
  for (const { name, body } of actionFns("app/actions/team.ts")) {
    assert.match(body, /const current = await getCurrentBroker\(\);\n  if \(!current\) return signedOut;/, name);
    if (["reloadSettings", "saveMyProfile", "sendMyPasswordLink", "signOutMyOtherDevices"].includes(name)) continue;
    assert.match(body, /can\(current, "(team|bill)", "(edit|view)"\)|access\.kind !== "owner"/, name);
  }
  // Only the Owner transfers ownership or closes the account.
  const src = read("app/actions/team.ts");
  for (const fn of ["sendOwnershipCode", "transferTeamOwnership", "closeTeamAccount"]) {
    assert.match(src.slice(src.indexOf(`export async function ${fn}(`)), /^[^]*?current\.access\.kind !== "owner"/, fn);
  }
});

test("every broker page action checks the role and the person's properties", () => {
  for (const file of ["bookings", "calendar", "channels", "home", "properties", "rooms"]) {
    for (const { name, body } of actionFns(`app/actions/${file}.ts`)) {
      assert.match(body, /const current = await getCurrentBroker\(\);\n  if \(!current[^\n]*\n  if \(!may\(current, "(book|guests|cal|chan|home|props)"/, `${file}.${name}`);
    }
  }
  const b = read("app/actions/bookings.ts");
  assert.match(b.slice(b.indexOf("export async function addPayment(")), /^[^]*?!current\.access\.seesMoney/);
  const c = read("app/actions/calendar.ts");
  assert.match(c, /if \(!current\.access\.seesMoney && spec\.mode !== "keep"\) return notAllowed;/);
});

test("every broker page closes for a role without its area", () => {
  const pages = {
    "app/broker/bookings/page.tsx": "book",
    "app/broker/guests/page.tsx": "guests",
    "app/broker/calendar/page.tsx": "cal",
    "app/broker/channels/page.tsx": "chan",
    "app/broker/properties/page.tsx": "props",
    "app/broker/properties/[id]/page.tsx": "props",
  };
  for (const [p, area] of Object.entries(pages)) assert.match(read(p), new RegExp(`current\\.access\\.areas\\.${area} === "none"\\) return <NoAccessPage`), p);
  for (const p of ["app/broker/properties/new/page.tsx", "app/broker/properties/[id]/edit/page.tsx", "app/broker/properties/[id]/rooms/page.tsx"]) {
    assert.match(read(p), /current\.access\.areas\.props !== "edit"\) return <NoAccessPage/, p);
  }
  assert.match(read("app/broker/(home)/page.tsx"), /areas\.home === "none"\) redirect\(firstAllowedPath/);
  for (const p of ["app/broker/bookings/page.tsx", "app/broker/guests/page.tsx"]) assert.match(read(p), /scopeBookings\(/);
  assert.match(read("app/broker/calendar/page.tsx"), /scopeCalendar\(/);
  assert.match(read("app/broker/channels/page.tsx"), /scopeChannels\(/);
});

test("the receipt page needs Plan and billing and the company's own payment", () => {
  const src = read("app/broker/receipt/[id]/page.tsx");
  assert.match(src, /allows\(current\.access\.areas, "bill", "view"\)\) notFound\(\)/);
  assert.match(read("lib/team-data.ts"), /brokerPayment\.findFirst\(\{ where: \{ id: paymentId, brokerId, voidedAt: null \}/);
});

test("a closed account can't sign in and shows the closed message", () => {
  assert.match(read("app/actions/broker-auth.ts"), /closedAt/);
  assert.match(read("app/actions/brokers.ts"), /closedAt: null/);
});

test("ownership codes never open a sign-up", () => {
  assert.match(read("app/api/site/auth/verify/route.ts"), /where: \{ phone, purpose: "signup", verifiedAt: null \}/);
  assert.match(read("app/api/site/auth/otp/route.ts"), /purpose: "signup", verifiedAt: null/);
});

test("the Account settings database change has its migration and only adds", () => {
  const dir = "prisma/migrations/20261211180000_account_settings/migration.sql";
  assert.ok(existsSync(root + dir));
  const sql = read(dir);
  assert.match(sql, /CREATE TABLE "BrokerRole"/);
  assert.match(sql, /CREATE TABLE "BrokerTeamLog"/);
  assert.doesNotMatch(sql, /DROP (TABLE|COLUMN)|DELETE FROM|ALTER COLUMN [^\n]* TYPE/i);
  assert.ok(readdirSync(root + "prisma/migrations").includes("20261211180000_account_settings"));
});

test("the side menu hides areas a role lacks and always offers Settings", () => {
  const shell = read("components/broker/BrokerShell.tsx");
  // Changed deliberately 27 Dec 2026: the same filter now also hides Reviews
  // when the plan doesn't include it (Ossama).
  assert.match(shell, /\.filter\(\(l\) => areas\[SECTION_AREA\[l\.key\]\] !== "none" && /);
  assert.match(shell, /href="\/broker\/settings"/);
});

test("closing the account signs everyone out in the database but keeps the closed panel on screen", () => {
  const data = read("lib/team-data.ts");
  const close = data.slice(data.indexOf("export async function closeAccount"));
  assert.match(close.slice(0, 1500), /brokerSession\.deleteMany\(\{ where: \{ brokerUser: \{ brokerId: actor\.brokerId \} \} \}\)/);
  const actions = read("app/actions/team.ts");
  const action = actions.slice(actions.indexOf("export async function closeTeamAccount"));
  const body = action.slice(0, action.indexOf("\n}\n"));
  // Clearing the cookie inside the action makes Next.js re-render the page and jump to sign-in.
  assert.doesNotMatch(body, /endBrokerSession|cookies\(\)/);
});
