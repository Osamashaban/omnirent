// Ops › Properties, view only (Claude Design Ops_Properties, v98): each
// platform's status for a property, whether the property is live or needs
// attention, and how its size, units and last update read. No database here,
// so the tests can check it directly.

import { OPS_PROPS_DICTS, type OpsPropsDict, type OpsPropsLang } from "./ops-properties-i18n.ts";

export type ConnState = "WAITING" | "CONNECTED" | "ATTENTION" | "REJECTED" | null;
export type LinkIn = { unitTypeId: string; confirmed: boolean; syncOn: boolean; status: string };
export type PlatState = "ok" | "wait" | "issue" | "attention" | "off";
export type UnitKind = "UNIT" | "ROOM" | "WHOLE" | "DORM" | "PRIVATE";

// A platform's status for one property:
// - Waiting for confirmation while the platform hasn't accepted yet.
// - Needs attention when the platform stopped accepting the login or
//   declined the property.
// - Needs matching when a suggested match isn't confirmed or syncing didn't
//   start for a unit.
// - Connected when at least one unit is matched and nothing is wrong.
// - Not live yet when connected but nothing is matched, or not connected.
export function platformState(conn: ConnState, links: LinkIn[]): PlatState {
  if (conn === "WAITING") return "wait";
  if (conn === "ATTENTION" || conn === "REJECTED") return "attention";
  if (conn !== "CONNECTED") return "off";
  if (links.some((l) => !l.confirmed || l.status === "failed")) return "issue";
  if (links.some((l) => l.confirmed)) return "ok";
  return "off";
}

export function isLive(links: LinkIn[]): boolean {
  return links.some((l) => l.confirmed && l.syncOn && l.status === "live");
}

export function needsAttention(states: PlatState[], syncError: boolean): boolean {
  return syncError || states.some((s) => s === "issue" || s === "attention");
}

export function stateLabel(s: PlatState, t: OpsPropsDict): string {
  return { ok: t.stOk, wait: t.stWait, issue: t.stIssue, attention: t.stAttention, off: t.stOff }[s];
}

export function fill(s: string, o: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? String(o[k]) : m));
}

export function num(n: number): string {
  return new Intl.NumberFormat("en-US").format(n);
}

export type UnitIn = { kind: UnitKind; count: number; capacity: number | null; adults: number; children: number };

export const isHostelUnit = (k: UnitKind) => k === "DORM" || k === "PRIVATE";

// How many of this unit there are: dorms count beds (beds x dorms), so the
// number of dorms is count / beds per dorm.
export function quantity(u: UnitIn): number {
  if (u.kind === "DORM") return u.capacity ? Math.max(1, Math.round(u.count / u.capacity)) : u.count;
  return u.count;
}

export function unitsTotal(units: UnitIn[]): number {
  return units.reduce((a, u) => a + quantity(u), 0);
}

// "32 beds and 3 private rooms", "6 apartments", "4 rooms".
export function sizeText(units: UnitIn[], t: OpsPropsDict): string {
  if (units.some((u) => isHostelUnit(u.kind))) {
    const beds = units.filter((u) => u.kind === "DORM").reduce((a, u) => a + u.count, 0);
    const rooms = units.filter((u) => u.kind === "PRIVATE").reduce((a, u) => a + u.count, 0);
    return fill(t.bedsRooms, { b: num(beds), r: num(rooms) });
  }
  const apts = units.filter((u) => u.kind === "UNIT" || u.kind === "WHOLE").reduce((a, u) => a + u.count, 0);
  const rooms = units.filter((u) => u.kind === "ROOM").reduce((a, u) => a + u.count, 0);
  const parts = [apts ? fill(t.apartmentsN, { n: num(apts) }) : "", rooms ? fill(t.roomsN, { n: num(rooms) }) : ""].filter(Boolean);
  return parts.length ? parts.join(" · ") : fill(t.apartmentsN, { n: 0 });
}

export function kindLabel(k: UnitKind, t: OpsPropsDict): string {
  return { UNIT: t.kUnit, ROOM: t.kRoom, WHOLE: t.kWhole, DORM: t.kDorm, PRIVATE: t.kPrivate }[k];
}

export function unitSize(u: UnitIn, t: OpsPropsDict): string {
  if (u.kind === "DORM") return fill(t.beds, { n: num(u.capacity ?? u.count) });
  return fill(t.sleeps, { n: num(u.adults + u.children) });
}

// Which platforms a unit is matched on: "Airbnb and Booking.com",
// "Airbnb only", or a red line when syncing didn't start on one.
export function matchText(
  links: { platform: string; confirmed: boolean; status: string }[],
  t: OpsPropsDict,
): { text: string; bad: boolean } {
  const failed = links.filter((l) => l.status === "failed").map((l) => l.platform);
  if (failed.length) return { text: fill(t.failedOn, { p: failed.join(t.and) }), bad: true };
  const unconfirmed = links.filter((l) => !l.confirmed).map((l) => l.platform);
  if (unconfirmed.length) return { text: fill(t.unconfirmedOn, { p: unconfirmed.join(t.and) }), bad: true };
  const on = links.filter((l) => l.confirmed).map((l) => l.platform);
  if (!on.length) return { text: t.notMatched, bad: false };
  if (on.length === 1) return { text: fill(t.onlyOn, { p: on[0] }), bad: false };
  return { text: fill(t.matchedOn, { p: on.slice(0, -1).join(", ") + t.and + on[on.length - 1] }), bad: false };
}

export function money(amount: number, currency: string, lang: OpsPropsLang): string {
  if (currency === "EGP") return lang === "ar" ? `${num(amount)} ج.م` : `EGP ${num(amount)}`;
  return `${currency} ${num(amount)}`;
}

export function agoText(iso: string, now: Date, t: OpsPropsDict): string {
  const min = Math.floor((now.getTime() - new Date(iso).getTime()) / 60000);
  if (min < 1) return t.justNow;
  if (min < 60) return fill(t.minAgo, { n: num(min) });
  const h = Math.floor(min / 60);
  if (h < 24) return fill(t.hAgo, { n: num(h) });
  return fill(t.daysAgo, { n: num(Math.floor(h / 24)) });
}

// The property's last update to the platforms: "3 min ago, accepted",
// "40 min ago, refused", or "Not live yet".
export function lastUpdate(
  p: { live: boolean; syncedAt: string | null; failedAt: string | null },
  now: Date,
  t: OpsPropsDict,
): string {
  if (p.failedAt && (!p.syncedAt || p.failedAt >= p.syncedAt)) return fill(t.refused, { t: agoText(p.failedAt, now, t) });
  if (!p.live) return t.notLiveYet;
  if (p.syncedAt) return fill(t.accepted, { t: agoText(p.syncedAt, now, t) });
  return t.notLiveYet;
}

export type OpsProperty = {
  id: string;
  name: string;
  accountId: string;
  account: string;
  owner: string;
  mobile: string;
  city: string;
  address: string;
  checkIn: string;
  checkOut: string;
  hostel: boolean;
  live: boolean;
  attention: boolean;
  size: string;
  units: number;
  update: string;
  platforms: { name: string; color: string; initial: string; state: PlatState }[];
  unitList: { name: string; kind: string; size: string; qty: number; price: string; match: string; bad: boolean }[];
};

export type Seg = "all" | "apt" | "hostel";

const squash = (s: string) => s.toLowerCase().replace(/\s/g, "");

export function matches(p: Pick<OpsProperty, "name" | "account" | "owner" | "mobile">, q: string): boolean {
  const needle = squash(q);
  if (!needle) return true;
  const local = p.mobile.startsWith("+20") ? "0" + p.mobile.slice(3) : "";
  return squash(p.name + p.account + p.owner + p.mobile + local).includes(needle);
}

export function shownWith(list: OpsProperty[], f: { q: string; seg: Seg; issues: boolean }): OpsProperty[] {
  return list.filter((p) => (f.seg === "all" || (f.seg === "hostel") === p.hostel) && (!f.issues || p.attention) && matches(p, f.q));
}

export function kpis(list: OpsProperty[]) {
  return {
    accounts: new Set(list.map((p) => p.accountId)).size,
    properties: list.length,
    units: list.reduce((a, p) => a + p.units, 0),
    attention: list.filter((p) => p.attention).length,
  };
}

export const dictFor = (lang: OpsPropsLang) => OPS_PROPS_DICTS[lang];
