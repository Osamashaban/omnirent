// Claude Design, 27 Dec 2026 (v108): archive a guest, archive a lead, and
// change the sign-in email from My profile. Ossama chose "archive only", so
// neither screen keeps a delete-for-good button.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  EMAIL_CHANGE_DICTS,
  EMAIL_CHANGE_LINKS_PER_HOUR,
  EMAIL_CHANGE_LOCK_MS,
  EMAIL_CHANGE_TRIES,
  EMAIL_CHANGE_TTL_MS,
  afterWrongPassword,
  checkForm,
  confirmState,
  isLocked,
  maskEmail,
  messageDate,
} from "../lib/email-change-rules.ts";
import { changeDone, changeRequested, confirmNewEmail } from "../lib/email-change-emails.ts";
import { TABS, counts, inTab, isStale, removedOn } from "../lib/leads-rules.ts";
import { LEADS_DICTS } from "../lib/leads-i18n.ts";

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const keys = (o) => Object.keys(o).sort();
const fnBody = (text, name) => {
  const i = text.indexOf(`export async function ${name}(`);
  assert.ok(i >= 0, `${name} exists`);
  const j = text.indexOf("\nexport ", i + 10);
  return text.slice(i, j < 0 ? undefined : j);
};

// ---------------------------------------------------------------------------
// Database

test("the migration only adds: two archive columns on guests and leads, the lock columns, the EmailChange table", () => {
  const sql = src("prisma/migrations/20261227120000_archive_and_email_change/migration.sql");
  assert.doesNotMatch(sql, /\bDROP\b|DELETE FROM|\bRENAME\b|ALTER COLUMN|TRUNCATE/i);
  assert.match(sql, /ALTER TABLE "Guest" ADD COLUMN "archivedAt" TIMESTAMP\(3\),\nADD COLUMN "archivedByName" TEXT NOT NULL DEFAULT ''/);
  assert.match(sql, /ALTER TABLE "Lead" ADD COLUMN "archivedAt" TIMESTAMP\(3\),\nADD COLUMN "archivedByName" TEXT NOT NULL DEFAULT ''/);
  assert.match(sql, /ALTER TABLE "BrokerUser" ADD COLUMN "emailChangeFails" INTEGER NOT NULL DEFAULT 0,\nADD COLUMN "emailChangeLockedUntil" TIMESTAMP\(3\)/);
  assert.match(sql, /CREATE UNIQUE INDEX "EmailChange_tokenHash_key"/);
  assert.match(sql, /CREATE UNIQUE INDEX "EmailChange_stopHash_key"/);
  assert.match(sql, /ON DELETE CASCADE/);
  const schema = src("prisma/schema.prisma");
  assert.match(schema, /model EmailChange \{/);
});

// ---------------------------------------------------------------------------
// Guest archive

test("guests: Delete personal data is gone; Archive and Restore replace it", () => {
  const app = src("app/broker/guests/GuestsApp.tsx");
  const actions = src("app/actions/bookings.ts");
  const data = src("lib/booking-data.ts");
  assert.doesNotMatch(app, /deleteGuestPersonalData|DeleteDialog|t\.deleteData/);
  assert.doesNotMatch(actions, /deleteGuestPersonalData|deleteGuestData/);
  assert.doesNotMatch(data, /export async function deleteGuestData/);
  assert.match(app, /archiveGuestProfile\(g\.id\)/);
  assert.match(app, /restoreGuestProfile\(g\.id\)/);
  // Undo in the toast restores the guest just archived.
  assert.match(app, /const r = await ctx\.run\(\(\) => restoreGuestProfile\(id\)\);\n\s*if \(r\) ctx\.say\(r\.ok \? t\.arch\.toastUndone : t\.arch\.errRestore\);/);
});

test("guests: each archive action checks the signed-in owner, the Guests area, the guest's property scope and the id", () => {
  const actions = src("app/actions/bookings.ts");
  for (const name of ["archiveGuestProfile", "restoreGuestProfile"]) {
    const b = fnBody(actions, name);
    assert.match(b, /const current = await getCurrentBroker\(\);\n\s*if \(!current\) return signedOut;/, name);
    assert.match(b, /if \(!may\(current, "guests"\) \|\| !\(await guestInScope\(current, id\)\)\) return notAllowed;/, name);
    assert.match(b, /if \(!isRowId\(id\)\) return failed;/, name);
    assert.match(b, /current\.broker\.id/, `${name} stays inside the company`);
  }
});

test("guests: can't archive while a stay is current or coming; archiving keeps every other field", () => {
  const data = src("lib/booking-data.ts");
  const b = fnBody(data, "archiveGuest");
  assert.match(b, /status: \{ not: "cancelled" \}, checkedOutAt: null, departure: \{ gte: new Date\(today\) \}/);
  assert.match(b, /if \(upcoming\) return \{ ok: false, error: "upcoming", next: upcoming\.id \};/);
  assert.match(b, /data: \{ archivedAt: new Date\(\), archivedByName: byName\.slice\(0, 120\) \}/);
  // Nothing personal is cleared: no name/phone/email wipe as the old delete did.
  assert.doesNotMatch(b, /name: ""|phone: ""|deletedAt: new Date/);
  const r = fnBody(data, "restoreGuest");
  assert.match(r, /where: \{ id, brokerId, mergedIntoId: null, deletedAt: null \}, data: \{ archivedAt: null, archivedByName: "" \}/);
});

test("guests: a new booking brings an archived guest back automatically", () => {
  const data = src("lib/booking-data.ts");
  // Manual booking for an existing guest.
  assert.match(data, /if \(guest\?\.archivedAt\) await tx\.guest\.update\(\{ where: \{ id: guest\.id \}, data: \{ archivedAt: null, archivedByName: "" \} \}\);/);
  // Channel booking matched to a guest by mobile or email.
  assert.match(data, /email: found\.email \|\| d\.email, country: found\.country \|\| d\.country, archivedAt: null, archivedByName: "" \}/);
});

test("guests: archived guests leave the list and search, and the new-booking guest picker; Don't rent still warns", () => {
  const app = src("app/broker/guests/GuestsApp.tsx");
  assert.match(app, /all\.filter\(\(x\) => \(tab === "archived" \? Boolean\(x\.g\.archivedOn\) : !x\.g\.archivedOn\)\)/);
  const dlg = src("app/broker/bookings/BookingDialogs.tsx");
  assert.match(dlg, /data\.guests\.filter\(\(g\) => !g\.deleted && !g\.archivedOn && `\$\{g\.name\} \$\{g\.phone\}`/);
  assert.match(dlg, /data\.guests\.find\(\(g\) => g\.id === guestId && !g\.deleted && !g\.archivedOn\)/);
  // The Don't rent check looks at every guest, archived or not.
  assert.match(dlg, /: data\.guests\.find\(\n\s*\(g\) =>\n\s*g\.blocked &&/);
  // Archived guests show no New booking / Archive buttons, only Restore.
  assert.match(app, /className="flex flex-wrap gap-2" hidden=\{archived\}/);
  assert.match(app, /\{!g\.deleted && !archived && !ctx\.readOnly && \(/);
});

test("guests: texts are the design's, in both languages", () => {
  const i18n = src("lib/booking-i18n.ts");
  for (const s of [
    "Archived guests don’t show in the list, in search or when picking a guest for a new booking. The Don’t rent warning still works.",
    "Guests you archive show up here. Archiving hides them from your list without deleting their stays.",
    "Hides them from your guest list and search. Their stays, payments and notes stay as they are.",
    "They’ll be hidden from your guest list and search. Their stays, payments and notes stay as they are. You can restore them anytime from Archived, and if they book again we restore them automatically.",
    "`They have an upcoming booking (${x}). Archive them after the stay ends, or cancel the booking first.`",
    "`Archived on ${d} by ${b}. Hidden from your guest list and search. Their past stays stay in Bookings.`",
    "`${n} archived. Find them under Archived.`",
    "Undone. The guest is back in your list.",
    "`${n} is back in your guest list.`",
    "Couldn’t archive the guest. Check your connection and try again.",
    "Couldn’t restore the guest. Try again.",
    "الضيوف المؤرشفون لا يظهرون في القائمة أو البحث أو عند اختيار ضيف لحجز جديد. تحذير «لا تؤجّر» يبقى يعمل.",
    "`أُرشف ${n}. تجده في «المؤرشفون».`",
    "تم التراجع. عاد الضيف إلى القائمة.",
  ])
    assert.ok(i18n.includes(s), s);
  assert.doesNotMatch(i18n, /deleteData:|delTitle:|delBlockedBody:/);
});

// ---------------------------------------------------------------------------
// Lead archive

const lead = (o) => ({ status: "new", at: "2026-12-26T10:00:00Z", archivedAt: null, ...o });
const NOW = new Date("2026-12-27T12:00:00Z");

test("leads: archived leads show only under Archived, never in a status tab or All", () => {
  assert.deepEqual(TABS, ["new", "contacted", "converted", "lost", "all", "archived"]);
  const a = lead({ archivedAt: "2026-12-27T09:00:00Z" });
  for (const tab of ["new", "contacted", "converted", "lost", "all"]) assert.equal(inTab(tab, a), false, tab);
  assert.equal(inTab("archived", a), true);
  assert.equal(inTab("all", lead()), true);
  assert.equal(inTab("new", lead()), true);
  assert.equal(inTab("archived", lead()), false);
});

test("leads: archived leads leave the late-leads banner and the counters", () => {
  const late = lead({ at: "2026-12-25T08:00:00Z" });
  assert.equal(isStale(late, NOW), true);
  assert.equal(isStale({ ...late, archivedAt: "2026-12-27T09:00:00Z" }, NOW), false);
  const c = counts([late, { ...late, archivedAt: "2026-12-27T09:00:00Z" }, lead({ status: "converted", archivedAt: "2026-12-27T09:00:00Z" })], NOW);
  assert.deepEqual(c, { fresh: 1, stale: 1, week: 1, converted: 0 });
  // The Ops menu badge counts only new leads that aren't archived.
  assert.match(src("lib/leads-data.ts"), /prisma\.lead\.count\(\{ where: \{ status: "new", archivedAt: null \} \}\)/);
});

test("leads: the 12-month removal still applies to archived leads and is what the page shows", () => {
  assert.equal(removedOn("2026-12-26T10:00:00Z").toISOString(), "2027-12-26T10:00:00.000Z");
  const data = src("lib/leads-data.ts");
  // The clean-up deletes by age only, archived or not.
  assert.match(data, /await prisma\.lead\.deleteMany\(\{ where: \{ createdAt: \{ lt: keepAfter\(now\) \} \} \}\);/);
  const archive = fnBody(data, "archiveLead");
  assert.match(archive, /data: \{ archivedAt: new Date\(\), archivedByName: me\.name\.slice\(0, 120\) \}/);
  assert.doesNotMatch(data, /export async function deleteLead/);
});

test("leads: the view has Archive / Restore and Undo, and no delete-for-good button", () => {
  const view = src("app/leads/LeadsView.tsx");
  assert.doesNotMatch(view, /removeLead|deleteLead|deleteGo|TrashIcon/);
  assert.match(view, /archiveLeadAction\(\{ id \}\), t\.archived, t\.archFail/);
  assert.match(view, /restoreLeadAction\(\{ id \}\), t\.undone, t\.restoreFail/);
  assert.match(view, /fill\(t\.restored, \{ s: statusLabel\(openOne\.status, t\) \}\)/);
  // Archived leads can't be edited until restored.
  assert.match(view, /\{canAct && !archived && l\.status !== "converted" \? \(/);
});

test("leads: Arabic and English have the same words, and the design's texts", () => {
  assert.deepEqual(keys(LEADS_DICTS.ar), keys(LEADS_DICTS.en));
  const en = LEADS_DICTS.en;
  assert.equal(en.archNote, "Archived leads don’t count in All or in the late-leads banner, and are removed automatically 12 months after they came in, as our Privacy policy says.");
  assert.equal(en.archBody, "It leaves your lists and the late-leads banner. Notes and history are kept. It’s still removed automatically on {x}, 12 months after it came in. You can restore it from Archived.");
  assert.equal(en.archTxt, "Archived on {d} by {b}. Removed automatically on {x}, 12 months after it came in, as our Privacy policy says.");
  assert.equal(en.archived, "Lead archived. Find it under Archived.");
  assert.equal(LEADS_DICTS.ar.archived, "أُرشف العميل. تجده في «المؤرشفون».");
  assert.equal(LEADS_DICTS.ar.restored, "عاد العميل إلى «{s}».");
});

// ---------------------------------------------------------------------------
// Change sign-in email: rules

const tEn = EMAIL_CHANGE_DICTS.en;

test("email change: the form's checks, in the design's order and words", () => {
  const cur = "karim@nilestays.com";
  assert.deepEqual(checkForm({ password: "", email: "" }, cur, "en"), { pw: tEn.errPw, em: tEn.errEm });
  assert.deepEqual(checkForm({ password: "x", email: "not-an-email" }, cur, "en"), { em: tEn.errEmBad });
  assert.deepEqual(checkForm({ password: "x", email: "  KARIM@nilestays.com " }, cur, "en"), { em: tEn.errEmSame });
  assert.deepEqual(checkForm({ password: "x", email: "karim.fawzy@gmail.com" }, cur, "en"), {});
  assert.equal(tEn.errEmBad, "Enter a valid email, like name@example.com.");
  assert.equal(tEn.errEmTaken, "This email is used by another Omnirent account.");
});

test("email change: 3 wrong passwords lock the form for 15 minutes", () => {
  assert.equal(EMAIL_CHANGE_TRIES, 3);
  assert.equal(EMAIL_CHANGE_LOCK_MS, 15 * 60 * 1000);
  assert.deepEqual(afterWrongPassword(0), { fails: 1, lock: false, left: 2 });
  assert.deepEqual(afterWrongPassword(1), { fails: 2, lock: false, left: 1 });
  assert.deepEqual(afterWrongPassword(2), { fails: 0, lock: true, left: 0 });
  assert.equal(isLocked(new Date(NOW.getTime() + 1000), NOW), true);
  assert.equal(isLocked(new Date(NOW.getTime() - 1000), NOW), false);
  assert.equal(isLocked(null, NOW), false);
  assert.equal(tEn.errWrong, "That password isn’t right. {n} tries left.");
  assert.equal(tEn.errLock, "Too many wrong tries. Try again in 15 minutes, or use Forgot password.");
});

test("email change: the link works 24 hours and once; a replaced, cancelled or stopped link no longer works", () => {
  assert.equal(EMAIL_CHANGE_TTL_MS, 24 * 60 * 60 * 1000);
  assert.equal(EMAIL_CHANGE_LINKS_PER_HOUR, 3);
  const later = new Date(NOW.getTime() + 60_000);
  assert.equal(confirmState({ found: true, confirmedAt: null, endedAt: null, expiresAt: later }, NOW), "ok");
  assert.equal(confirmState({ found: true, confirmedAt: null, endedAt: null, expiresAt: NOW }, NOW), "expired");
  assert.equal(confirmState({ found: true, confirmedAt: NOW, endedAt: null, expiresAt: later }, NOW), "used");
  assert.equal(confirmState({ found: true, confirmedAt: null, endedAt: NOW, expiresAt: later }, NOW), "old");
  assert.equal(confirmState({ found: false, confirmedAt: null, endedAt: null, expiresAt: null }, NOW), "old");
});

test("email change: the server does the checks in a safe order and keeps the old email until the link is opened", () => {
  const data = src("lib/email-change.ts");
  const ask = fnBody(data, "requestEmailChange");
  const at = (s) => {
    const i = ask.indexOf(s);
    assert.ok(i >= 0, s);
    return i;
  };
  // Lock, then the form, then the password, then "already used", then the hourly limit.
  assert.ok(at("isLocked(user.emailChangeLockedUntil, now)") < at("checkForm(input, user.email, lang)"));
  assert.ok(at("checkForm(input, user.email, lang)") < at("verifyPassword(input.password, user.passwordHash)"));
  assert.ok(at("verifyPassword(input.password, user.passwordHash)") < at("prisma.brokerUser.findUnique({ where: { email }"));
  assert.ok(at("prisma.brokerUser.findUnique({ where: { email }") < at("linksLastHour(user.id, now)) >= EMAIL_CHANGE_LINKS_PER_HOUR"));
  // Asking never changes BrokerUser.email; only opening the link does.
  assert.doesNotMatch(ask, /data: \{[^}]*\bemail:/);
  // Older links stop when a new one is made.
  assert.match(ask, /data: \{ endedAt: now, endedHow: "replaced" \}/);
  const confirm = fnBody(data, "confirmEmailChange");
  assert.match(confirm, /await tx\.brokerUser\.update\(\{ where: \{ id: c\.brokerUserId \}, data: \{ email: c\.newEmail \} \}\);/);
  assert.match(confirm, /await tx\.brokerSession\.deleteMany\(\{ where: \{ brokerUserId: c\.brokerUserId, tokenHash: \{ not: keepSessionHash \} \} \}\);/);
  // Used once: the update only wins if the link is still open.
  assert.match(confirm, /updateMany\(\{ where: \{ id: c\.id, confirmedAt: null, endedAt: null \}, data: \{ confirmedAt: now \} \}\)/);
  const stop = fnBody(data, "stopEmailChange");
  assert.match(stop, /data: \{ endedAt: now, endedHow: "stopped" \}/);
});

test("email change: the My profile actions need a signed-in owner app user and act only on that person", () => {
  const a = src("app/actions/email-change.ts");
  assert.match(a, /^"use server";/);
  for (const name of ["askEmailChange", "resendEmailChangeLink", "cancelMyEmailChange"]) {
    const b = fnBody(a, name);
    assert.match(b, /const current = await getCurrentBroker\(\);\n\s*if \(!current\) return signedOut;/, name);
    assert.match(b, /\{ user: current\.user, companyName: current\.broker\.companyName \}/, name);
  }
  // The link page uses the link only after it has loaded in a browser.
  assert.match(src("components/broker/EmailConfirmState.tsx"), /useEffect\(\(\) => \{\n\s*if \(initial !== "run" \|\| ran\.current\) return;/);
  assert.match(src("app/broker/confirm-email/page.tsx"), /initial=\{state === "ok" \? "run" : state\}/);
});

// ---------------------------------------------------------------------------
// Change sign-in email: the three messages

const base = { firstName: "Karim", company: "Nile Stays", whatsapp: "+20 102 195 1559" };
const at = new Date("2026-12-27T12:05:00Z"); // 14:05 in Cairo

test("message 1 goes to the new email with the confirmation link", () => {
  const m = confirmNewEmail({ ...base, lang: "en", to: "karim.fawzy@gmail.com", link: "https://app.getomnirent.com/confirm-email?token=abc" });
  assert.equal(m.to, "karim.fawzy@gmail.com");
  assert.equal(m.from, "Omnirent <no-reply@getomnirent.com>");
  assert.equal(m.subject, "Confirm your new Omnirent email");
  assert.match(m.html, /href="https:\/\/app\.getomnirent\.com\/confirm-email\?token=abc"/);
  assert.match(m.html, /Confirm my new email/);
  assert.match(m.text, /You asked to use this email to sign in to Omnirent \(Nile Stays\)\. Confirm it within 24 hours\./);
  assert.match(m.text, /Need help\? Message us on WhatsApp \+20 102 195 1559\./);
});

test("message 2 goes to the old email, masks the new one and carries the stop link", () => {
  const m = changeRequested({ ...base, lang: "en", to: "karim@nilestays.com", newEmail: "karim.fawzy@gmail.com", at, stopLink: "https://app.getomnirent.com/confirm-email?stop=xyz" });
  assert.equal(m.to, "karim@nilestays.com");
  assert.equal(m.subject, "Your Omnirent sign-in email is being changed");
  assert.equal(maskEmail("karim.fawzy@gmail.com"), "k•••@gmail.com");
  assert.ok(!m.html.includes("karim.fawzy@gmail.com") && !m.text.includes("karim.fawzy@gmail.com"), "the new address is masked");
  assert.match(m.text, /to k•••@gmail\.com on Dec 27, 2026 at 14:05\./);
  assert.match(m.html, /href="https:\/\/app\.getomnirent\.com\/confirm-email\?stop=xyz"/);
  assert.match(m.html, /This wasn’t me, cancel it/);
});

test("message 3 tells the old email the change is done, in the person's language", () => {
  const m = changeDone({ ...base, lang: "ar", company: "إقامات النيل", to: "karim@nilestays.com", newEmail: "karim.fawzy@gmail.com", at });
  assert.equal(m.subject, "تغيّر بريد الدخول لحسابك في Omnirent");
  assert.match(m.html, /dir="rtl"/);
  assert.match(m.text, /أصبح بريد الدخول لحسابك في Omnirent \(إقامات النيل\) k•••@gmail\.com منذ 27 ديسمبر 2026 الساعة 14:05/);
  assert.ok(!m.text.includes("karim.fawzy@gmail.com"));
  assert.deepEqual(messageDate(at, "en"), { date: "Dec 27, 2026", time: "14:05" });
});

test("messages escape what people typed", () => {
  const m = confirmNewEmail({ ...base, company: "<b>Evil</b>", firstName: "<i>", lang: "en", to: "a@b.co", link: "https://x/y" });
  assert.ok(!m.html.includes("<b>Evil</b>") && !m.html.includes("<i>"));
  assert.match(m.html, /&lt;b&gt;Evil&lt;\/b&gt;/);
});

test("email change texts exist in both languages with the design's words", () => {
  assert.deepEqual(keys(EMAIL_CHANGE_DICTS.ar), keys(EMAIL_CHANGE_DICTS.en));
  assert.equal(tEn.dlgBody, "For your security, enter your current password. We send a confirmation link to the new email, and your current email keeps working until you confirm it.");
  assert.equal(tEn.errLimit, "We sent 3 links in the last hour. Use the newest one, or wait an hour and try again.");
  assert.equal(tEn.okTitle, "Your email is changed");
  assert.equal(tEn.stopTitle, "We stopped the email change");
  assert.equal(EMAIL_CHANGE_DICTS.ar.okTitle, "تغيّر بريدك");
  assert.equal(EMAIL_CHANGE_DICTS.ar.errWrong, "كلمة المرور غير صحيحة. باقٍ {n} محاولة.");
});
