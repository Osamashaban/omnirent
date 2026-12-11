// The rules behind the broker Home page (Claude Design App_Home, v94): the
// six set-up steps and their statuses, the three checks before going live,
// the daily dashboard numbers and the set-up call slots. Pure functions only,
// so they can be tested without a database.

export type HomeLang = "ar" | "en";

export function fill(s: string, o: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (o[k] != null ? String(o[k]) : m));
}

// Western digits in both languages, as on the design.
export function num(n: number): string {
  return new Intl.NumberFormat("en-US").format(n);
}

export function money(n: number, lang: HomeLang, currency = "EGP"): string {
  if (!Number.isFinite(n)) return "–";
  const v = num(Math.round(n));
  if (currency === "EGP") return lang === "ar" ? `${v} ج.م` : `EGP ${v}`;
  return lang === "ar" ? `${v} ${currency}` : `${currency} ${v}`;
}

// ---------------------------------------------------------------------------
// Dates ("YYYY-MM-DD", read as calendar days)

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

// 0 = Sunday ... 6 = Saturday.
export function weekdayOf(iso: string): number {
  return new Date(`${iso}T00:00:00Z`).getUTCDay();
}

const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const DAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAYS_EN_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAYS_AR = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
// The outlook's one-letter day labels (design: Th F Sa Su M Tu W).
const DOW_EN = ["Su", "M", "Tu", "W", "Th", "F", "Sa"];
const DOW_AR = ["ح", "ن", "ث", "ر", "خ", "ج", "س"];

function parts(iso: string) {
  return { y: Number(iso.slice(0, 4)), m: Number(iso.slice(5, 7)) - 1, d: Number(iso.slice(8, 10)), w: weekdayOf(iso) };
}

// "Oct 28" / "28 أكتوبر"
export function shortDate(iso: string, lang: HomeLang): string {
  const p = parts(iso);
  return lang === "ar" ? `${p.d} ${MONTHS_AR[p.m]}` : `${MONTHS_EN[p.m]} ${p.d}`;
}

// "Thursday, Oct 22, 2026" / "الخميس 22 أكتوبر 2026"
export function longDate(iso: string, lang: HomeLang): string {
  const p = parts(iso);
  return lang === "ar" ? `${DAYS_AR[p.w]} ${p.d} ${MONTHS_AR[p.m]} ${p.y}` : `${DAYS_EN[p.w]}, ${MONTHS_EN[p.m]} ${p.d}, ${p.y}`;
}

// "Sun, Oct 25" / "الأحد 25 أكتوبر"
export function dayChip(iso: string, lang: HomeLang): string {
  const p = parts(iso);
  return lang === "ar" ? `${DAYS_AR[p.w]} ${p.d} ${MONTHS_AR[p.m]}` : `${DAYS_EN_SHORT[p.w]}, ${MONTHS_EN[p.m]} ${p.d}`;
}

export function dowLabel(iso: string, lang: HomeLang): string {
  return (lang === "ar" ? DOW_AR : DOW_EN)[weekdayOf(iso)];
}

// Morning until noon, Cairo time.
export function isMorning(hour: number): boolean {
  return hour < 12;
}

// ---------------------------------------------------------------------------
// Trial banner

export function trialDaysLeft(endsAt: Date | null, now: Date): number | null {
  if (!endsAt) return null;
  const ms = endsAt.getTime() - now.getTime();
  if (ms <= 0) return null;
  return Math.ceil(ms / 86_400_000);
}

// ---------------------------------------------------------------------------
// Set-up call: the next three days, from tomorrow, skipping Friday and
// Saturday (the design offers Sun, Mon, Tue after a Thursday).

export const CALL_TIMES = ["10:00", "11:30", "14:00", "16:30", "19:00"] as const;
export type CallTime = (typeof CALL_TIMES)[number];

export function callDays(today: string, n = 3): string[] {
  const out: string[] = [];
  for (let d = addDays(today, 1); out.length < n; d = addDays(d, 1)) {
    const w = weekdayOf(d);
    if (w !== 5 && w !== 6) out.push(d);
  }
  return out;
}

export function checkCall(input: { day: unknown; time: unknown; lang: unknown }, today: string): { day: string; time: CallTime; lang: HomeLang } | null {
  const days = callDays(today);
  if (typeof input.day !== "string" || !days.includes(input.day)) return null;
  if (typeof input.time !== "string" || !(CALL_TIMES as readonly string[]).includes(input.time)) return null;
  if (input.lang !== "ar" && input.lang !== "en") return null;
  return { day: input.day, time: input.time as CallTime, lang: input.lang };
}

// ---------------------------------------------------------------------------
// The six set-up steps

export type PlatformFact = { id: string; name: string; state: "connected" | "waiting" };

export type SetupFacts = {
  hostel: boolean;
  hasProperty: boolean;
  hasCity: boolean;
  hasAddress: boolean;
  hasTimes: boolean;
  unitTypes: number;
  unitsDetailed: boolean;
  basePrice: boolean;
  weekendPrices: boolean;
  coveredDays: number; // of the next 90
  platforms: PlatformFact[];
  // Unit types with no confirmed link on some connected platform.
  unmatched: number;
  matched: number;
  unpricedNights: number; // in the next 500 days
  bookingsOk: boolean; // check 3
  live: boolean;
  liveDay: number; // 1 on the day the broker went live
};

export type StageStatus = "done" | "current" | "waiting" | "todo";

export type Stage = {
  key: "property" | "units" | "prices" | "platforms" | "check" | "live";
  status: StageStatus;
  items: { key: string; ok: boolean }[];
};

export function platformsDone(f: SetupFacts): boolean {
  const connected = f.platforms.filter((p) => p.state === "connected").length;
  return connected > 0 && !f.platforms.some((p) => p.state === "waiting") && f.unmatched === 0;
}

export function checks(f: SetupFacts): { matched: boolean; priced: boolean; bookings: boolean } {
  const connected = f.platforms.some((p) => p.state === "connected");
  return { matched: connected && f.unitTypes > 0 && f.unmatched === 0, priced: f.unitTypes > 0 && f.unpricedNights === 0, bookings: f.bookingsOk };
}

export function canGoLive(f: SetupFacts): boolean {
  const c = checks(f);
  return !f.live && platformsDone(f) && c.matched && c.priced && c.bookings;
}

export function stages(f: SetupFacts): Stage[] {
  const c = checks(f);
  const anyWaiting = f.platforms.some((p) => p.state === "waiting");
  const connected = f.platforms.filter((p) => p.state === "connected");
  const done = [
    f.hasProperty && f.hasCity && f.hasAddress && f.hasTimes,
    f.unitTypes > 0,
    f.basePrice && f.coveredDays >= 90,
    platformsDone(f),
    f.live,
    f.live && f.liveDay >= 9,
  ];
  const items: Stage["items"][] = [
    [
      { key: "s1a", ok: f.hasCity },
      { key: "s1b", ok: f.hasAddress },
      { key: "s1c", ok: f.hasTimes },
    ],
    [
      { key: "a", ok: f.unitTypes > 0 },
      { key: "b", ok: f.unitTypes > 0 },
      // Hostels: "Base price per bed and per room".
      { key: "c", ok: f.unitTypes > 0 && (f.hostel ? f.basePrice : f.unitsDetailed) },
    ],
    [
      { key: "s3a", ok: f.basePrice },
      { key: "s3b", ok: f.weekendPrices },
      { key: "s3c", ok: f.basePrice },
      { key: "days", ok: f.coveredDays >= 90 },
    ],
    [
      { key: "first", ok: connected.length >= 1 && f.unmatched === 0 },
      { key: anyWaiting ? "wait" : "second", ok: !anyWaiting && connected.length >= 2 },
      { key: "matched", ok: connected.length >= 1 && f.unmatched === 0 && f.unitTypes > 0 },
    ],
    [
      { key: "s5a", ok: c.matched },
      { key: "s5b", ok: c.priced },
      { key: "s5c", ok: c.bookings && f.platforms.length > 0 },
    ],
    [
      { key: "s6a", ok: f.live },
      { key: "s6b", ok: f.live },
      { key: "s6c", ok: f.live && f.liveDay >= 2 },
      { key: "s6e", ok: f.live && f.liveDay >= 9 },
    ],
  ];
  const keys: Stage["key"][] = ["property", "units", "prices", "platforms", "check", "live"];
  const current = done.findIndex((d) => !d);
  return keys.map((key, i) => ({
    key,
    items: items[i],
    status: done[i] ? "done" : i === current ? (key === "platforms" && anyWaiting ? "waiting" : "current") : "todo",
  }));
}

export function doneCount(list: Stage[]): number {
  return list.filter((s) => s.status === "done").length;
}

// The first unbroken run of dates, as [first, last], and how many there are.
export function nightRange(dates: string[]): { n: number; from: string; to: string } | null {
  if (!dates.length) return null;
  const sorted = [...dates].sort();
  return { n: sorted.length, from: sorted[0], to: sorted[sorted.length - 1] };
}

// ---------------------------------------------------------------------------
// Daily dashboard

export type StayRow = {
  id: string;
  arrival: string;
  departure: string;
  cancelled: boolean;
  rooms: number;
  guests: number;
  nightly: { d: string; p: number }[];
  bookedAt: string; // ISO date it arrived
  cancelledAt: string | null;
};

export function todayNumbers(rows: StayRow[], today: string) {
  const live = rows.filter((r) => !r.cancelled);
  return {
    arriving: live.filter((r) => r.arrival === today).length,
    departing: live.filter((r) => r.departure === today).length,
    staying: live.filter((r) => r.arrival < today && r.departure > today).length,
    inHouse: live.filter((r) => r.arrival <= today && r.departure > today).reduce((s, r) => s + r.guests, 0),
    unitsTonight: live.filter((r) => r.arrival <= today && r.departure > today).reduce((s, r) => s + Math.max(1, r.rooms), 0),
  };
}

export function activity(rows: StayRow[], today: string) {
  return {
    newBookings: rows.filter((r) => r.bookedAt === today).length,
    cancellations: rows.filter((r) => r.cancelled && r.cancelledAt === today).length,
  };
}

// Occupancy for each of the next `days` nights (whole percent), and the
// window's totals: unit-nights sold, expected revenue and average price.
export function outlook(rows: StayRow[], totalUnits: number, today: string, days = 14) {
  const dates = Array.from({ length: days }, (_, i) => addDays(today, i));
  const last = addDays(today, days);
  const sold = new Map<string, number>(dates.map((d) => [d, 0]));
  let revenue = 0;
  for (const r of rows) {
    if (r.cancelled) continue;
    for (const d of dates) if (r.arrival <= d && r.departure > d) sold.set(d, (sold.get(d) ?? 0) + Math.max(1, r.rooms));
    for (const n of r.nightly) if (n.d >= today && n.d < last) revenue += n.p;
  }
  const occ = dates.map((d) => (totalUnits > 0 ? Math.min(100, Math.round(((sold.get(d) ?? 0) / totalUnits) * 100)) : 0));
  const nights = [...sold.values()].reduce((s, v) => s + v, 0);
  const avgOcc = occ.length ? Math.round(occ.reduce((a, b) => a + b, 0) / occ.length) : 0;
  return { dates, occ, avgOcc, nights, revenue: Math.round(revenue), avgPrice: nights ? Math.round(revenue / nights) : 0 };
}

// Bar colour by occupancy, as on the design.
export function barColor(v: number): string {
  return v >= 90 ? "#3B6D11" : v >= 60 ? "#639922" : "#C0DD97";
}

// "2 min ago" and the like, for the sync status.
export function ago(then: Date, now: Date): { k: "justNow" | "minAgo" | "hoursAgo" | "daysAgo"; n: number } {
  const min = Math.floor((now.getTime() - then.getTime()) / 60_000);
  if (min < 1) return { k: "justNow", n: 0 };
  if (min < 60) return { k: "minAgo", n: min };
  if (min < 48 * 60) return { k: "hoursAgo", n: Math.floor(min / 60) };
  return { k: "daysAgo", n: Math.floor(min / 1440) };
}

// The test booking's night: six months ahead.
export function testNight(today: string): { arrival: string; departure: string } {
  const arrival = addDays(today, 182);
  return { arrival, departure: addDays(arrival, 1) };
}
