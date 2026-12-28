// Reads and changes behind the broker Home page (Claude Design App_Home,
// v94): the set-up checklist facts, the three checks before going live,
// going live platform by platform, the optional test booking, the free
// set-up call, and the daily dashboard once live. Everything is scoped to one
// broker company.

import { V110_DICTS } from "./v110-i18n";
import { aptName, aptNamesOf } from "./unit-names";
import { prisma } from "./db";
import { getSiteSettings, DEFAULT_SETTINGS } from "./site-settings";
import { whatsappDisplay, type SiteSettings } from "./trial-plans-rules";
import { channexConfigured } from "./channex";
import { isPropertyLevel, platformById, initials } from "./channel-catalog";
import { calendarToday, calendarAri } from "./calendar-data";
import { queueAvailability } from "./ari-queue";
import { startLink } from "./channel-data";
import { cancelDirect, createDirect } from "./booking-data";
import { doubleBooked, validMobile, type Slot } from "./booking-rules";
import { OPS_TIME_ZONE } from "./dates";
import { HOME_DICTS, type HomeLang } from "./home-i18n";
import {
  activity,
  addDays,
  ago,
  barColor,
  callDays,
  canGoLive,
  checks,
  dayChip,
  daysBetween,
  doneCount,
  dowLabel,
  fill,
  isMorning,
  longDate,
  money,
  nightRange,
  num,
  outlook,
  shortDate,
  stages,
  testNight,
  todayNumbers,
  trialDaysLeft,
  weekdayOf,
  type PlatformFact,
  type SetupFacts,
  type StayRow,
} from "./home-rules";

const IMPORTABLE = ["abb", "bdc", "exp"];
const DIRECT = "direct";

type Plan = { id: string; en: string; ar: string };

// ---------------------------------------------------------------------------
// What the page shows (all text already in the reader's language)

export type Tile = { name: string; ini: string; color: string };
export type StageView = {
  n: number;
  key: string;
  title: string;
  desc: string;
  status: "done" | "current" | "waiting" | "todo";
  items: { t: string; ok: boolean }[];
  prog: number | null;
  act: { label: string; href?: string; go?: "check" } | null;
  act2: { label: string; href: string } | null;
};
export type CheckView = { key: "matched" | "priced" | "bookings"; t: string; sub: string; ok: boolean; fix: boolean; conf: boolean };
export type Row = { id: string; guest: string; tile: Tile; unit: string; time: string; pay: "paid" | "unpaid" | null };

export type HomeData = {
  lang: HomeLang;
  hostel: boolean;
  greet: string;
  today: string;
  trial: string | null;
  // Choose your plan dialog (v96): the trial's plan and last day.
  planName: string;
  planEnd: string;
  live: boolean;
  hidden: boolean;
  stages: StageView[];
  done: number;
  checks: CheckView[];
  canGoLive: boolean;
  goLivePlatforms: { id: string; name: string }[];
  whatsapp: string;
  callDays: { iso: string; label: string }[];
  // Live dashboard
  first10: string | null;
  tiles: { k: string; v: string }[];
  arrivals: Row[];
  departures: Row[];
  acts: { k: string; v: number; color: string }[];
  kpis: { k: string; v: string }[];
  bars: { v: number; label: string; color: string; today: boolean }[];
  sync: { tile: Tile; st: string }[];
};

function tileOf(platform: string, lang: HomeLang): Tile {
  if (platform === DIRECT) return { name: HOME_DICTS[lang].direct, ini: lang === "ar" ? "م" : "D", color: "#54821C" };
  const p = platformById(platform);
  if (!p) return { name: platform || "?", ini: (platform || "?").charAt(0).toUpperCase(), color: "#4B5563" };
  return { name: p.name, ini: initials(p.name), color: p.color };
}

function cairoHour(now: Date): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: OPS_TIME_ZONE, hour: "2-digit", hourCycle: "h23" }).format(now));
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const n = (v: unknown) => Number(v ?? 0) || 0;

function nightlyOf(raw: unknown): { d: string; p: number }[] {
  return Array.isArray(raw) ? raw.filter((x) => x && typeof x.d === "string").map((x) => ({ d: x.d as string, p: Number(x.p) || 0 })) : [];
}

// ---------------------------------------------------------------------------
// Facts

async function gather(brokerId: string, today: string) {
  const [broker, properties, accounts, connections, links, liveLinks] = await Promise.all([
    prisma.broker.findUniqueOrThrow({ where: { id: brokerId } }),
    prisma.property.findMany({
      where: { brokerId, archivedAt: null },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        status: true,
        channexId: true,
        cityId: true,
        address: true,
        stepsDone: true,
        checkInTime: true,
        checkOutTime: true,
        unitTypes: { select: { id: true, name: true, kind: true, capacity: true, count: true, unitNames: true, channexId: true, rates: { where: { parentId: null }, select: { price: true }, take: 1 } } },
      },
    }),
    prisma.channelAccount.findMany({ where: { brokerId, state: { not: null } }, select: { platform: true, state: true } }),
    prisma.channelConnection.findMany({ where: { brokerId }, select: { platform: true, propertyId: true, state: true } }),
    prisma.channelLink.findMany({
      where: { confirmed: true, unitType: { property: { brokerId, archivedAt: null } } },
      select: { id: true, unitTypeId: true, platform: true, syncOn: true },
    }),
    prisma.channelLink.findMany({
      where: { syncOn: true, unitType: { property: { brokerId } } },
      orderBy: { updatedAt: "asc" },
      select: { updatedAt: true },
      take: 1,
    }),
  ]);

  const types = properties.flatMap((p) => p.unitTypes.map((u) => ({ ...u, propertyId: p.id, published: p.status !== "DRAFT" && !!p.channexId })));
  const typeIds = types.map((t) => t.id);
  const until = addDays(today, 500);
  const overrides = typeIds.length
    ? await prisma.calendarDay.findMany({
        where: { unitTypeId: { in: typeIds }, date: { gte: new Date(today), lt: new Date(until) } },
        select: { unitTypeId: true, date: true, price: true, unitsOpen: true, stopSell: true, blockReason: true },
      })
    : [];

  // Platforms: connected or waiting, account-level or property by property.
  const plat = new Map<string, PlatformFact>();
  const note = (id: string, state: string | null) => {
    if (state !== "CONNECTED" && state !== "WAITING") return;
    const p = platformById(id);
    if (!p) return;
    const prev = plat.get(id);
    const s = state === "CONNECTED" ? "connected" : "waiting";
    if (!prev || (prev.state === "connected" && s === "waiting")) plat.set(id, { id, name: p.name, state: s });
  };
  accounts.forEach((a) => note(a.platform, a.state));
  connections.forEach((c) => note(c.platform, c.state));

  // Matching: every unit type on every connected platform (property-level
  // platforms only for the properties connected there).
  const linked = new Set(links.map((l) => `${l.unitTypeId}|${l.platform}`));
  const connectedProps = new Map<string, Set<string>>();
  for (const c of connections) if (c.state === "CONNECTED") (connectedProps.get(c.platform) ?? connectedProps.set(c.platform, new Set()).get(c.platform)!).add(c.propertyId);
  let unmatched = 0;
  let matched = 0;
  for (const t of types) {
    let ok = true;
    let any = false;
    for (const p of plat.values()) {
      if (p.state !== "connected") continue;
      const cat = platformById(p.id)!;
      if (isPropertyLevel(cat) && !connectedProps.get(p.id)?.has(t.propertyId)) continue;
      any = true;
      if (!linked.has(`${t.id}|${p.id}`) || !t.published) ok = false;
    }
    if (any && ok) matched++;
    else if (any) unmatched++;
  }

  // Prices: nights with a price (or closed) for every unit type.
  const ov = new Map(overrides.map((o) => [`${o.unitTypeId}|${iso(o.date)}`, o]));
  let covered = 0;
  const unpriced: string[] = [];
  let weekend = false;
  for (let i = 0; i < 500; i++) {
    const d = addDays(today, i);
    let all = true;
    for (const t of types) {
      const o = ov.get(`${t.id}|${d}`);
      const closed = !!o && (o.stopSell === true || !!o.blockReason || o.unitsOpen === 0);
      const price = o?.price != null ? n(o.price) : n(t.rates[0]?.price);
      if (price <= 0 && !closed) all = false;
      if (i < 90 && o?.price != null && n(o.price) > 0 && [4, 5].includes(weekdayOf(d))) weekend = true;
    }
    if (!types.length) all = false;
    if (i < 90 && all) covered++;
    if (!all && types.length) unpriced.push(d);
  }

  const upcoming = await prisma.channelBooking.findMany({
    where: { brokerId, status: { not: "cancelled" }, departure: { gt: new Date(today) } },
    select: { id: true, platform: true, unitTypeId: true, propertyId: true, apt: true, arrival: true, departure: true, splitAt: true, splitApt: true },
  });
  const imported = upcoming.filter((b) => IMPORTABLE.includes(b.platform));
  const hostel = broker.propertyKind === "hostel";

  const liveSince = broker.liveAt ?? liveLinks[0]?.updatedAt ?? null;
  const live = !!liveSince;
  const liveDay = liveSince ? daysBetween(calendarToday(liveSince), today) + 1 : 0;
  // Step 1 follows the company's most complete property.
  const first = [...properties].sort((a, b) => b.stepsDone - a.stepsDone)[0];

  const facts: SetupFacts = {
    hostel,
    hasProperty: !!first,
    hasCity: !!(first?.cityId || broker.mainCityId || broker.signupCity),
    hasAddress: !!first?.address.trim(),
    hasTimes: (first?.stepsDone ?? 0) >= 5,
    unitTypes: types.length,
    unitsDetailed: properties.some((p) => p.stepsDone >= 7),
    basePrice: types.length > 0 && types.every((t) => n(t.rates[0]?.price) > 0),
    weekendPrices: weekend,
    coveredDays: covered,
    platforms: [...plat.values()],
    unmatched,
    matched,
    unpricedNights: unpriced.length,
    // Design v110: every account finishes "Bookings you already have" before
    // going live.
    bookingsOk: !!broker.bookingsConfirmedAt,
    live,
    liveDay,
  };

  return { broker, properties, first, types, links, facts, unpriced, imported, upcoming, liveSince, plat };
}

// ---------------------------------------------------------------------------
// The page

export type SetupInput = {
  facts: SetupFacts;
  broker: { companyName: string; planId: string | null; trialEndsAt: Date | null; homeChecklistHidden: boolean };
  firstPropertyId: string | null;
  unpriced: string[];
  // The platform of each upcoming booking already in Omnirent from a
  // platform that can import them.
  imported: string[];
  // Connected platforms with matched units not syncing yet.
  goLive: string[];
  // Plans, trial plans and WhatsApp number from Settings › Trial and plans.
  site?: Pick<SiteSettings, "plans" | "trialPlan" | "hostelTrialPlan" | "whatsappCountry" | "whatsappNumber">;
};

// only: the properties a team member was given (null = all of them).
export async function loadHome(brokerId: string, userName: string, lang: HomeLang, now = new Date(), only: string[] | null = null): Promise<HomeData> {
  const today = calendarToday(now);
  const g = await gather(brokerId, today);
  await rememberStep(g, now);
  const base = setupView(
    {
      facts: g.facts,
      broker: g.broker,
      firstPropertyId: g.first?.id ?? null,
      unpriced: g.unpriced,
      imported: g.imported.map((b) => b.platform),
      goLive: [...new Set(g.links.filter((l) => !l.syncOn && g.plat.get(l.platform)?.state === "connected").map((l) => l.platform))],
      site: await getSiteSettings(),
    },
    userName,
    lang,
    now,
  );
  if (!g.facts.live) return base;
  return { ...base, ...(await dashboard(brokerId, g, today, lang, now, only)) };
}

// ---------------------------------------------------------------------------
// Ops › Onboarding (v96): which of the six steps the account is on, and
// since when. The step is stored whenever Home or the Onboarding page looks
// at the account, so Ops can see accounts stuck on one step for days.

export type SetupSnapshot = { step: number; waiting: string | null; liveSince: Date | null; stepSince: Date; units: number };

function stepOf(facts: SetupFacts): { step: number; waiting: string | null } {
  const list = stages(facts);
  const i = list.findIndex((st) => st.status !== "done");
  const step = Math.max(0, Math.min(4, i === -1 ? 4 : i));
  const waiting = list[step]?.status === "waiting" ? (facts.platforms.find((p) => p.state === "waiting")?.name ?? null) : null;
  return { step, waiting };
}

async function rememberStep(g: Awaited<ReturnType<typeof gather>>, now: Date): Promise<SetupSnapshot> {
  const { step, waiting } = stepOf(g.facts);
  let since = g.broker.setupStepSince ?? g.broker.createdAt;
  if (g.broker.setupStep !== step || g.broker.setupWaiting !== !!waiting || !g.broker.setupStepSince) {
    since = g.broker.setupStep === null ? g.broker.createdAt : now;
    await prisma.broker.update({ where: { id: g.broker.id }, data: { setupStep: step, setupWaiting: !!waiting, setupStepSince: since } });
  }
  const units = g.types.reduce((sum, t) => sum + (t.count ?? 0), 0);
  return { step, waiting, liveSince: g.liveSince, stepSince: since, units };
}

export async function setupSnapshot(brokerId: string, now = new Date()): Promise<SetupSnapshot> {
  return rememberStep(await gather(brokerId, calendarToday(now)), now);
}

// Everything Home shows before going live, from the facts. No database here.
export function setupView(s: SetupInput, userName: string, lang: HomeLang, now: Date): HomeData {
  const t = HOME_DICTS[lang];
  const today = calendarToday(now);
  const { broker, facts } = s;
  const hostel = facts.hostel;

  // Trial banner (owners who signed up themselves).
  const site = s.site ?? DEFAULT_SETTINGS;
  const plans: Plan[] = site.plans;
  const plan = plans.find((p) => p.id === broker.planId) ?? plans.find((p) => p.id === (hostel ? site.hostelTrialPlan : site.trialPlan));
  const left = trialDaysLeft(broker.trialEndsAt, now);
  const end = broker.trialEndsAt ? shortDate(calendarToday(broker.trialEndsAt), lang) : "";
  const trial = left !== null && plan ? fill(t.trial, { d: num(left), end, p: plan[lang] }) : null;

  // The six steps.
  const list = stages(facts);
  const connected = facts.platforms.filter((p) => p.state === "connected");
  const waiting = facts.platforms.find((p) => p.state === "waiting");
  const firstName = connected[0]?.name ?? (hostel ? "Hostelworld" : "Airbnb");
  const itemText = (stage: string, key: string): string => {
    if (stage === "units") return hostel ? t[`s2h${key}` as "s2ha"] : t[`s2${key}` as "s2a"];
    if (stage === "prices") {
      if (key === "s3a") return hostel ? t.s3ha : t.s3a;
      if (key === "days") return facts.coveredDays >= 90 ? t.s3full : fill(t.s3part, { n: num(facts.coveredDays) });
    }
    if (stage === "platforms") {
      if (key === "first") return fill(hostel ? t.s4ha : t.s4a, { p: firstName });
      if (key === "wait") return fill(t.s4wait, { p: waiting?.name ?? "Booking.com" });
      if (key === "second") return t.s4b;
      if (key === "matched") return hostel ? t.s4hc : t.s4c;
    }
    return t[key as keyof typeof t] as string;
  };
  const propHref = s.firstPropertyId ? `/broker/properties/${s.firstPropertyId}` : "/broker/properties/new";
  const meta: Record<string, Pick<StageView, "title" | "desc" | "act" | "act2">> = {
    property: { title: t.s1, desc: t.s1d, act: { label: t.s1act, href: propHref }, act2: null },
    units: hostel
      ? { title: t.s2h, desc: t.s2hd, act: { label: t.s2hact, href: s.firstPropertyId ? `/broker/properties/${s.firstPropertyId}/rooms` : "/broker/properties/new" }, act2: null }
      : { title: t.s2, desc: t.s2d, act: { label: t.s2act, href: "/broker/channels" }, act2: { label: t.s2act2, href: "/broker/properties/new" } },
    prices: { title: hostel ? t.s3h : t.s3, desc: hostel ? t.s3hd : t.s3d, act: { label: t.s3act, href: "/broker/calendar" }, act2: null },
    platforms: { title: t.s4, desc: t.s4d, act: { label: t.s4act, href: "/broker/channels" }, act2: null },
    check: { title: t.s5, desc: t.s5d, act: { label: t.s5act, go: "check" }, act2: null },
    live: { title: t.s6, desc: t.s6d, act: null, act2: null },
  };
  const stageViews: StageView[] = list.map((s, i) => ({
    n: i + 1,
    key: s.key,
    ...meta[s.key],
    status: s.status,
    items: s.items.map((x) => ({ t: itemText(s.key, x.key), ok: x.ok })),
    prog: s.key === "prices" && facts.basePrice && facts.coveredDays < 90 ? facts.coveredDays / 90 : null,
  }));

  // The three checks.
  const c = checks(facts);
  const names = (ids: string[]) => {
    const n2 = ids.map((id) => platformById(id)?.name ?? id);
    if (n2.length <= 1) return n2[0] ?? "";
    return n2.slice(0, -1).join(", ") + (lang === "ar" ? " و" : " and ") + n2[n2.length - 1];
  };
  const range = nightRange(s.unpriced);
  const importFrom = connected.map((p) => p.id).filter((id) => IMPORTABLE.includes(id));
  const checkViews: CheckView[] = [
    {
      key: "matched",
      t: t.c1,
      sub: !connected.length ? t.c1none : c.matched ? fill(t.c1ok, { n: num(facts.matched), p: names(connected.map((p) => p.id)) }) : fill(t.c1no, { n: num(facts.unmatched) }),
      ok: c.matched,
      fix: false,
      conf: false,
    },
    {
      key: "priced",
      t: t.c2,
      sub: c.priced
        ? fill(t.c2ok, { d: shortDate(addDays(today, 499), lang) })
        : range
          ? fill(t.c2no, { n: num(range.n), a: shortDate(range.from, lang), b: shortDate(range.to, lang) })
          : fill(t.c2no, { n: 0, a: "", b: "" }),
      ok: c.priced,
      fix: !c.priced,
      conf: false,
    },
    hostel
      ? {
          key: "bookings",
          t: t.c3,
          sub: c.bookings ? fill(t.c3hostelOk, { n: num(s.imported.filter((p) => p === "bdc").length) }) : V110_DICTS[lang].imp.homeDesc,
          ok: c.bookings,
          fix: false,
          conf: !c.bookings,
        }
      : {
          key: "bookings",
          t: t.c3,
          sub: c.bookings ? fill(t.c3ok, { n: num(s.imported.length), p: names(importFrom.length ? importFrom : ["abb", "bdc"]) }) : V110_DICTS[lang].imp.homeDesc,
          ok: c.bookings,
          fix: false,
          conf: !c.bookings,
        },
  ];

  const goLivePlatforms = s.goLive.map((id) => ({ id, name: platformById(id)?.name ?? id }));

  return {
    lang,
    hostel,
    greet: fill(isMorning(cairoHour(now)) ? t.greetMorning : t.greetEvening, { n: userName.trim().split(/\s+/)[0] ?? "" }),
    today: `${longDate(today, lang)} · ${broker.companyName}`,
    trial,
    planName: plan ? plan[lang] : "",
    planEnd: end,
    live: facts.live,
    hidden: broker.homeChecklistHidden,
    stages: stageViews,
    done: doneCount(list),
    checks: checkViews,
    canGoLive: canGoLive(facts),
    goLivePlatforms,
    whatsapp: whatsappDisplay(site),
    callDays: callDays(today).map((d) => ({ iso: d, label: dayChip(d, lang) })),
    first10: null as string | null,
    tiles: [] as HomeData["tiles"],
    arrivals: [] as Row[],
    departures: [] as Row[],
    acts: [] as HomeData["acts"],
    kpis: [] as HomeData["kpis"],
    bars: [] as HomeData["bars"],
    sync: [] as HomeData["sync"],
  };
}

async function dashboard(brokerId: string, g: Awaited<ReturnType<typeof gather>>, today: string, lang: HomeLang, now: Date, only: string[] | null = null) {
  const t = HOME_DICTS[lang];
  const hostel = g.facts.hostel;
  const last = addDays(today, 14);
  const [rows, openRequests, lastChange] = await Promise.all([
    prisma.channelBooking.findMany({
      where: {
        brokerId,
        ...(only ? { propertyId: { in: only } } : {}),
        OR: [
          { arrival: { lt: new Date(last) }, departure: { gte: new Date(today) } },
          { bookedAt: { gte: new Date(Date.now() - 2 * 86_400_000) } },
          { cancelledAt: { gte: new Date(Date.now() - 2 * 86_400_000) } },
        ],
      },
      include: { payments: { select: { kind: true, amount: true } } },
    }),
    hostel ? Promise.resolve(0) : prisma.bookingRequest.count({ where: { brokerId, status: "open", expiresAt: { gt: now }, ...(only ? { propertyId: { in: only } } : {}) } }),
    prisma.calendarChange.findFirst({ where: { brokerId, status: "LIVE", sentAt: { not: null } }, orderBy: { sentAt: "desc" }, select: { sentAt: true } }),
  ]);

  const typeOf = new Map(g.types.map((x) => [x.id, x]));
  const propOf = new Map(g.properties.map((p) => [p.id, p]));
  const stays: StayRow[] = rows.map((b) => ({
    id: b.id,
    arrival: iso(b.arrival),
    departure: iso(b.departure),
    cancelled: b.status === "cancelled",
    rooms: b.rooms,
    guests: b.adults + b.children,
    nightly: b.status === "cancelled" ? [] : nightlyOf(b.nightly),
    bookedAt: calendarToday(b.bookedAt),
    cancelledAt: b.cancelledAt ? calendarToday(b.cancelledAt) : null,
  }));
  const nums = todayNumbers(stays, today);
  const acts = activity(stays, today);
  const totalUnits = g.types.filter((x) => x.published).reduce((s, x) => s + Math.max(1, x.count), 0);
  const look = outlook(stays, totalUnits, today);

  const slots: Slot[] = g.upcoming.map((b) => ({
    id: b.id,
    unitTypeId: b.unitTypeId,
    apt: b.apt,
    arrival: iso(b.arrival),
    departure: iso(b.departure),
    cancelled: false,
    propertyId: b.propertyId,
    splitAt: b.splitAt ? iso(b.splitAt) : null,
    splitApt: b.splitApt,
  }));
  const doubles = Math.ceil(doubleBooked(slots, today).size / 2);

  const row = (b: (typeof rows)[number], kind: "arr" | "dep"): Row => {
    const ut = b.unitTypeId ? typeOf.get(b.unitTypeId) : undefined;
    const prop = b.propertyId ? propOf.get(b.propertyId) : undefined;
    const paid = b.payments.reduce((s, p) => s + (p.kind === "refund" ? -n(p.amount) : n(p.amount)), 0);
    return {
      id: b.id,
      guest: b.guest || "—",
      tile: tileOf(b.platform, lang),
      unit: ut ? (ut.count > 1 ? `${ut.name} · ${aptName(aptNamesOf(ut.unitNames, ut), b.apt, (n) => fill(t.aptN, { n }))}` : ut.name) : "",
      time: kind === "arr" ? b.arrivalTime || prop?.checkInTime || "" : prop?.checkOutTime || "",
      pay: kind === "dep" ? null : b.collect === "ota" || paid >= n(b.total) - 0.001 ? "paid" : "unpaid",
    };
  };
  const live = rows.filter((b) => b.status !== "cancelled");
  const arrivals = live.filter((b) => iso(b.arrival) === today).map((b) => row(b, "arr"));
  const departures = live.filter((b) => iso(b.departure) === today).map((b) => row(b, "dep"));

  const since = g.liveSince ? calendarToday(g.liveSince) : today;
  const first10 = g.facts.liveDay >= 1 && g.facts.liveDay <= 10 ? fill(t.first10, { since: shortDate(since, lang), d: num(g.facts.liveDay), d9: shortDate(addDays(since, 8), lang) }) : null;

  const lastSent = lastChange?.sentAt && (!g.broker.liveAt || lastChange.sentAt > g.broker.liveAt) ? lastChange.sentAt : (g.liveSince ?? now);
  const a = ago(lastSent, now);
  const st = fill(t.syncAccepted, { t: a.k === "justNow" ? t.justNow : fill(t[a.k], { n: num(a.n) }) });
  const syncing = [...new Set(g.links.filter((l) => l.syncOn).map((l) => l.platform))];

  return {
    first10,
    tiles: hostel
      ? [
          { k: t.arriving, v: num(nums.arriving) },
          { k: t.departing, v: num(nums.departing) },
          { k: t.staying, v: num(nums.staying) },
          { k: t.bedsTonight, v: fill(t.bedsOf, { a: num(nums.unitsTonight), b: num(totalUnits) }) },
        ]
      : [
          { k: t.arriving, v: num(nums.arriving) },
          { k: t.departing, v: num(nums.departing) },
          { k: t.staying, v: num(nums.staying) },
          { k: t.inHouse, v: num(nums.inHouse) },
        ],
    arrivals,
    departures,
    acts: [
      { k: t.actNew, v: acts.newBookings, color: "#111827" },
      { k: t.actCancel, v: acts.cancellations, color: "#111827" },
      { k: t.actDouble, v: doubles, color: "#B91C1C" },
      ...(hostel ? [] : [{ k: t.actRequests, v: openRequests, color: "#1D4ED8" }]),
    ],
    kpis: [
      { k: t.kOcc, v: `${num(look.avgOcc)}%` },
      { k: t.kRevenue, v: money(look.revenue, lang) },
      { k: hostel ? t.kAvgBed : t.kAvg, v: money(look.avgPrice, lang) },
      { k: hostel ? t.kBedNights : t.kNights, v: num(look.nights) },
    ],
    bars: look.dates.map((d, i) => ({ v: look.occ[i], label: dowLabel(d, lang), color: barColor(look.occ[i]), today: i === 0 })),
    sync: [...syncing, DIRECT].map((p) => ({ tile: tileOf(p, lang), st })),
  };
}

// ---------------------------------------------------------------------------
// Changes

export async function setChecklistHidden(brokerId: string, hidden: boolean) {
  await prisma.broker.update({ where: { id: brokerId }, data: { homeChecklistHidden: hidden } });
}

export async function confirmHostelBookings(brokerId: string) {
  await prisma.broker.update({ where: { id: brokerId }, data: { bookingsConfirmedAt: new Date() } });
}

export async function bookCall(brokerId: string, user: { id: string; name: string }, c: { day: string; time: string; lang: HomeLang }) {
  await prisma.$transaction([
    prisma.setupCall.updateMany({ where: { brokerId, status: { in: ["booked", "missed"] } }, data: { status: "replaced" } }),
    prisma.setupCall.create({ data: { brokerId, day: new Date(c.day), time: c.time, lang: c.lang, bookedById: user.id, bookedByName: user.name.slice(0, 120) } }),
    // For the timeline in Ops › Onboarding (Claude Design OpsOnbCalls).
    prisma.onboardingNote.create({ data: { brokerId, kind: "call", data: { kind: "call", out: "booked", day: c.day, time: c.time }, byName: user.name.slice(0, 120) } }),
  ]);
}

// Go live, step one: the checks must pass now (they are read again here,
// never taken from the browser). Marks the company live and returns the
// platforms to send to.
export async function startGoLive(brokerId: string): Promise<{ ok: true; platforms: string[] } | { ok: false }> {
  const today = calendarToday();
  const g = await gather(brokerId, today);
  if (!canGoLive(g.facts)) return { ok: false };
  const platforms = [...new Set(g.links.filter((l) => !l.syncOn && g.plat.get(l.platform)?.state === "connected").map((l) => l.platform))];
  if (!platforms.length) return { ok: false };
  await prisma.broker.update({ where: { id: brokerId }, data: { liveAt: new Date() } });
  return { ok: true, platforms };
}

// Go live, step two, once per platform: syncing starts for every matched
// unit (the same as turning it on in Channels), which sends 500 days of
// prices and availability and asks the platform for its upcoming bookings.
export async function goLivePlatform(brokerId: string, platform: string): Promise<boolean> {
  const broker = await prisma.broker.findUnique({ where: { id: brokerId }, select: { liveAt: true } });
  if (!broker?.liveAt) return false;
  const links = await prisma.channelLink.findMany({
    where: { platform, confirmed: true, syncOn: false, unitType: { property: { brokerId, archivedAt: null } } },
    select: { id: true },
  });
  let ok = links.length > 0;
  for (const l of links) {
    const out = await startLink(brokerId, l.id).catch(() => null);
    if (!out?.ok) ok = false;
  }
  return ok;
}

// Go live, last step: when nothing went through, the company isn't live.
export async function finishGoLive(brokerId: string): Promise<boolean> {
  const syncing = await prisma.channelLink.count({ where: { syncOn: true, unitType: { property: { brokerId } } } });
  if (!syncing) await prisma.broker.update({ where: { id: brokerId }, data: { liveAt: null } });
  return syncing > 0;
}

// The optional test booking: a one-night direct booking six months ahead on
// the first published unit, sent to the platforms, then cancelled.
export async function createTestBooking(brokerId: string, user: { name: string; mobile: string }, lang: HomeLang): Promise<{ id: string; platforms: string[]; accepted: boolean } | null> {
  const today = calendarToday();
  const live = await prisma.channelLink.findMany({
    where: { syncOn: true, unitType: { property: { brokerId, archivedAt: null, channexId: { not: null } } } },
    select: { platform: true, unitType: { select: { id: true, propertyId: true, adults: true } } },
  });
  if (!live.length) return null;
  const unit = live[0].unitType;
  const platforms = [...new Set(live.filter((l) => l.unitType.propertyId === unit.propertyId).map((l) => l.platform))];
  const phone = validMobile(user.mobile) ? user.mobile : "+201000000000";
  for (let shift = 0; shift < 14; shift++) {
    const night = testNight(addDays(today, shift));
    const made = await createDirect(brokerId, user.name, {
      unitTypeId: unit.id,
      arrival: night.arrival,
      departure: night.departure,
      adults: 1,
      children: 0,
      guestMode: "new",
      guestId: "",
      guestName: HOME_DICTS[lang].testGuest,
      guestPhone: phone,
      rate: null,
      deposit: 0,
      source: "other",
      status: "conf",
      depositMethod: "cash",
      note: HOME_DICTS[lang].testGuest,
    });
    if (!made.ok) {
      if (made.errors.some((e) => e.field === "dates" && e.code === "taken")) continue;
      return null;
    }
    let accepted = false;
    if (channexConfigured()) {
      try {
        const ari = await calendarAri(unit.propertyId, night.arrival, night.departure);
        accepted = await queueAvailability(brokerId, unit.propertyId, ari.availability);
      } catch {
        accepted = false;
      }
    }
    return { id: made.id, platforms, accepted };
  }
  return null;
}

export async function cancelTestBooking(brokerId: string, byName: string, id: string): Promise<boolean> {
  // Only the test booking made from Home in the last hour, never a real one.
  const b = await prisma.channelBooking.findFirst({
    where: {
      id,
      brokerId,
      platform: DIRECT,
      status: { not: "cancelled" },
      teamNote: { in: [HOME_DICTS.ar.testGuest, HOME_DICTS.en.testGuest] },
      bookedAt: { gte: new Date(Date.now() - 3_600_000) },
    },
    select: { id: true },
  });
  if (!b) return false;
  const r = await cancelDirect(brokerId, byName, id, 0, "cash");
  return r.ok;
}

