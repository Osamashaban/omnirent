// Calendar (iCal) links, Claude Design v111 (ChanIcal): the pure rules.
// Omnirent reads a platform's calendar link every 15 minutes and blocks the
// nights it marks as taken, and serves its own link with the booked and
// closed nights. A calendar link shares dates only: no prices, no guests.
//
// Dates are "YYYY-MM-DD" strings. A range's `end` is the morning the stay
// ends, so the nights are start ... end - 1 (as in iCal all-day events).

export type Range = { start: string; end: string };

export const READ_EVERY_MINUTES = 15;
// How far ahead a calendar is read and written.
export const DAYS_AHEAD = 550;
export const MAX_EVENTS = 2000;
export const MAX_BYTES = 2_000_000;
export const NAME_MAX = 60;

const DAY = 86_400_000;

export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
}

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);

// "20270105" or "20270105T140000Z" (or with a TZID) -> "2027-01-05". The
// time is ignored: platforms send check-in and check-out days.
function icsDate(value: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(value.trim());
  if (!m) return null;
  const d = `${m[1]}-${m[2]}-${m[3]}`;
  return isDate(d) ? d : null;
}

// Long lines are folded: a line starting with a space or tab continues the
// one before.
function unfold(text: string): string[] {
  return text.replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n");
}

// The taken nights in a platform's calendar, as ranges from `today` up to
// DAYS_AHEAD. Cancelled events and events that ended are left out. Returns
// null when the text isn't a calendar at all (an HTML page, a login page).
export function parseIcs(text: string, today: string): Range[] | null {
  if (!/BEGIN:VCALENDAR/i.test(text)) return null;
  const until = addDays(today, DAYS_AHEAD);
  const out: Range[] = [];
  let ev: { start?: string | null; end?: string | null; cancelled?: boolean } | null = null;
  for (const line of unfold(text)) {
    const upper = line.toUpperCase();
    if (upper.startsWith("BEGIN:VEVENT")) ev = {};
    else if (upper.startsWith("END:VEVENT")) {
      if (ev?.start && !ev.cancelled) {
        let end = ev.end && ev.end > ev.start ? ev.end : addDays(ev.start, 1);
        let start = ev.start;
        if (start < today) start = today;
        if (end > until) end = until;
        if (start < end) out.push({ start, end });
        if (out.length >= MAX_EVENTS) break;
      }
      ev = null;
    } else if (ev) {
      const colon = line.indexOf(":");
      if (colon < 0) continue;
      const key = upper.slice(0, colon).split(";")[0];
      const value = line.slice(colon + 1);
      if (key === "DTSTART") ev.start = icsDate(value);
      else if (key === "DTEND") ev.end = icsDate(value);
      else if (key === "STATUS" && value.trim().toUpperCase() === "CANCELLED") ev.cancelled = true;
    }
  }
  return mergeRanges(out);
}

// Overlapping or touching ranges joined, sorted by start.
export function mergeRanges(list: Range[]): Range[] {
  const sorted = list.filter((r) => r.start < r.end).sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  const out: Range[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r.start <= last.end) {
      if (r.end > last.end) last.end = r.end;
    } else out.push({ ...r });
  }
  return out;
}

// Nights in the ranges (after merging).
export function nightCount(list: Range[]): number {
  return mergeRanges(list).reduce((n, r) => n + Math.round((Date.parse(r.end) - Date.parse(r.start)) / DAY), 0);
}

// Sorted taken nights -> ranges.
export function rangesOf(nights: string[]): Range[] {
  const sorted = [...new Set(nights)].filter(isDate).sort();
  const out: Range[] = [];
  for (const d of sorted) {
    const last = out[out.length - 1];
    if (last && last.end === d) last.end = addDays(d, 1);
    else out.push({ start: d, end: addDays(d, 1) });
  }
  return out;
}

const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/[\r\n]+/g, " ");
const compact = (d: string) => d.replace(/-/g, "");

// Omnirent's own calendar for one apartment: one all-day event per stretch of
// taken nights, with no guest details (the platform only needs the dates).
export function buildIcs(o: { name: string; token: string; ranges: Range[]; now: Date }): string {
  const stamp = o.now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Omnirent//Calendar link//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsText(o.name)}`,
  ];
  for (const r of mergeRanges(o.ranges)) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${compact(r.start)}-${compact(r.end)}-${o.token.slice(0, 8)}@omnirent`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(r.start)}`,
      `DTEND;VALUE=DATE:${compact(r.end)}`,
      "SUMMARY:Not available",
      "TRANSP:OPAQUE",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

// ---------------------------------------------------------------------------
// Checking what the broker types

export function cleanName(raw: unknown): string {
  return typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, NAME_MAX) : "";
}

// Hosts a calendar link may never point at: this machine and private
// networks (the server would otherwise fetch internal addresses for anyone).
export function privateHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (!h || h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (/^\d+$/.test(h)) return true; // a bare number is an IP address too
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (h.includes(":")) return h === "::1" || h === "::" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80") || h.startsWith("::ffff:");
  return false;
}

// The platform's link as typed: webcal:// becomes https://. Null when it
// isn't a web address we may read.
export function cleanImportUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const typed = raw.trim().replace(/^webcals?:\/\//i, "https://");
  if (!typed || typed.length > 1000) return null;
  let url: URL;
  try {
    url = new URL(typed);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== "443" && url.port !== "80") return null;
  if (privateHost(url.hostname)) return null;
  return url.toString();
}

// The broker's own link for one apartment.
export function exportUrl(base: string, token: string): string {
  return `${base.replace(/\/$/, "")}/cal/${token}.ics`;
}

// "ab12cd34.ics" -> "ab12cd34"; anything else -> null.
export function tokenOf(file: string): string | null {
  const m = /^([A-Za-z0-9_-]{16,64})\.ics$/.exec(file);
  return m ? m[1] : null;
}

// Is a link due to be read again?
export function dueForRead(checkedAt: Date | null, now: Date): boolean {
  return !checkedAt || now.getTime() - checkedAt.getTime() >= (READ_EVERY_MINUTES - 1) * 60_000;
}
