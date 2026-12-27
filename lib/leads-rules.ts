// Ops › Leads (Claude Design Ops_Leads, v98): which tab a lead is in, the
// counts at the top, who is waiting too long, search, and how a lead's
// details read. No database here, so the tests can check it directly.

import { ANSWERS_AR, LEADS_DICTS, type LeadsDict, type LeadsLang } from "./leads-i18n.ts";

export const STATUSES = ["new", "contacted", "converted", "lost"] as const;
export type LeadStatus = (typeof STATUSES)[number];
// Ops can pick these; "converted" is set only when the person signs up.
export const PICKABLE: LeadStatus[] = ["new", "contacted", "lost"];

// "archived" (Claude Design LeadArchive, v108): archived leads show only there.
export const TABS = ["new", "contacted", "converted", "lost", "all", "archived"] as const;
export type LeadTab = (typeof TABS)[number];

export type LeadSource = "landing" | "signup";
export const SOURCES: LeadSource[] = ["landing", "signup"];

// An unfinished sign-up becomes a lead an hour after the code was verified.
export const UNFINISHED_AFTER_MS = 60 * 60 * 1000;
// Leads are deleted 12 months after they came in (Privacy policy).
export const KEEP_MONTHS = 12;
// A new lead waiting longer than this is late: the landing page promises a
// reply within one working day.
export const STALE_MS = 24 * 60 * 60 * 1000;

export const NOTE_MAX = 2000;

export type LeadNoteView = { at: string; by: string; kind: "note" | "status" | "converted"; text: string };

export type LeadView = {
  id: string;
  name: string;
  mobile: string; // E.164
  email: string;
  source: LeadSource;
  type: string;
  units: string;
  city: string;
  platforms: string[];
  message: string;
  lang: string;
  at: string; // ISO time it came in
  status: LeadStatus;
  ownerId: string | null;
  account: { id: string; name: string } | null;
  notes: LeadNoteView[];
  archivedAt: string | null;
  archivedBy: string;
};

export function isStatus(v: unknown): v is LeadStatus {
  return typeof v === "string" && (STATUSES as readonly string[]).includes(v);
}

// Archived leads leave every status tab and All, and show only under Archived.
export function inTab(tab: LeadTab, l: Pick<LeadView, "status" | "archivedAt">): boolean {
  if (tab === "archived") return !!l.archivedAt;
  if (l.archivedAt) return false;
  return tab === "all" || l.status === tab;
}

// An archived lead never counts as late (it leaves the late-leads banner).
export function isStale(l: Pick<LeadView, "status" | "at" | "archivedAt">, now: Date): boolean {
  return !l.archivedAt && l.status === "new" && now.getTime() - new Date(l.at).getTime() > STALE_MS;
}

// When the 12-month clean-up removes a lead: 12 months after it came in.
export function removedOn(at: string): Date {
  const d = new Date(at);
  d.setUTCMonth(d.getUTCMonth() + KEEP_MONTHS);
  return d;
}

const squash = (s: string) => s.toLowerCase().replace(/\s/g, "");

// Search by name, mobile (as stored, or as typed with spaces or a leading 0)
// or email.
export function matches(l: Pick<LeadView, "name" | "mobile" | "email">, q: string): boolean {
  const needle = squash(q);
  if (!needle) return true;
  const hay = squash(l.name + l.mobile + l.email + prettyMobile(l.mobile) + localNumber(l.mobile));
  return hay.includes(needle);
}

export function counts(all: LeadView[], now: Date) {
  const list = all.filter((l) => !l.archivedAt);
  const weekAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  return {
    fresh: list.filter((l) => l.status === "new").length,
    stale: list.filter((l) => isStale(l, now)).length,
    week: list.filter((l) => new Date(l.at).getTime() >= weekAgo).length,
    converted: list.filter((l) => l.status === "converted").length,
  };
}

// "+201002345566" -> "+20 100 234 5566"; "+966501239876" -> "+966 50 123 9876".
export function prettyMobile(e164: string): string {
  const eg = /^\+20(\d{3})(\d{3})(\d{4})$/.exec(e164);
  if (eg) return `+20 ${eg[1]} ${eg[2]} ${eg[3]}`;
  const other = /^\+(9\d\d)(\d{1,3})(\d{3})(\d{4})$/.exec(e164);
  if (other) return `+${other[1]} ${other[2]} ${other[3]} ${other[4]}`;
  return e164;
}

function localNumber(e164: string): string {
  const eg = /^\+20(\d+)$/.exec(e164);
  return eg ? `0${eg[1]}` : "";
}

// wa.me wants the number without + or spaces.
export function whatsappLink(e164: string): string {
  return `https://wa.me/${e164.replace(/\D/g, "")}`;
}

export function fill(s: string, o: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? String(o[k]) : m));
}

export function num(n: number): string {
  return new Intl.NumberFormat("en-US").format(n);
}

export function answer(value: string, lang: LeadsLang): string {
  return lang === "ar" ? (ANSWERS_AR[value] ?? value) : value;
}

export function statusLabel(s: LeadStatus, t: LeadsDict): string {
  return { new: t.stNew, contacted: t.stContacted, converted: t.stConverted, lost: t.stLost }[s];
}

export function sourceLabel(s: LeadSource, t: LeadsDict): string {
  return s === "signup" ? t.srcSignup : t.srcForm;
}

// "Apartments or chalets · 2 to 5 · North Coast". Unfinished sign-ups have
// no answers yet.
export function whatText(l: Pick<LeadView, "type" | "units" | "city">, lang: LeadsLang): string {
  return [l.type, l.units, l.city]
    .filter(Boolean)
    .map((v) => answer(v, lang))
    .join(" · ");
}

export function displayName(l: Pick<LeadView, "name" | "mobile">, t: LeadsDict): string {
  return l.name || t.noName;
}

// A date without the time, Cairo: "Dec 26, 2027" / "26 ديسمبر 2027".
export function dayText(d: Date | string, lang: LeadsLang): string {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG-u-nu-latn" : "en-US", { timeZone: "Africa/Cairo", month: lang === "ar" ? "long" : "short", day: "numeric", year: "numeric" }).format(new Date(d));
}

// Cairo time: "Today 10:42", "Yesterday 18:30", "Dec 5, 14:20".
export function whenText(iso: string, now: Date, lang: LeadsLang): string {
  const t = LEADS_DICTS[lang];
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
  const d = new Date(iso);
  if (day(d) === day(now)) return fill(t.today, { t: time });
  if (day(d) === day(new Date(now.getTime() - 24 * 60 * 60 * 1000))) return fill(t.yesterday, { t: time });
  const date = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG-u-nu-latn" : "en-US", { timeZone: "Africa/Cairo", month: lang === "ar" ? "long" : "short", day: "numeric" }).format(d);
  return `${date}${lang === "ar" ? " " : ", "}${time}`;
}

export function noteText(n: LeadNoteView, t: LeadsDict): string {
  if (n.kind === "status") return fill(t.statusNote, { s: isStatus(n.text) ? statusLabel(n.text, t) : n.text });
  if (n.kind === "converted") return fill(t.convertedNote, { a: n.text });
  return n.text;
}

export function checkNote(text: string, t: LeadsDict): string | null {
  const v = text.trim();
  if (!v) return t.writeNote;
  return null;
}

// What changes when a note is saved: a New lead becomes Contacted, and
// whoever wrote it becomes the owner if nobody is.
export function afterNote(l: Pick<LeadView, "status" | "ownerId">, me: string): { status: LeadStatus; ownerId: string } {
  return { status: l.status === "new" ? "contacted" : l.status, ownerId: l.ownerId ?? me };
}

// Unfinished sign-ups that should become leads now: verified more than an
// hour ago, account never made, no lead yet for that code or that number,
// and the number doesn't already belong to an account.
export function unfinishedToLead(
  codes: { id: string; phone: string; verifiedAt: Date | null; usedAt: Date | null }[],
  known: { leadCodeIds: Set<string>; leadMobiles: Set<string>; accountMobiles: Set<string> },
  now: Date,
): { id: string; phone: string; verifiedAt: Date }[] {
  const out: { id: string; phone: string; verifiedAt: Date }[] = [];
  const seen = new Set<string>();
  for (const c of codes) {
    if (!c.verifiedAt || c.usedAt) continue;
    if (now.getTime() - c.verifiedAt.getTime() < UNFINISHED_AFTER_MS) continue;
    if (known.leadCodeIds.has(c.id) || known.leadMobiles.has(c.phone) || known.accountMobiles.has(c.phone) || seen.has(c.phone)) continue;
    seen.add(c.phone);
    out.push({ id: c.id, phone: c.phone, verifiedAt: c.verifiedAt });
  }
  return out;
}

export function keepAfter(now: Date): Date {
  const d = new Date(now);
  d.setUTCMonth(d.getUTCMonth() - KEEP_MONTHS);
  return d;
}
