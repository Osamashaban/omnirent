// Alerts (Claude Design App_Alerts, Ops_Alerts, AlertMessages and My profile
// › Alerts, v104): which partner event makes which alert and how urgent it
// is, who on the team gets it and how, role scoping (areas, properties,
// money), the 30-minute reminder, Ops filters and search, WhatsApp status
// updates and signatures, both languages, the migration, and that every
// alert action checks who is signed in.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createHmac } from "node:crypto";
import { fileURLToPath } from "node:url";

import {
  EVENT_RULES,
  IGNORED_EVENTS,
  ruleFor,
  bookingEvent,
  areaOf,
  canMarkDone,
  DEFAULT_PREFS,
  readPrefs,
  channelsFor,
  SWITCHABLE_KEYS,
  canSee,
  canFix,
  recipients,
  reminderDue,
  opsLate,
  overThirty,
  keepUntil,
  alertKey,
  ownerOrder,
  opsOrder,
  ownerBadge,
  opsBadge,
  opsMatch,
  opsSearch,
  nextWaStatus,
  dayText,
  rangeText,
  nightsBetween,
  moneyText,
  agoText,
  durText,
  namesText,
  alertText,
  sentText,
  waText,
  fixedText,
  syncProblemText,
  noteOk,
  waLink,
  telLink,
} from "../lib/alert-rules.ts";
import { ALERT_DICTS } from "../lib/alert-i18n.ts";
import { statusUpdates, signatureOk, TEMPLATES, ALERTS_SENDER_DISPLAY } from "../lib/whatsapp.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (p) => readFileSync(root + p, "utf8");
const en = ALERT_DICTS.en;
const ar = ALERT_DICTS.ar;
const min = 60_000;
const now = new Date("2026-12-16T12:00:00Z");
const ago = (ms) => new Date(now.getTime() - ms);

const member = (over = {}) => ({
  id: "u1",
  name: "Karim Adel",
  email: "k@example.com",
  mobile: "+201000000000",
  kind: "admin",
  areas: { home: "view", props: "edit", cal: "edit", chan: "edit", book: "edit", guests: "edit", team: "edit", bill: "edit" },
  propertyIds: null,
  seesMoney: true,
  prefs: { ...DEFAULT_PREFS },
  ...over,
});

// ---------------------------------------------------------------------------
// Events to alerts (the handoff table)

test("partner events map to the design's alert levels", () => {
  for (const e of ["sync_error", "disconnect_channel", "deactivate_channel", "channel_removal_warning", "disconnect_listing", "booking_unmapped_room", "booking_unmapped_rate", "reservation_request", "alteration_request"]) {
    assert.equal(ruleFor(e)?.level, "urgent", e);
  }
  for (const e of ["rate_error", "sync_warning", "inquiry"]) assert.equal(ruleFor(e)?.level, "important", e);
  for (const e of ["booking_new", "booking_modification", "booking_cancellation"]) assert.equal(ruleFor(e)?.level, "info", e);
  assert.equal(ruleFor("non_acked_booking")?.level, "ops");
  assert.equal(ruleFor("booking_unmapped_room")?.kind, "link");
  assert.equal(ruleFor("reservation_request")?.kind, "request");
  assert.equal(ruleFor("disconnect_channel")?.kind, "reconnect");
  assert.equal(ruleFor("rate_error")?.kind, "price");
  assert.equal(ruleFor("booking_cancellation")?.kind, "cancel");
});

// Design v105: raw review events still make no alert by themselves; Reviews
// raises its own (review_new, review_low, guest_review_due) after checking
// the account's plan.
test("guest messages and raw review events make no alert", () => {
  for (const e of IGNORED_EVENTS) assert.equal(ruleFor(e), null);
  assert.deepEqual(IGNORED_EVENTS.sort(), ["message", "review", "updated_review"]);
  assert.equal(ruleFor("something_new"), null);
  assert.ok(!("message" in EVENT_RULES));
});

test("Reviews alerts: a new review is Info, a low score and a guest still to review are Important", () => {
  assert.deepEqual(ruleFor("review_new"), { level: "info", kind: "review" });
  assert.deepEqual(ruleFor("review_low"), { level: "important", kind: "review" });
  assert.deepEqual(ruleFor("guest_review_due"), { level: "important", kind: "guestrev" });
});

test("a booking event is split by the booking's status", () => {
  assert.equal(bookingEvent("new"), "booking_new");
  assert.equal(bookingEvent("modified"), "booking_modification");
  assert.equal(bookingEvent("cancelled"), "booking_cancellation");
});

test("alerts belong to the area of the app that fixes them", () => {
  assert.equal(areaOf("price"), "cal");
  for (const k of ["reconnect", "listing", "retry", "warning"]) assert.equal(areaOf(k), "chan", k);
  for (const k of ["request", "link", "booking", "cancel", "inquiry", "missed"]) assert.equal(areaOf(k), "book", k);
});

test("only price, question, warning and info alerts can be marked done by hand", () => {
  assert.ok(canMarkDone("important", "price"));
  assert.ok(canMarkDone("important", "inquiry"));
  assert.ok(canMarkDone("important", "warning"));
  assert.ok(canMarkDone("info", "booking"));
  assert.ok(!canMarkDone("urgent", "reconnect"));
  assert.ok(!canMarkDone("urgent", "request"));
  assert.ok(!canMarkDone("urgent", "link"));
});

// ---------------------------------------------------------------------------
// Who gets what

// Changed on purpose (Ossama, 2026-12-27): email is mandatory for every alert
// and WhatsApp is the person's own switch for every level, urgent included,
// off until they turn it on. Before, urgent always went by WhatsApp and email
// could be turned off.
test("default settings: email on, every WhatsApp switch off", () => {
  assert.deepEqual(DEFAULT_PREFS, { urgWa: false, impWa: false, impEmail: true, infWa: false, infEmail: true, rcptWa: false });
  assert.deepEqual(readPrefs(null), DEFAULT_PREFS);
  assert.deepEqual(readPrefs([]), DEFAULT_PREFS);
  assert.deepEqual(readPrefs({ impWa: true, infEmail: "yes", other: true }), { ...DEFAULT_PREFS, impWa: true });
  assert.deepEqual(readPrefs({ urgWa: true, rcptWa: true }), { ...DEFAULT_PREFS, urgWa: true, rcptWa: true });
});

test("email always goes; WhatsApp only when switched on for that level", () => {
  const off = { urgWa: false, impWa: false, impEmail: false, infWa: false, infEmail: false, rcptWa: false };
  assert.deepEqual(channelsFor("urgent", off), { wa: false, email: true });
  assert.deepEqual(channelsFor("urgent", { ...off, urgWa: true }), { wa: true, email: true });
  assert.deepEqual(channelsFor("important", off), { wa: false, email: true });
  assert.deepEqual(channelsFor("important", { ...off, impWa: true }), { wa: true, email: true });
  assert.deepEqual(channelsFor("info", off), { wa: false, email: true });
  assert.deepEqual(channelsFor("info", { ...off, infWa: true }), { wa: true, email: true });
  assert.deepEqual(channelsFor("important", { ...off, urgWa: true, infWa: true }), { wa: false, email: true }, "one level's switch doesn't open another");
  assert.deepEqual(channelsFor("ops", { urgWa: true, impWa: true, impEmail: true, infWa: true, infEmail: true, rcptWa: true }), { wa: false, email: false });
});

test("only WhatsApp switches can be changed, never email", () => {
  assert.deepEqual([...SWITCHABLE_KEYS], ["urgWa", "impWa", "infWa", "rcptWa"]);
});

test("a person sees and gets an alert only for areas and properties their role opens", () => {
  const front = member({ areas: { ...member().areas, chan: "none", book: "view" }, propertyIds: ["p1"] });
  assert.ok(!canSee(front, "reconnect", "p1"), "no Channels area");
  assert.ok(canSee(front, "booking", "p1"));
  assert.ok(!canSee(front, "booking", "p2"), "other property");
  assert.ok(!canSee(front, "booking", null), "account-wide alert with a property scope");
  assert.ok(!canFix(front, "request", "p1"), "view only can't answer");
  assert.ok(canFix(member(), "request", null));
  assert.ok(canSee(member(), "booking", null), "all properties sees account-wide alerts");
});

test("recipients: the owner first, people without access left out, Ops-only to nobody", () => {
  const owner = member({ id: "o", name: "Mona", kind: "owner" });
  const admin = member({ id: "a", name: "Ali" });
  const noBook = member({ id: "n", name: "Nour", areas: { ...member().areas, book: "none" } });
  const list = recipients([admin, noBook, owner], "urgent", "request", "p1");
  assert.deepEqual(list.map((d) => d.member.id), ["o", "a"]);
  assert.ok(list.every((d) => d.email && !d.wa), "email always, WhatsApp off by default");
  assert.deepEqual(recipients([owner], "ops", "missed", null), []);
  const quiet = member({ prefs: { urgWa: false, impWa: false, impEmail: false, infWa: false, infEmail: false, rcptWa: false } });
  assert.deepEqual(recipients([quiet], "info", "booking", null).map((d) => d.email), [true], "email can't be turned off");
});

// ---------------------------------------------------------------------------
// Timing

test("the reminder goes once, 30 minutes after an urgent alert that is still open", () => {
  const a = { level: "urgent", status: "open", createdAt: ago(30 * min), reminderAt: null };
  assert.ok(reminderDue(a, now));
  assert.ok(!reminderDue({ ...a, createdAt: ago(29 * min) }, now));
  assert.ok(!reminderDue({ ...a, reminderAt: now }, now), "only once");
  assert.ok(!reminderDue({ ...a, status: "fixed" }, now));
  assert.ok(!reminderDue({ ...a, level: "important" }, now));
});

test("Ops: urgent over 30 minutes, late after 2 hours with nobody on it", () => {
  const a = { level: "urgent", createdAt: ago(2 * 60 * min), opsOwnerId: null };
  assert.ok(opsLate(a, now));
  assert.ok(!opsLate({ ...a, opsOwnerId: "x" }, now));
  assert.ok(!opsLate({ ...a, createdAt: ago(119 * min) }, now));
  assert.ok(overThirty({ level: "urgent", createdAt: ago(31 * min) }, now));
  assert.ok(!overThirty({ level: "important", createdAt: ago(300 * min) }, now));
});

test("fixed alerts are kept 90 days", () => {
  assert.equal(keepUntil(now).getTime() - now.getTime(), 90 * 86_400_000);
});

test("the same open problem stays one alert", () => {
  const k1 = alertKey({ event: "disconnect_channel", platform: "bdc", propertyId: "p1", brokerId: "b" });
  const k2 = alertKey({ event: "deactivate_channel", platform: "bdc", propertyId: "p1", brokerId: "b" });
  assert.equal(k1, k2, "both are a reconnect");
  assert.notEqual(k1, alertKey({ event: "disconnect_channel", platform: "bdc", propertyId: "p2", brokerId: "b" }));
  assert.notEqual(k1, alertKey({ event: "disconnect_channel", platform: "bdc", propertyId: "p1", brokerId: "c" }), "per account");
});

// ---------------------------------------------------------------------------
// Lists and counts

test("owner order: Urgent, Important, Info; newest first; Ops oldest first", () => {
  const list = [
    { id: 1, level: "info", createdAt: ago(1 * min) },
    { id: 2, level: "urgent", createdAt: ago(50 * min) },
    { id: 3, level: "important", createdAt: ago(5 * min) },
    { id: 4, level: "urgent", createdAt: ago(10 * min) },
  ];
  assert.deepEqual(ownerOrder(list).map((a) => a.id), [4, 2, 3, 1]);
  assert.deepEqual(opsOrder(list).map((a) => a.id), [2, 4, 3, 1]);
});

test("menu counts: owner counts Urgent + Important, Ops counts Urgent + Ops-only", () => {
  const list = [{ level: "urgent" }, { level: "important" }, { level: "info" }, { level: "ops" }];
  assert.equal(ownerBadge(list), 2);
  assert.equal(opsBadge(list), 2);
});

test("Ops filters and search", () => {
  const a = { level: "urgent", createdAt: ago(40 * min), waStatus: "failed" };
  assert.ok(opsMatch("all", a, now));
  assert.ok(opsMatch("urgent", a, now));
  assert.ok(opsMatch("late", a, now));
  assert.ok(opsMatch("failed", a, now));
  assert.ok(!opsMatch("ops", a, now));
  assert.ok(opsMatch("ops", { ...a, level: "ops" }, now));
  assert.ok(!opsMatch("failed", { ...a, waStatus: "read" }, now));
  const card = { account: "Nile Stays", owner: "Mona Ali", property: "Zamalek flat" };
  assert.ok(opsSearch("", card));
  assert.ok(opsSearch("  nile ", card));
  assert.ok(opsSearch("MONA", card));
  assert.ok(!opsSearch("cairo", card));
});

// ---------------------------------------------------------------------------
// WhatsApp

test("WhatsApp status only moves forward", () => {
  assert.equal(nextWaStatus("none", "sent"), "sent");
  assert.equal(nextWaStatus("sent", "delivered"), "delivered");
  assert.equal(nextWaStatus("read", "delivered"), "read");
  assert.equal(nextWaStatus("delivered", "sent"), "delivered");
  assert.equal(nextWaStatus("sent", "failed"), "failed");
  assert.equal(nextWaStatus("read", "failed"), "read");
  assert.equal(nextWaStatus("sent", "weird"), "sent");
});

test("WhatsApp status updates are read from Meta's webhook body", () => {
  const body = { entry: [{ changes: [{ value: { statuses: [{ id: "wamid.1", status: "read" }, { id: 5, status: "x" }] } }] }] };
  assert.deepEqual(statusUpdates(body), [{ id: "wamid.1", status: "read" }]);
  assert.deepEqual(statusUpdates(null), []);
  assert.deepEqual(statusUpdates({ entry: "x" }), []);
});

test("WhatsApp webhook calls must carry Meta's signature", () => {
  const raw = '{"a":1}';
  const sig = "sha256=" + createHmac("sha256", "s3cret").update(raw).digest("hex");
  assert.ok(signatureOk(raw, sig, "s3cret"));
  assert.ok(!signatureOk(raw + " ", sig, "s3cret"));
  assert.ok(!signatureOk(raw, sig, "other"));
  assert.ok(!signatureOk(raw, sig, undefined), "no secret set = refuse");
  assert.ok(!signatureOk(raw, null, "s3cret"));
});

test("messages come from the design's number and named templates", () => {
  assert.equal(ALERTS_SENDER_DISPLAY, "+966 50 152 1242");
  // Design v106 added the payment receipt template; live codes added the
  // authentication template for sign-up and transfer codes.
  assert.deepEqual(TEMPLATES, { alert: "omnirent_alert", reminder: "omnirent_alert_reminder", receipt: "omnirent_payment_receipt", code: "omnirent_code" });
  assert.equal(waLink("+966 50 152 1242"), "https://wa.me/966501521242");
  assert.equal(telLink("+20 102 195 1559"), "tel:+201021951559");
  assert.equal(telLink(""), "");
});

// ---------------------------------------------------------------------------
// Texts, both languages

test("Arabic and English alert texts have the same keys", () => {
  const keys = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v, p + k + ".") : [p + k])).sort();
  assert.deepEqual(keys(ar), keys(en));
  for (const k of keys(en)) {
    const get = (o) => k.split(".").reduce((x, s) => x[s], o);
    assert.equal(Boolean(get(ar)), Boolean(get(en)), `Arabic ${k} is empty or extra`);
  }
});

test("dates, nights and money read naturally in both languages", () => {
  assert.equal(dayText("en", "2026-12-31"), "Dec 31");
  assert.equal(dayText("ar", "2026-12-31"), "31 ديسمبر");
  assert.equal(rangeText("en", "2026-12-20", "2026-12-23"), "Dec 20 to 23");
  assert.equal(rangeText("en", "2026-12-30", "2027-01-02"), "Dec 30 to Jan 2");
  assert.equal(rangeText("ar", "2026-12-20", "2026-12-23"), "20 إلى 23 ديسمبر");
  assert.equal(nightsBetween("2026-12-30", "2027-01-02"), 3);
  assert.equal(nightsBetween("bad", "2027-01-02"), 0);
  assert.equal(moneyText("en", 4200.4), "EGP 4,200");
  assert.equal(moneyText("ar", 4200), "4,200 ج.م");
});

test("time ago and durations", () => {
  assert.equal(agoText(en, ago(10_000), now), en.justNow);
  assert.equal(agoText(en, ago(1 * min), now), en.minAgo1);
  assert.ok(agoText(en, ago(5 * min), now).includes("5"));
  assert.ok(agoText(en, ago(3 * 60 * min), now).includes("3"));
  assert.equal(agoText(en, ago(24 * 60 * min), now), en.dayAgo1);
  assert.ok(durText(en, 90 * min).includes("1") && durText(en, 90 * min).includes("30"));
});

test("names: first names joined the way each language does", () => {
  assert.equal(namesText(en, ["Karim Adel"]), "Karim");
  assert.equal(namesText(en, []), "");
  const three = namesText(en, ["Karim Adel", "Hoda S", "Ali"]);
  assert.ok(three.startsWith("Karim, Hoda") && three.endsWith("Ali"));
  assert.ok(namesText(ar, ["كريم عادل", "هدى", "علي"]).includes("، "));
});

test("a request alert shows dates, nights, guests and price; price hidden for roles without money", () => {
  const a = { kind: "request", event: "reservation_request", platform: "abb", params: { guest: "Sara", room: "Nile view", from: "2026-12-20", to: "2026-12-23", adults: 2, children: 0, amount: 4200 }, expiresAt: new Date(now.getTime() + 90 * min) };
  const withMoney = alertText("en", a, { platformName: "Airbnb", seesMoney: true, now });
  assert.ok(withMoney.d.includes("Dec 20 to 23"));
  assert.ok(withMoney.d.includes("EGP 4,200"));
  assert.ok(withMoney.risk.includes("1") && withMoney.risk.includes("30"), "time left to answer");
  const noMoney = alertText("en", a, { platformName: "Airbnb", seesMoney: false, now });
  assert.ok(!noMoney.d.includes("4,200"), "price hidden");
  assert.ok(!JSON.stringify(alertText("ar", a, { platformName: "Airbnb", seesMoney: false, now })).includes("4,200"));
  assert.ok(!JSON.stringify(alertText("en", { kind: "booking", event: "booking_new", platform: "bdc", params: { amount: 999 } }, { platformName: "Booking.com", seesMoney: false, now })).includes("999"));
});

test("alert texts fill every placeholder in both languages", () => {
  const kinds = ["reconnect", "listing", "request", "link", "retry", "warning", "price", "inquiry", "booking", "cancel", "missed"];
  for (const lang of ["en", "ar"]) {
    for (const kind of kinds) {
      const x = alertText(lang, { kind, event: kind === "booking" ? "booking_modification" : "x", platform: "abb", params: {} }, { platformName: "Airbnb", seesMoney: true, now });
      for (const s of Object.values(x)) assert.ok(!/\{\w+\}/.test(s), `${lang} ${kind}: ${s}`);
      assert.ok(x.t, `${lang} ${kind} has a title`);
    }
  }
});

test("who was told, WhatsApp status and how it was fixed", () => {
  assert.equal(sentText(en, { level: "info", sentTo: [], emailSent: false, waStatus: "none" }), en.sentNone);
  assert.ok(sentText(en, { level: "urgent", sentTo: ["Karim A"], emailSent: true, waStatus: "sent" }).includes("Karim"));
  assert.equal(waText(en, "notSetUp"), en.waNotSetUp);
  assert.equal(waText(en, "read"), en.waRead);
  assert.ok(fixedText(en, "auto", "", "2h").includes("2h"));
  assert.ok(fixedText(en, "linked", "Mona", "1h").includes("Mona"));
  assert.ok(syncProblemText(en, "conn", 1).includes(en.oneProperty));
  assert.ok(syncProblemText(ar, "listing", 3).includes("3"));
});

test("Ops notes must have text and stay under 1,000 characters", () => {
  assert.equal(noteOk("  called her  "), "called her");
  assert.equal(noteOk("   "), null);
  assert.equal(noteOk(5), null);
  assert.equal(noteOk("x".repeat(1001)), null);
});

// ---------------------------------------------------------------------------
// Wiring

test("the Alerts database change has its migration and adds the Ops module", () => {
  const dir = "prisma/migrations/20261216150000_alerts/migration.sql";
  assert.ok(existsSync(root + dir));
  const sql = read(dir);
  assert.match(sql, /CREATE TABLE "Alert"/);
  assert.match(sql, /CREATE TABLE "AlertNote"/);
  assert.match(sql, /ADD COLUMN\s+"alertPrefs"/);
  assert.match(sql, /'module_alerts',\s*'alerts',\s*'Alerts'/);
  assert.match(sql, /role_super_admin/);
  assert.doesNotMatch(sql, /DROP (TABLE|COLUMN)/, "additive only");
  assert.match(read("prisma/schema.prisma"), /model Alert \{/);
  assert.match(read("lib/modules.ts"), /key: "alerts"/);
});

test("every alert action checks who is signed in, and Ops actions need the Alerts module", () => {
  const src = read("app/actions/alerts.ts");
  assert.match(src, /^"use server";/);
  const exported = [...src.matchAll(/export async function (\w+)/g)].map((m) => m[1]);
  assert.ok(exported.length >= 12);
  for (const name of exported) {
    const body = src.slice(src.indexOf(`export async function ${name}`)).split(/\nexport async function /)[0];
    assert.ok(/getCurrentBroker|withBroker|withOps|getCurrentUser/.test(body), `${name} checks the session`);
    if (name.startsWith("ops") || name === "reloadOpsAlerts") assert.ok(/withOps|canAccess\(me\.moduleKeys, "alerts"\)/.test(body), `${name} checks the Alerts module`);
  }
  assert.match(src, /canAccess\(me\.moduleKeys, "alerts"\)/);
});

test("the partner webhook raises alerts, and the cron needs its secret", () => {
  assert.match(read("app/api/channex/webhook/route.ts"), /alertFromWebhook\(/);
  const cron = read("app/api/cron/alerts/route.ts");
  assert.match(cron, /CRON_SECRET/);
  assert.match(cron, /status: 401/);
  const wa = read("app/api/whatsapp/webhook/route.ts");
  assert.match(wa, /signatureOk\(/);
  assert.match(wa, /WHATSAPP_VERIFY_TOKEN/);
});

test("Alerts sits under Home in the owner menu and first in the Ops menu, both with a red count", () => {
  const shell = read("components/broker/BrokerShell.tsx");
  const nav = shell.slice(shell.indexOf("function SideNav"));
  const home = nav.indexOf('key === "home").map(item)');
  const alerts = nav.indexOf('href="/broker/alerts"');
  assert.ok(home > -1 && alerts > home && alerts < nav.indexOf('key !== "home").map(item)'));
  assert.match(nav, /alerts > 0/);
  const ops = read("components/ops/AppShell.tsx");
  assert.ok(ops.indexOf('"alerts"') > -1);
  assert.match(ops, /opsAlertsBadge/);
});

test("the owner page only shows alerts a person's role lets them see", () => {
  const data = read("lib/alert-data.ts");
  const load = data.slice(data.indexOf("export async function loadAlerts"));
  assert.match(load.slice(0, 1500), /visible\(/);
  assert.match(data, /seesMoney/);
});

test("Ops-only alerts have no Mark handled button (they close when the booking arrives)", () => {
  const view = read("app/alerts/OpsAlertsView.tsx");
  const i = view.indexOf("t.markHandled}");
  assert.ok(i > -1);
  assert.match(view.slice(Math.max(0, i - 400), i), /o\.level !== "ops" &&/);
});
