// The rules behind Ops › Onboarding (Claude Design Ops_Onboarding, v96):
// who shows on the page, what each account needs today, the day 2 and day 9
// check-ins, the trial and paid periods, and the checks on the check-in,
// payment and trial forms. Pure functions only, so they can be tested
// without a database. Dates are calendar days in Cairo, as "YYYY-MM-DD".

import { ONBOARDING_DICTS, type OnboardingDict, type OnboardingLang } from "./onboarding-i18n.ts";

export function fill(s: string, o: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (o[k] != null ? String(o[k]) : m));
}

export function num(n: number): string {
  return new Intl.NumberFormat("en-US").format(n);
}

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// a to b, in days (b later = positive).
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

// Same day n months later; the 31st becomes the last day of a shorter month.
export function addMonths(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, last));
  return first.toISOString().slice(0, 10);
}

export function isIsoDate(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

const MON_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MON_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

// "Dec 9, 2026" / "9 ديسمبر 2026"
export function dateText(iso: string, lang: OnboardingLang): string {
  const [y, m, d] = iso.split("-").map(Number);
  return lang === "ar" ? `${d} ${MON_AR[m - 1]} ${y}` : `${MON_EN[m - 1]} ${d}, ${y}`;
}

// "EGP 3,000" / "3,000 ج.م"
export function egp(amount: number, lang: OnboardingLang): string {
  const v = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(amount);
  return lang === "ar" ? `${v} ج.م` : `EGP ${v}`;
}

// ---------------------------------------------------------------------------
// One account, as the page sees it

export type Checkin = "done" | "missed";

export type Account = {
  id: string;
  name: string;
  owner: string; // the owner's name
  mobile: string; // as shown, e.g. "0100 123 4567"
  hostel: boolean;
  city: string;
  units: number;
  signed: string; // sign-up date
  step: number; // 0 to 4 while setting up (the six Home steps)
  stepSince: string;
  waiting: string | null; // platform name while waiting for it, e.g. "Booking.com"
  trialEnd: string | null;
  live: string | null; // the day they went live (day 1)
  paidUntil: string | null;
  c2: Checkin | null;
  c9: Checkin | null;
  ownerId: string | null;
  // The owner's latest set-up call (Claude Design OpsOnbCalls), if any.
  call?: Call | null;
};

export type CallStatus = "booked" | "done" | "missed";
export type Call = {
  id: string;
  day: string; // the call's day
  time: string; // "14:00"
  lang: "ar" | "en";
  status: CallStatus;
  booked: string; // the day the owner booked it
  why?: string; // missed: "noans", "move" or "us"
};

export type CheckinState = Checkin | "today" | "overdue" | "later" | "na";
export type Tab = "action" | "calls" | "setup" | "first10" | "trial" | "all";
export const TABS: Tab[] = ["action", "calls", "setup", "first10", "trial", "all"];

export type Info = {
  trialLeft: number | null; // days until the trial's last day (negative once ended)
  paid: boolean;
  paused: boolean;
  trialEnding: boolean;
  liveDay: number | null;
  c2: CheckinState;
  c9: CheckinState;
  acts: string[];
  needs: boolean;
};

// The go-live day is day 1, so day 2 is the day after.
function checkinState(a: Account, saved: Checkin | null, day: number, today: string): CheckinState {
  if (saved) return saved;
  if (!a.live) return "na";
  const d = daysBetween(addDays(a.live, day - 1), today);
  return d < 0 ? "later" : d === 0 ? "today" : "overdue";
}

export function info(a: Account, today: string, t: OnboardingDict): Info {
  const trialLeft = a.trialEnd ? daysBetween(today, a.trialEnd) : null;
  const paid = !!a.paidUntil && a.paidUntil >= today;
  const paused = !paid && trialLeft !== null && trialLeft < 0;
  const trialEnding = !paid && trialLeft !== null && trialLeft <= 3;
  const liveDay = a.live ? daysBetween(a.live, today) + 1 : null;
  const c2 = checkinState(a, a.c2, 2, today);
  const c9 = checkinState(a, a.c9, 9, today);
  const acts: string[] = [];
  if (c2 === "today") acts.push(t.actD2Today);
  if (c2 === "overdue") acts.push(t.actD2Overdue);
  if (c9 === "today") acts.push(t.actD9Today);
  if (c9 === "overdue") acts.push(fill(t.actD9Overdue, { n: num(daysBetween(addDays(a.live!, 8), today)) }));
  if (paused) acts.push(t.actPaused);
  else if (trialEnding) acts.push(fill(t.actTrialEnds, { n: num(trialLeft!) }));
  const cs = a.call ? callState(a.call, today) : null;
  if (cs === "today") acts.push(fill(t.actCallToday, { t: a.call!.time }));
  if (cs === "missed") acts.push(t.actCallMissed);
  if (cs === "passed") acts.push(fill(t.actCallPassed, { d: shortDay(a.call!.day, ONBOARDING_LANG_OF(t)) }));
  const stepDays = daysBetween(a.stepSince, today);
  if (!a.live && a.waiting && stepDays >= 3) acts.push(fill(t.actWaiting, { p: a.waiting, n: num(stepDays) }));
  else if (!a.live && stepDays >= 3) acts.push(fill(t.actStuck, { s: t.steps[a.step], n: num(stepDays) }));
  return { trialLeft, paid, paused, trialEnding, liveDay, c2, c9, acts, needs: acts.length > 0 };
}

// Who is on the page: every account from sign-up until 10 days after going
// live, plus any whose trial ends in 3 days or less or has ended unpaid.
export function onPage(a: Account, i: Info): boolean {
  return !a.live || (i.liveDay ?? 0) <= 10 || i.trialEnding || i.paused || openCall(a);
}

export function inTab(tab: Tab, a: Account, i: Info): boolean {
  if (tab === "all") return true;
  if (tab === "action") return i.needs;
  if (tab === "calls") return openCall(a);
  if (tab === "setup") return !a.live;
  if (tab === "first10") return !!a.live && (i.liveDay ?? 99) <= 10;
  return i.trialEnding || i.paused;
}

// Account, owner or mobile; spaces in a number don't matter.
export function matches(a: Account, q: string): boolean {
  const needle = q.trim().toLowerCase().replace(/\s/g, "");
  if (!needle) return true;
  return `${a.name} ${a.owner} ${a.mobile}`.toLowerCase().replace(/\s/g, "").includes(needle);
}

export function counts(list: { a: Account; i: Info }[], today: string) {
  return {
    act: list.filter((x) => x.i.needs).length,
    fresh: list.filter((x) => daysBetween(x.a.signed, today) <= 7).length,
    live: list.filter((x) => x.a.live).length,
    paid: list.filter((x) => x.i.paid).length,
    tabs: Object.fromEntries(TABS.map((k) => [k, list.filter((x) => inTab(k, x.a, x.i)).length])) as Record<Tab, number>,
  };
}

// ---------------------------------------------------------------------------
// Texts for one account

export function trialText(a: Account, i: Info, lang: OnboardingLang): string {
  const t = ONBOARDING_DICTS[lang];
  if (i.paid) return fill(t.paidUntil, { d: dateText(a.paidUntil!, lang) });
  if (i.paused) return fill(t.trialEnded, { d: dateText(a.trialEnd!, lang) });
  return fill(t.trialLeft, { n: num(i.trialLeft ?? 0) });
}

export type Tone = "paid" | "paused" | "ending" | "plain";
export function trialTone(i: Info): Tone {
  return i.paid ? "paid" : i.paused ? "paused" : i.trialEnding ? "ending" : "plain";
}

export function stepText(a: Account, i: Info, lang: OnboardingLang): string {
  const t = ONBOARDING_DICTS[lang];
  if (a.live) return fill(t.liveDay, { n: num(i.liveDay ?? 1) });
  return fill(t.stepOf, { n: num(a.step + 1), s: a.waiting ? fill(t.stepWaiting, { p: a.waiting }) : t.steps[a.step] });
}

export function stepWidth(a: Account): number {
  return Math.round(((a.live ? 6 : a.step) / 6) * 100);
}

export function metaText(a: Account, lang: OnboardingLang): string {
  const t = ONBOARDING_DICTS[lang];
  const parts = [a.hostel ? t.metaHostel : t.metaApt, fill(a.hostel ? t.metaBeds : t.metaUnits, { n: num(a.units) })];
  if (a.city) parts.unshift(a.city);
  return parts.join(" · ");
}

export function checkinLabel(s: CheckinState, t: OnboardingDict): string {
  return { done: t.ciDone, missed: t.ciMissed, today: t.ciToday, overdue: t.ciOverdue, later: t.ciLater, na: t.ciNa }[s];
}

// The check-in the dialog starts on: whichever is due.
export function defaultKind(i: Info): "d2" | "d9" | "" {
  if (i.c2 === "today" || i.c2 === "overdue") return "d2";
  if (i.c9 === "today" || i.c9 === "overdue") return "d9";
  return "";
}

// ---------------------------------------------------------------------------
// The three forms

export const KINDS = ["d2", "d9", "other"] as const;
export const OUTCOMES = ["ok", "help", "noans"] as const;
export const PERIODS = [1, 3, 6, 12] as const;
export const METHODS = ["bank", "instapay", "vcash", "cash"] as const;
export const EXTENSIONS = [3, 7, 14] as const;

export type CheckinInput = { kind: string; out: string; note: string };
export type CheckinErrors = Partial<Record<"kind" | "out" | "note", string>>;

export function checkCheckin(f: CheckinInput, t: OnboardingDict): CheckinErrors {
  const e: CheckinErrors = {};
  if (!(KINDS as readonly string[]).includes(f.kind)) e.kind = t.errKind;
  if (!(OUTCOMES as readonly string[]).includes(f.out)) e.out = t.errOut;
  if (f.out === "help" && !f.note.trim()) e.note = t.errNote;
  return e;
}

export type PaymentInput = { plan: string; units: string; months: string; amount: string; paidOn: string; method: string; ref: string; why?: string };
export type PaymentErrors = Partial<Record<"plan" | "units" | "months" | "amount" | "paidOn" | "method" | "ref" | "why", string>>;

// Design v106 (OpsPaySafe): the expected amount is the plan price x units
// (apartments or beds) x months, less the annual discount for 12 months, in
// whole piastres. null when the plan has no price yet.
export type PlanPrice = { id: string; pricePerUnit: number | null };

export function expectedCents(pricePerUnit: number | null, units: number, months: number, annualDiscountPercent: number): number | null {
  if (pricePerUnit === null || !Number.isFinite(pricePerUnit) || units < 1 || months < 1) return null;
  const gross = Math.round(pricePerUnit * 100) * units * months;
  const pct = months === 12 ? Math.min(Math.max(annualDiscountPercent, 0), 100) : 0;
  return gross - Math.round((gross * pct) / 100);
}

export function expectedFor(f: Pick<PaymentInput, "plan" | "units" | "months">, plans: PlanPrice[], annualDiscountPercent: number): number | null {
  const plan = plans.find((p) => p.id === f.plan);
  const units = /^\d{1,6}$/.test(f.units.trim()) ? Number(f.units) : 0;
  const months = Number(f.months) || 0;
  return plan ? expectedCents(plan.pricePerUnit, units, months, annualDiscountPercent) : null;
}

export function checkPayment(f: PaymentInput, planIds: string[], today: string, t: OnboardingDict, expected: number | null = null): PaymentErrors {
  const e: PaymentErrors = {};
  if (!planIds.includes(f.plan)) e.plan = t.errPlan;
  if (!/^\d{1,6}$/.test(f.units.trim()) || Number(f.units) < 1) e.units = t.errUnits;
  if (!(PERIODS as readonly number[]).includes(Number(f.months)) || !/^\d+$/.test(f.months)) e.months = t.errMonths;
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(f.amount.trim()) || Number(f.amount) <= 0) e.amount = t.errAmount;
  if (!(METHODS as readonly string[]).includes(f.method)) e.method = t.errMethod;
  if (!f.paidOn) e.paidOn = t.errPaidOn;
  else if (!isIsoDate(f.paidOn)) e.paidOn = t.errPaidOn;
  else if (f.paidOn > today) e.paidOn = t.errFuture;
  // Design v106: a reference number for every payment, cash too.
  if (!f.ref.trim()) e.ref = t.errRef;
  // An amount different from the expected one needs a written reason.
  if (!e.amount && expected !== null && toCents(f.amount) !== expected && !(f.why ?? "").trim())
    e.why = fill(t.errWhy, { x: egp(expected / 100, ONBOARDING_LANG_OF(t)) });
  return e;
}

const ONBOARDING_LANG_OF = (t: OnboardingDict): OnboardingLang => (t === ONBOARDING_DICTS.ar ? "ar" : "en");

// Design v106: after a void, the payments still standing are laid end to
// end again from the trial's end, each starting where it would have started
// on the day it was recorded. Returns each payment's new period and the new
// paid-until date (null when none are left).
export function replayPayments(
  trialEnd: string | null,
  payments: { id: string; months: number; recordedOn: string }[],
): { periods: Record<string, { from: string; until: string }>; paidUntil: string | null } {
  let paidUntil: string | null = null;
  const periods: Record<string, { from: string; until: string }> = {};
  for (const p of payments) {
    const r = paidPeriod({ trialEnd, paidUntil }, p.months, p.recordedOn);
    periods[p.id] = r;
    paidUntil = r.until;
  }
  return { periods, paidUntil };
}

// The paid period starts the day after the current paid period or the
// trial ends, or today if both are over. It runs for whole months and ends
// the day before the same date (Dec 13 for 6 months = Dec 13 to Jun 12).
export function paidPeriod(a: Pick<Account, "trialEnd" | "paidUntil">, months: number, today: string): { from: string; until: string } {
  const from =
    a.paidUntil && a.paidUntil >= today ? addDays(a.paidUntil, 1) : a.trialEnd && a.trialEnd >= today ? addDays(a.trialEnd, 1) : today;
  return { from, until: addDays(addMonths(from, months), -1) };
}

// Extra trial days count from the trial's end, or from today once it ended.
export function extendedTrialEnd(trialEnd: string | null, days: number, today: string): string {
  return addDays(trialEnd && trialEnd >= today ? trialEnd : today, days);
}

// Amount typed by Ops, in whole piastres: "1500.5" -> 150050.
export function toCents(amount: string): number {
  const [whole, frac = ""] = amount.trim().split(".");
  return Number(whole) * 100 + Number((frac + "00").slice(0, 2));
}

// ---------------------------------------------------------------------------
// The timeline

export type NoteData =
  | { kind: "checkin"; check: string; out: string; note: string }
  | { kind: "payment"; amountCents: number; method: string; plan: string; months: number; until: string }
  | { kind: "trial"; until: string }
  | { kind: "callback" }
  | { kind: "call"; out: "booked" | "done" | "missed" | "moved"; day?: string; time?: string; note?: string; why?: string };

export function noteText(n: NoteData, lang: OnboardingLang, planName: (id: string) => string): string {
  const t = ONBOARDING_DICTS[lang];
  if (n.kind === "checkin") {
    const label = ({ d2: t.nD2, d9: t.nD9, other: t.nCall } as Record<string, string>)[n.check] ?? t.nCall;
    const out = ({ ok: t.nOk, help: t.nHelp, noans: t.nNoans } as Record<string, string>)[n.out] ?? "";
    return `${label}: ${out}${n.note.trim() ? `. ${n.note.trim()}` : ""}`;
  }
  if (n.kind === "payment") {
    return fill(t.nPaid, { a: egp(n.amountCents / 100, lang), m: t.methods[n.method] ?? n.method, p: planName(n.plan), n: num(n.months), d: dateText(n.until, lang) });
  }
  if (n.kind === "trial") return fill(t.nTrial, { d: dateText(n.until, lang) });
  if (n.kind === "call") {
    const w = n.day && n.time ? `${shortDay(n.day, lang)} ${n.time}` : "";
    if (n.out === "booked") return fill(t.nBooked, { w });
    if (n.out === "moved") return fill(t.nMovedCall, { w });
    if (n.out === "missed") {
      const why = missedWhy(n.why ?? "", t);
      return fill(t.nMissedCall, { w: lang === "en" ? why.charAt(0).toLowerCase() + why.slice(1) : why });
    }
    return `${t.nDoneCall}${n.note?.trim() ? ` ${n.note.trim()}` : ""}`;
  }
  return t.nCallback;
}

// "+201001234567" -> "0100 123 4567" (Egyptian numbers); others unchanged.
export function localMobile(e164: string): string {
  const m = /^\+20(1\d)(\d)(\d{3})(\d{4})$/.exec(e164);
  return m ? `0${m[1]}${m[2]} ${m[3]} ${m[4]}` : e164;
}

// ---------------------------------------------------------------------------
// Set-up calls (Claude Design OpsOnbCalls, 2026-12-26)

// Booked or missed calls are open; a done call is closed.
export function openCall(a: Account): boolean {
  return !!a.call && a.call.status !== "done";
}

// "passed": still booked, but its day is over and nobody marked it.
export type CallState = "today" | "booked" | "passed" | "missed" | "done";
export function callState(c: Call, today: string): CallState {
  if (c.status === "done") return "done";
  if (c.status === "missed") return "missed";
  if (c.day === today) return "today";
  return c.day < today ? "passed" : "booked";
}

const DOW_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DOW_AR = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

// "Sat, Dec 26" / "السبت 26 ديسمبر"
export function shortDay(iso: string, lang: OnboardingLang): string {
  const [, m, d] = iso.split("-").map(Number);
  const w = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return lang === "ar" ? `${DOW_AR[w]} ${d} ${MON_AR[m - 1]}` : `${DOW_EN[w]}, ${MON_EN[m - 1]} ${d}`;
}

// The days Ops can move a call to: today and the next days, skipping
// Fridays, 7 in all, as designed.
export function callDays(today: string): string[] {
  const out: string[] = [];
  for (let k = 0; out.length < 7; k++) {
    const d = addDays(today, k);
    if (new Date(`${d}T00:00:00Z`).getUTCDay() !== 5) out.push(d);
  }
  return out;
}
export const CALL_TIMES = ["10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00"] as const;
export const MISSED_WHY = ["noans", "move", "us"] as const;

// "Today · Sun, Dec 27" / "Tomorrow · Mon, Dec 28" / "Tue, Dec 29"
export function dayLabel(iso: string, today: string, lang: OnboardingLang): string {
  const t = ONBOARDING_DICTS[lang];
  const day = shortDay(iso, lang);
  if (iso === today) return `${t.callToday} · ${day}`;
  if (iso === addDays(today, 1)) return `${t.callTomorrow} · ${day}`;
  return day;
}

// The table cell: "Today 14:00 · Arabic", "Missed · Sat, Dec 26", "Done".
export function callShort(c: Call, today: string, lang: OnboardingLang): string {
  const t = ONBOARDING_DICTS[lang];
  const st = callState(c, today);
  if (st === "done") return t.callDone;
  if (st === "missed") return fill(t.callMissedOn, { d: shortDay(c.day, lang) });
  const day = c.day === today ? t.callToday : c.day === addDays(today, 1) ? t.callTomorrow : shortDay(c.day, lang);
  return `${day} ${c.time} · ${c.lang === "ar" ? t.langAr : t.langEn}`;
}

export function callLabel(c: Call, today: string, lang: OnboardingLang): string {
  const t = ONBOARDING_DICTS[lang];
  const st = callState(c, today);
  return st === "done" ? t.callDone : st === "missed" ? t.callMissed : st === "today" ? t.callToday : t.callBooked;
}

export function missedWhy(why: string, t: OnboardingDict): string {
  return ({ noans: t.whyNoans, move: t.whyMove, us: t.whyUs } as Record<string, string>)[why] ?? "";
}

// Reschedule: a day from callDays, a time from CALL_TIMES, different from the
// current time, and not already past today (nowTime is Cairo's "HH:MM").
export function checkReschedule(
  input: { day: unknown; time: unknown },
  current: Call | null,
  today: string,
  nowTime: string,
): { ok: true; day: string; time: string } | { ok: false; error: "invalid" | "same" | "past" } {
  if (typeof input.day !== "string" || !callDays(today).includes(input.day)) return { ok: false, error: "invalid" };
  if (typeof input.time !== "string" || !(CALL_TIMES as readonly string[]).includes(input.time)) return { ok: false, error: "invalid" };
  if (current && current.status === "booked" && current.day === input.day && current.time === input.time) return { ok: false, error: "same" };
  if (input.day === today && input.time <= nowTime) return { ok: false, error: "past" };
  return { ok: true, day: input.day, time: input.time };
}

export function callCounts(list: { a: Account }[], today: string) {
  return {
    today: list.filter((x) => x.a.call && callState(x.a.call, today) === "today").length,
    missed: list.filter((x) => x.a.call && callState(x.a.call, today) === "missed").length,
  };
}
