// The rules behind Alerts (Claude Design App_Alerts, Ops_Alerts and
// AlertMessages, v104): which partner event makes which alert and how
// urgent it is, who on the team gets it and how (WhatsApp, email), the
// 30-minute reminder, the texts each alert shows, and the Ops filters.
// Pure functions only, so the tests can run them without a database.

import { ALERT_DICTS, type AlertDict, type AlertLang } from "./alert-i18n.ts";

export function fill(s: string, o: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (o[k] != null ? String(o[k]) : m));
}

// Western digits in both languages, as on the design.
export function num(n: number): string {
  return new Intl.NumberFormat("en-US").format(n);
}

export const LEVELS = ["urgent", "important", "info", "ops"] as const;
export type Level = (typeof LEVELS)[number];
export const OWNER_LEVELS: Level[] = ["urgent", "important", "info"];

export const KINDS = ["reconnect", "listing", "request", "link", "retry", "warning", "price", "inquiry", "booking", "cancel", "missed", "review", "guestrev"] as const;
export type Kind = (typeof KINDS)[number];

// ---------------------------------------------------------------------------
// Where alerts come from: the partner's webhook events (handoff table).
// "booking" is split by the booking's status: new, modified or cancelled.

export const EVENT_RULES: Record<string, { level: Level; kind: Kind }> = {
  sync_error: { level: "urgent", kind: "retry" },
  disconnect_channel: { level: "urgent", kind: "reconnect" },
  deactivate_channel: { level: "urgent", kind: "reconnect" },
  channel_removal_warning: { level: "urgent", kind: "reconnect" },
  disconnect_listing: { level: "urgent", kind: "listing" },
  booking_unmapped_room: { level: "urgent", kind: "link" },
  booking_unmapped_rate: { level: "urgent", kind: "link" },
  reservation_request: { level: "urgent", kind: "request" },
  alteration_request: { level: "urgent", kind: "request" },
  rate_error: { level: "important", kind: "price" },
  sync_warning: { level: "important", kind: "warning" },
  inquiry: { level: "important", kind: "inquiry" },
  booking_new: { level: "info", kind: "booking" },
  booking_modification: { level: "info", kind: "booking" },
  booking_cancellation: { level: "info", kind: "cancel" },
  non_acked_booking: { level: "ops", kind: "missed" },
  // Reviews (design v105). Raised by lib/review-data.ts, not straight from
  // the partner's event, because the level depends on the score.
  review_new: { level: "info", kind: "review" },
  review_low: { level: "important", kind: "review" },
  guest_review_due: { level: "important", kind: "guestrev" },
};

// Guest messages are left out on purpose: Airbnb and Booking.com already
// notify owners about those. Reviews come through lib/review-data.ts.
export const IGNORED_EVENTS = ["message", "review", "updated_review"];

export function ruleFor(event: string): { level: Level; kind: Kind } | null {
  return EVENT_RULES[event] ?? null;
}

// The booking event carries the booking's status.
export function bookingEvent(status: string): "booking_new" | "booking_modification" | "booking_cancellation" {
  if (status === "cancelled") return "booking_cancellation";
  if (status === "modified") return "booking_modification";
  return "booking_new";
}

// Which part of the broker app an alert belongs to, so only people whose
// role opens that area see it and get it (v102 roles).
export type AlertArea = "chan" | "book" | "cal" | "guests";
export function areaOf(kind: string): AlertArea {
  // Reviews sit with Guests in the team roles.
  if (kind === "review" || kind === "guestrev") return "guests";
  if (kind === "price") return "cal";
  if (kind === "reconnect" || kind === "listing" || kind === "retry" || kind === "warning") return "chan";
  return "book";
}

// "Mark as fixed" only on price and question alerts (and the warning, which
// has nothing to retry); "Got it" on info alerts. The rest close on their
// own once the partner reports the problem gone, or through their fix.
export function canMarkDone(level: string, kind: string): boolean {
  if (level === "info") return true;
  return kind === "price" || kind === "inquiry" || kind === "warning" || kind === "review";
}

// ---------------------------------------------------------------------------
// Who gets what (My profile › Alerts)

// Ossama's rule (2026-12-27): email always goes for every alert; WhatsApp is
// the owner's own switch per category (urgent, important, info, payment
// receipts), off until they turn it on, and only on plans with WhatsApp.
// impEmail/infEmail are kept for old saved settings but no longer used.
export type AlertPrefs = { urgWa: boolean; impWa: boolean; impEmail: boolean; infWa: boolean; infEmail: boolean; rcptWa: boolean };
export const DEFAULT_PREFS: AlertPrefs = { urgWa: false, impWa: false, impEmail: true, infWa: false, infEmail: true, rcptWa: false };
export const PREF_KEYS = ["urgWa", "impWa", "impEmail", "infWa", "infEmail", "rcptWa"] as const;
// The switches a person can change (email is mandatory).
export const SWITCHABLE_KEYS = ["urgWa", "impWa", "infWa", "rcptWa"] as const;
export type PrefKey = (typeof PREF_KEYS)[number];

export function readPrefs(raw: unknown): AlertPrefs {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out = { ...DEFAULT_PREFS };
  for (const k of PREF_KEYS) if (typeof r[k] === "boolean") out[k] = r[k] as boolean;
  return out;
}

// Payment receipt on WhatsApp (v109): only when Ops asked for it, the plan
// includes WhatsApp and the owner switched receipts on. Email always goes.
// Downgrade rule (v109, design version 1798382619-10b9): when an account
// loses WhatsApp, every WhatsApp switch goes back to off. Returns null when
// nothing needs changing.
export function withWhatsAppOff(raw: unknown): AlertPrefs | null {
  const prefs = readPrefs(raw);
  if (!SWITCHABLE_KEYS.some((k) => prefs[k])) return null;
  const out = { ...prefs };
  for (const k of SWITCHABLE_KEYS) out[k] = false;
  return out;
}

export function receiptOnWhatsApp(o: { asked: boolean; waPlan: boolean; rcptWa: boolean }): boolean {
  return o.asked && o.waPlan && o.rcptWa;
}

// Email always; WhatsApp only when the person switched it on for that level.
// Ops-only alerts never go to the owner. (The plan check is in delivery.)
export function channelsFor(level: string, prefs: AlertPrefs): { wa: boolean; email: boolean } {
  if (level === "urgent") return { wa: prefs.urgWa, email: true };
  if (level === "important") return { wa: prefs.impWa, email: true };
  if (level === "info") return { wa: prefs.infWa, email: true };
  return { wa: false, email: false };
}

export type Member = {
  id: string;
  name: string;
  email: string;
  mobile: string;
  kind: string; // role kind: owner, admin, manager, front, custom
  areas: Record<string, string>;
  propertyIds: string[] | null; // null = every property
  seesMoney: boolean;
  prefs: AlertPrefs;
};

// Everyone on the team with access to that property and area gets it.
export function canSee(m: Pick<Member, "areas" | "propertyIds">, kind: string, propertyId: string | null): boolean {
  const area = areaOf(kind);
  if (!m.areas[area] || m.areas[area] === "none") return false;
  if (m.propertyIds === null) return true;
  return Boolean(propertyId) && m.propertyIds.includes(propertyId!);
}

export function canFix(m: Pick<Member, "areas" | "propertyIds">, kind: string, propertyId: string | null): boolean {
  return canSee(m, kind, propertyId) && m.areas[areaOf(kind)] === "edit";
}

export type Delivery = { member: Member; wa: boolean; email: boolean };

export function recipients(members: Member[], level: string, kind: string, propertyId: string | null): Delivery[] {
  if (level === "ops") return [];
  return members
    .filter((m) => canSee(m, kind, propertyId))
    .map((m) => ({ member: m, ...channelsFor(level, m.prefs) }))
    .filter((d) => d.wa || d.email)
    // The owner first: the Ops card shows their WhatsApp status.
    .sort((a, b) => (a.member.kind === "owner" ? -1 : 0) - (b.member.kind === "owner" ? -1 : 0));
}

// ---------------------------------------------------------------------------
// Timing

export const REMINDER_AFTER_MS = 30 * 60_000;
export const OPS_LATE_AFTER_MS = 2 * 3600_000;
export const KEEP_FIXED_DAYS = 90;
// Same problem on several properties within this window = one message.
export const GROUP_WINDOW_MS = 10 * 60_000;

export function reminderDue(a: { level: string; status: string; createdAt: Date; reminderAt: Date | null }, now: Date): boolean {
  return a.level === "urgent" && a.status === "open" && !a.reminderAt && now.getTime() - a.createdAt.getTime() >= REMINDER_AFTER_MS;
}

// Ops: an urgent alert open over 2 hours with nobody on it.
export function opsLate(a: { level: string; createdAt: Date; opsOwnerId: string | null }, now: Date): boolean {
  return a.level === "urgent" && !a.opsOwnerId && now.getTime() - a.createdAt.getTime() >= OPS_LATE_AFTER_MS;
}

export function overThirty(a: { level: string; createdAt: Date }, now: Date): boolean {
  return a.level === "urgent" && now.getTime() - a.createdAt.getTime() >= REMINDER_AFTER_MS;
}

export function keepUntil(fixedAt: Date): Date {
  return new Date(fixedAt.getTime() + KEEP_FIXED_DAYS * 86_400_000);
}

// The same problem stays one alert while it is open.
export function alertKey(o: { event: string; platform: string; propertyId?: string | null; ref?: string | null; brokerId: string }): string {
  const kind = ruleFor(o.event)?.kind ?? o.event;
  return [o.brokerId, kind, o.platform || "-", o.propertyId || "-", o.ref || "-"].join(":");
}

// Order on the owner's page: Urgent, then Important, then Info; newest first
// within a level.
export function ownerOrder<T extends { level: string; createdAt: Date }>(list: T[]): T[] {
  const rank = (l: string) => OWNER_LEVELS.indexOf(l as Level);
  return list.slice().sort((a, b) => rank(a.level) - rank(b.level) || b.createdAt.getTime() - a.createdAt.getTime());
}

// Ops: oldest first.
export function opsOrder<T extends { createdAt: Date }>(list: T[]): T[] {
  return list.slice().sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

// The red count next to Alerts in the owner menu: open Urgent and Important.
export function ownerBadge(list: { level: string }[]): number {
  return list.filter((a) => a.level === "urgent" || a.level === "important").length;
}

// The red count next to Alerts in the Ops menu: open Urgent and Ops-only.
export function opsBadge(list: { level: string }[]): number {
  return list.filter((a) => a.level === "urgent" || a.level === "ops").length;
}

export const OPS_FILTERS = ["all", "urgent", "late", "failed", "ops", "fixed"] as const;
export type OpsFilter = (typeof OPS_FILTERS)[number];

export function opsMatch(f: OpsFilter, a: { level: string; createdAt: Date; waStatus: string }, now: Date): boolean {
  if (f === "urgent") return a.level === "urgent";
  if (f === "late") return overThirty(a, now);
  if (f === "failed") return a.waStatus === "failed";
  if (f === "ops") return a.level === "ops";
  return true;
}

export function opsSearch(q: string, a: { account: string; owner: string; property: string }): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  return `${a.account} ${a.owner} ${a.property}`.toLowerCase().includes(s);
}

// WhatsApp status only moves forward: sent, then delivered, then read.
const WA_RANK: Record<string, number> = { none: 0, notSetUp: 0, sent: 1, delivered: 2, read: 3, failed: 4 };
export function nextWaStatus(current: string, incoming: string): string {
  if (!(incoming in WA_RANK)) return current;
  if (incoming === "failed") return current === "read" || current === "delivered" ? current : "failed";
  return (WA_RANK[incoming] ?? 0) > (WA_RANK[current] ?? 0) || current === "failed" ? incoming : current;
}

// ---------------------------------------------------------------------------
// Texts

const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

function ymd(s: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? [Number(m[1]), Number(m[2]) - 1, Number(m[3])] : null;
}

// "Dec 31" / "31 ديسمبر".
export function dayText(lang: AlertLang, d: string): string {
  const a = ymd(d);
  if (!a) return d;
  return lang === "ar" ? `${a[2]} ${MONTHS_AR[a[1]]}` : `${MONTHS_EN[a[1]]} ${a[2]}`;
}

// "Dec 20 to 23", "Dec 30 to Jan 2" / "20 إلى 23 ديسمبر".
export function rangeText(lang: AlertLang, from: string, to: string): string {
  const a = ymd(from);
  const b = ymd(to);
  if (!a || !b) return [from, to].filter(Boolean).join(" - ");
  const same = a[1] === b[1] && a[0] === b[0];
  if (lang === "ar") return same ? `${a[2]} إلى ${b[2]} ${MONTHS_AR[b[1]]}` : `${a[2]} ${MONTHS_AR[a[1]]} إلى ${b[2]} ${MONTHS_AR[b[1]]}`;
  return same ? `${MONTHS_EN[a[1]]} ${a[2]} to ${b[2]}` : `${MONTHS_EN[a[1]]} ${a[2]} to ${MONTHS_EN[b[1]]} ${b[2]}`;
}

export function nightsBetween(from: string, to: string): number {
  const a = ymd(from);
  const b = ymd(to);
  if (!a || !b) return 0;
  return Math.max(0, Math.round((Date.UTC(b[0], b[1], b[2]) - Date.UTC(a[0], a[1], a[2])) / 86_400_000));
}

export function moneyText(lang: AlertLang, amount: number, currency = "EGP"): string {
  const v = num(Math.round(amount));
  if (currency === "EGP") return lang === "ar" ? `${v} ج.م` : `EGP ${v}`;
  return lang === "ar" ? `${v} ${currency}` : `${currency} ${v}`;
}

export function agoText(t: AlertDict, at: Date, now: Date): string {
  const m = Math.floor((now.getTime() - at.getTime()) / 60_000);
  if (m < 1) return t.justNow;
  if (m < 60) return m === 1 ? t.minAgo1 : fill(t.minAgo, { n: num(m) });
  const h = Math.floor(m / 60);
  if (h < 24) return h === 1 ? t.hourAgo1 : fill(t.hoursAgo, { n: num(h) });
  const d = Math.floor(h / 24);
  return d === 1 ? t.dayAgo1 : fill(t.daysAgo, { n: num(d) });
}

export function durText(t: AlertDict, ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60_000));
  if (m < 60) return fill(t.durMin, { n: num(m) });
  const h = Math.floor(m / 60);
  if (h >= 48) return fill(t.durD, { n: num(Math.floor(h / 24)) });
  const r = m % 60;
  return r ? fill(t.durHM, { h: num(h), m: num(r) }) : fill(t.durH, { h: num(h) });
}

// "Karim", "Karim and Hoda", "Karim, Hoda and Ali".
export function namesText(t: AlertDict, names: string[]): string {
  const first = names.map((n) => n.trim().split(/\s+/)[0]).filter(Boolean);
  if (first.length <= 1) return first[0] ?? "";
  const sep = t === ALERT_DICTS.ar ? "، " : ", ";
  return `${first.slice(0, -1).join(sep)}${t.and}${first[first.length - 1]}`;
}

export type AlertParams = {
  guest?: string;
  room?: string;
  from?: string;
  to?: string;
  adults?: number;
  children?: number;
  amount?: number;
  currency?: string;
  msg?: string;
  date?: string;
  code?: string;
  alt?: boolean;
  status?: string;
  expiresAt?: string;
  n?: number;
  // Reviews: the score as shown ("3 / 5").
  score?: string;
};

export function readParams(raw: unknown): AlertParams {
  return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as AlertParams) : {};
}

export type AlertText = { t: string; d: string; risk: string; fix: string };

// What an alert says, in the reader's language. Prices are left out for
// people whose role hides money.
export function alertText(
  lang: AlertLang,
  a: { kind: string; event: string; platform: string; params: AlertParams; expiresAt?: Date | null },
  o: { platformName: string; seesMoney: boolean; now: Date },
): AlertText {
  const t = ALERT_DICTS[lang];
  const k = (t.kinds as Record<string, Record<string, string>>)[a.kind] ?? t.kinds.retry;
  const p = a.params;
  const dates = p.from && p.to ? rangeText(lang, p.from, p.to) : "";
  const nights = p.from && p.to ? nightsBetween(p.from, p.to) : 0;
  const guests = (p.adults ?? 0) + (p.children ?? 0);
  const v = {
    p: o.platformName,
    room: p.room || t.aListing,
    guest: p.guest || t.aGuest,
    dates,
    nights: nights === 1 ? t.nights1 : fill(t.nights, { n: num(nights) }),
    guests: guests === 1 ? t.guests1 : fill(t.guests, { n: num(guests) }),
    amount: p.amount != null && o.seesMoney ? moneyText(lang, p.amount, p.currency) : "",
    msg: p.msg ?? "",
    date: p.date ? dayText(lang, p.date) : "",
    code: p.code ?? "",
    score: p.score ?? "",
    n: p.n != null ? num(p.n) : "",
  };
  let title = k.t;
  let d = k.d;
  let risk = k.risk;
  switch (a.kind) {
    case "reconnect":
      if (a.event === "channel_removal_warning") d = k.dWarn;
      else if (a.platform === "abb") d = k.dAbb;
      break;
    case "request": {
      if (p.alt) title = k.tAlt;
      const parts = [dates, nights ? v.nights : "", guests ? v.guests : "", v.amount].filter(Boolean);
      d = parts.join(" · ");
      const left = a.expiresAt ? Math.max(0, Math.floor((a.expiresAt.getTime() - o.now.getTime()) / 60_000)) : null;
      risk = left !== null ? `${k.risk} ${fill(t.timeLeft, { h: num(Math.floor(left / 60)), m: num(left % 60) })}` : k.risk;
      break;
    }
    case "link":
      if (!p.room) d = k.dNoRoom;
      break;
    case "retry":
    case "warning":
      if (!p.msg) d = k.dNoMsg;
      break;
    case "price":
      if (!p.date) title = k.tNoDate;
      if (!p.msg) d = k.dNoMsg;
      break;
    case "review":
      if (a.event === "review_low") title = k.tLow;
      if (!p.msg) d = k.dNoText;
      break;
    case "guestrev":
      if (p.n === 1) title = k.tOne;
      break;
    case "booking":
      if (a.event === "booking_modification") {
        title = k.tMod;
        d = k.dMod;
      } else if (!v.amount) d = k.dNoMoney;
      break;
  }
  return { t: fill(title, v), d: fill(d, v), risk: risk ? fill(risk, v) : "", fix: fill(k.fix, v) };
}

// Who was told, under each card.
export function sentText(t: AlertDict, a: { level: string; sentTo: string[]; emailSent: boolean; waStatus: string }): string {
  const names = namesText(t, a.sentTo);
  if (!names) return t.sentNone;
  const wa = a.waStatus !== "none" && a.waStatus !== "off";
  if (a.level === "urgent") return fill(t.sentUrgent, { names });
  if (wa && a.emailSent) return fill(t.sentWaEmail, { names });
  if (wa) return fill(t.sentWa, { names });
  return fill(t.sentEmail, { names });
}

export function waText(t: AlertDict, status: string): string {
  switch (status) {
    case "read":
      return t.waRead;
    case "delivered":
      return t.waDelivered;
    case "sent":
      return t.waSent;
    case "failed":
      return t.waFailed;
    case "notSetUp":
      return t.waNotSetUp;
    default:
      return t.waNone;
  }
}

// How a fixed alert closed, on the Fixed tab.
export function fixedText(t: AlertDict, how: string, by: string, when: string): string {
  const o = { n: by, t: when };
  if (!by || how === "auto") return fill(t.fixedAuto, { t: when });
  if (how === "seen") return fill(t.seenBy, o);
  if (how === "accepted") return fill(t.acceptedBy, o);
  if (how === "declined") return fill(t.declinedBy, o);
  if (how === "linked") return fill(t.linkedBy, o);
  return fill(t.fixedBy, o);
}

// Home: "Connection off on 1 property", "1 listing isn't accepting updates".
export function syncProblemText(t: AlertDict, kind: "conn" | "listing", n: number): string {
  if (kind === "conn") return fill(t.syncConnOff, { n: n === 1 ? t.oneProperty : fill(t.properties, { n: num(n) }) });
  return fill(t.syncNotAccepting, { n: n === 1 ? t.oneListing : fill(t.listings, { n: num(n) }) });
}

// A short line for Home and messages: property · what's at stake.
export function homeTitle(t: AlertDict, n: number): string {
  return n === 1 ? t.homeAttTitle1 : fill(t.homeAttTitle, { n: num(n) });
}

// ---------------------------------------------------------------------------
// Ops checks

export function noteOk(s: unknown): string | null {
  if (typeof s !== "string") return null;
  const v = s.trim();
  return v && v.length <= 1000 ? v : null;
}

// WhatsApp click-to-chat and phone links from a stored E.164 number.
export function waLink(mobile: string): string {
  return `https://wa.me/${mobile.replace(/\D/g, "")}`;
}

export function telLink(mobile: string): string {
  const d = mobile.replace(/\D/g, "");
  return d ? `tel:+${d}` : "";
}
