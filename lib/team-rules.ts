// Rules for the broker Account settings page (Claude Design App_Account_Settings,
// v102 + v103): areas and access levels, the built-in roles, form checks, and
// the texts the page shows. Pure functions, so the tests can run them.

import { TEAM_DICTS, fill, type TeamDict, type TeamLang } from "./team-i18n.ts";

export const AREAS = ["home", "props", "cal", "chan", "book", "guests", "team", "bill"] as const;
export type Area = (typeof AREAS)[number];
export const LEVELS = ["none", "view", "edit"] as const;
export type Level = (typeof LEVELS)[number];
export type AccessMap = Record<Area, Level>;

export type RoleKind = "owner" | "admin" | "manager" | "front" | "custom";
export const BUILT_IN_KINDS: RoleKind[] = ["owner", "admin", "manager", "front"];

export function allAccess(level: Level): AccessMap {
  return Object.fromEntries(AREAS.map((a) => [a, level])) as AccessMap;
}

// The roles every company starts with. Owner and Admin can't be changed;
// Manager and Front desk are ready-made and can be edited.
export const DEFAULT_ROLES: { kind: RoleKind; access: AccessMap; seesMoney: boolean; seesContacts: boolean }[] = [
  { kind: "owner", access: allAccess("edit"), seesMoney: true, seesContacts: true },
  { kind: "admin", access: allAccess("edit"), seesMoney: true, seesContacts: true },
  {
    kind: "manager",
    access: { home: "view", props: "edit", cal: "edit", chan: "edit", book: "edit", guests: "edit", team: "none", bill: "none" },
    seesMoney: true,
    seesContacts: true,
  },
  {
    kind: "front",
    access: { home: "view", props: "view", cal: "view", chan: "none", book: "edit", guests: "edit", team: "none", bill: "none" },
    seesMoney: false,
    seesContacts: true,
  },
];

export function isFixedKind(kind: string): boolean {
  return kind === "owner" || kind === "admin";
}

// Reads a stored access map; anything missing or unknown counts as "none".
// Owner and Admin always have Edit everywhere, whatever is stored.
export function readAccess(kind: string, raw: unknown): AccessMap {
  if (isFixedKind(kind)) return allAccess("edit");
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return Object.fromEntries(AREAS.map((a) => [a, LEVELS.includes(r[a] as Level) ? (r[a] as Level) : "none"])) as AccessMap;
}

export function allows(access: AccessMap, area: Area, level: "view" | "edit"): boolean {
  const v = access[area];
  return level === "view" ? v !== "none" : v === "edit";
}

export function roleName(role: { kind: string; name: string | null }, t: TeamDict): string {
  if (role.name && role.name.trim()) return role.name.trim();
  return t.roleNames[role.kind] ?? role.kind;
}

export function roleDesc(role: { kind: string }, t: TeamDict): string {
  return t.roleDescs[role.kind] ?? "";
}

export function people(n: number, t: TeamDict): string {
  const key = n === 0 ? "0" : n === 1 ? "1" : n === 2 ? "2" : "n";
  return fill(t.people[key], { n });
}

// What someone can reach: the role's areas and switches, and which
// properties (null = all).
export type TeamAccess = {
  kind: RoleKind;
  roleId: string | null;
  roleName: { kind: string; name: string | null };
  areas: AccessMap;
  seesMoney: boolean;
  seesContacts: boolean;
  propertyIds: string[] | null;
};

export function propertyVisible(access: Pick<TeamAccess, "propertyIds">, propertyId: string | null | undefined): boolean {
  if (access.propertyIds === null) return true;
  return !!propertyId && access.propertyIds.includes(propertyId);
}

// The broker sidebar sections and the area that opens each.
export const SECTION_AREA: Record<string, Area> = {
  home: "home",
  properties: "props",
  calendar: "cal",
  channels: "chan",
  bookings: "book",
  guests: "guests",
  reviews: "guests",
};

// First page someone can open, for after sign-in or when Home is off.
export function firstAllowedPath(areas: AccessMap): string {
  const order: [Area, string][] = [
    ["home", "/broker"],
    ["props", "/broker/properties"],
    ["cal", "/broker/calendar"],
    ["book", "/broker/bookings"],
    ["guests", "/broker/guests"],
    ["chan", "/broker/channels"],
  ];
  return order.find(([a]) => areas[a] !== "none")?.[1] ?? "/broker/settings";
}

// ---------------------------------------------------------------------------
// Forms

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;

// "010 1234 5678", "1012345678" or "+20 101 234 5678" -> "+201012345678".
// Empty stays empty (mobile is optional). Anything else is null (wrong).
export function egyptMobile(input: string): string | null | "" {
  let v = input.replace(/[\s\-().]/g, "");
  if (!v) return "";
  if (v.startsWith("+20")) v = v.slice(3);
  else if (v.startsWith("0020")) v = v.slice(4);
  v = v.replace(/^0/, "");
  return /^1[0125]\d{8}$/.test(v) ? `+20${v}` : null;
}

// "+201012345678" -> "010 1234 5678" for the form (the design's +20 sits
// outside the box, so the box keeps the local digits).
export function localMobile(e164: string): string {
  const m = /^\+20(\d{10})$/.exec(e164);
  return m ? `0${m[1]}` : "";
}

export type MemberForm = {
  name: string;
  mobile: string;
  email: string;
  roleId: string;
  mode: "all" | "some";
  propertyIds: string[];
  auto: boolean;
};

export type MemberErrors = Partial<Record<"name" | "mob" | "email" | "role" | "sel", string>>;

export function checkMember(
  f: MemberForm,
  ctx: {
    isNew: boolean;
    teamMobiles: string[]; // others on the team, E.164
    teamEmails: string[]; // others on the team, lower case
    takenElsewhere: boolean; // the email belongs to another company
    roleIds: string[]; // roles the person may be given
    propertyIds: string[]; // the company's properties
  },
  t: TeamDict,
): MemberErrors {
  const e: MemberErrors = {};
  if (!f.name.trim()) e.name = t.eName;
  const mob = egyptMobile(f.mobile);
  if (mob === null) e.mob = t.eMob;
  else if (mob && ctx.teamMobiles.includes(mob)) e.mob = t.eMobTaken;
  if (ctx.isNew) {
    const em = f.email.trim().toLowerCase();
    if (!em) e.email = t.eEmail;
    else if (!EMAIL_RE.test(em) || em.length > 254) e.email = t.eEmailBad;
    else if (ctx.teamEmails.includes(em)) e.email = t.eEmailTaken;
    else if (ctx.takenElsewhere) e.email = t.eEmailOther;
  }
  if (!f.roleId || !ctx.roleIds.includes(f.roleId)) e.role = t.eRole;
  if (f.mode === "some" && !f.propertyIds.some((id) => ctx.propertyIds.includes(id))) e.sel = t.eSel;
  return e;
}

export type RoleForm = { name: string; access: AccessMap; seesMoney: boolean; seesContacts: boolean };
export type RoleErrors = Partial<Record<"name" | "p", string>>;

export function checkRole(f: RoleForm, otherNames: string[], t: TeamDict): RoleErrors {
  const e: RoleErrors = {};
  const nm = f.name.trim();
  if (!nm) e.name = t.eRoleName;
  else if (otherNames.some((n) => n.trim().toLowerCase() === nm.toLowerCase())) e.name = t.eRoleNameTaken;
  if (!AREAS.some((a) => f.access[a] !== "none")) e.p = t.eAreas;
  return e;
}

export function readAccessInput(raw: unknown): AccessMap {
  return readAccess("custom", raw);
}

// Close the account: the owner types CLOSE (Arabic «إغلاق»). Either word
// works in either language.
export function closeConfirmed(typed: string): boolean {
  const v = typed.trim();
  return v === "CLOSE" || v === "إغلاق";
}

// ---------------------------------------------------------------------------
// Texts

export function propsLabel(m: { allProperties: boolean; propertyIds: string[]; autoAddProperties: boolean }, props: { id: string; name: string }[], t: TeamDict): string {
  if (m.allProperties) return t.allProperties;
  const ids = m.propertyIds.filter((id) => props.some((p) => p.id === id));
  const base = ids.length === 1 ? props.find((p) => p.id === ids[0])!.name : fill(t.someProperties, { n: ids.length, t: props.length });
  return base + (m.autoAddProperties ? t.plusNew : "");
}

const DAY = 24 * 60 * 60 * 1000;

export function shortDate(d: Date, lang: TeamLang): string {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG-u-nu-latn" : "en-US", { month: "short", day: "numeric", timeZone: "Africa/Cairo" }).format(d);
}

export function longDate(d: Date, lang: TeamLang): string {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG-u-nu-latn" : "en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "Africa/Cairo" }).format(d);
}

function timeOfDay(d: Date): string {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Africa/Cairo" }).format(d);
}

function cairoDay(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(d);
}

// The grey line under each person: last seen, when the invite ends, or when
// they were deactivated.
export function memberLine(
  m: { status: string; lastLoginAt: Date | null; deactivatedAt: Date | null; inviteExpiresAt: Date | null },
  t: TeamDict,
  lang: TeamLang,
  now: Date,
): string {
  if (m.status === "DEACTIVATED") return m.deactivatedAt ? fill(t.deactivatedOn, { d: shortDate(m.deactivatedAt, lang) }) : t.deactivated;
  if (m.status === "INVITED") {
    if (!m.inviteExpiresAt || m.inviteExpiresAt <= now) return t.inviteExpired;
    const days = Math.ceil((m.inviteExpiresAt.getTime() - now.getTime()) / DAY);
    return days <= 1 ? t.inviteExpiresTomorrow : fill(t.inviteExpiresIn, { n: days });
  }
  if (!m.lastLoginAt) return t.lastNever;
  const ms = now.getTime() - m.lastLoginAt.getTime();
  if (ms < 5 * 60 * 1000) return t.lastNow;
  if (ms < 60 * 60 * 1000) return fill(t.lastMinutes, { n: Math.floor(ms / 60000) });
  if (ms < 2 * 60 * 60 * 1000) return t.lastHour;
  if (cairoDay(m.lastLoginAt) === cairoDay(now)) return fill(t.lastHours, { n: Math.floor(ms / 3600000) });
  const yesterday = new Date(now.getTime() - DAY);
  if (cairoDay(m.lastLoginAt) === cairoDay(yesterday)) return t.lastYesterday;
  return fill(t.lastDays, { n: Math.max(2, Math.round(ms / DAY)) });
}

// Date column of "Recent team changes".
export function logWhen(at: Date, t: TeamDict, lang: TeamLang, now: Date): string {
  if (now.getTime() - at.getTime() < 60 * 1000) return t.justNow;
  if (cairoDay(at) === cairoDay(now)) return fill(t.today, { t: timeOfDay(at) });
  return shortDate(at, lang);
}

export function logText(kind: string, params: Record<string, string>, t: TeamDict): string {
  const line = t.log[kind];
  if (!line) return "";
  return fill(line, params);
}

export function formatEgp(n: number, lang: TeamLang): string {
  const s = new Intl.NumberFormat("en-US").format(n);
  return lang === "ar" ? `${s} ج.م` : `EGP ${s}`;
}

export function dictFor(lang: TeamLang): TeamDict {
  return TEAM_DICTS[lang];
}
