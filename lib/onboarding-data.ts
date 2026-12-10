// Reads and changes behind Ops › Onboarding (Claude Design Ops_Onboarding,
// v96): the new accounts with their set-up step, trial, check-ins and
// timeline, and the check-in, offline payment, trial extension and team
// owner changes. Customers pay offline for now; nothing here charges anyone.

import { prisma } from "./db";
import { getSiteSettings } from "./site-settings";
import { calendarToday } from "./calendar-data";
import { setupSnapshot, type SetupSnapshot } from "./home-data";
import { ONBOARDING_DICTS, type OnboardingLang } from "./onboarding-i18n";
import {
  addDays,
  extendedTrialEnd,
  info,
  localMobile,
  noteText,
  onPage,
  paidPeriod,
  toCents,
  type Account,
  type Checkin,
  type NoteData,
  type PaymentInput,
} from "./onboarding-rules";

// Every plan, hidden ones too (customers already on a hidden plan stay on
// it), as Ops set them in Settings › Trial and plans.
export async function onboardingPlans() {
  return (await getSiteSettings()).plans;
}

const iso = (d: Date) => calendarToday(d);
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const checkin = (v: string | null): Checkin | null => (v === "done" || v === "missed" ? v : null);

// Accounts on a trial: owners who signed up themselves (Ops-invited brokers
// have no trial and don't show here).
const onTrial = { trialEndsAt: { not: null }, status: "ACTIVE" } as const;

export type Owner = { id: string; name: string };
export type NoteView = { d: string; t: string };
export type AccountView = Account & { plan: string; notes: NoteView[]; noteCount: number };

export async function loadOnboarding(lang: OnboardingLang, now = new Date()) {
  const site = await getSiteSettings();
  const PLANS = site.plans;
  const planName = (id: string) => PLANS.find((p) => p.id === id)?.[lang] ?? id;
  const today = calendarToday(now);
  const t = ONBOARDING_DICTS[lang];
  const brokers = await prisma.broker.findMany({
    where: onTrial,
    orderBy: { createdAt: "desc" },
    include: {
      mainCity: true,
      users: { orderBy: { createdAt: "asc" }, take: 1 },
      onboardingNotes: { orderBy: { createdAt: "asc" } },
    },
  });

  // Live for more than 10 days and paid well ahead: not on the page, so
  // skip the set-up facts.
  const shown = brokers.filter(
    (b) => !(b.liveAt && iso(b.liveAt) < addDays(today, -11) && b.paidUntil && day(b.paidUntil)! > addDays(today, 3)),
  );
  // Each account's set-up facts take a few queries; read 5 accounts at a
  // time instead of one after another, so the page stays quick as it grows.
  const snaps: SetupSnapshot[] = [];
  for (let i = 0; i < shown.length; i += 5) {
    snaps.push(...(await Promise.all(shown.slice(i, i + 5).map((b) => setupSnapshot(b.id, now)))));
  }

  const accounts: AccountView[] = [];
  for (const [k, b] of shown.entries()) {
    const snap = snaps[k];
    const user = b.users[0];
    const hostel = b.propertyKind === "hostel";
    const a: AccountView = {
      id: b.id,
      name: b.companyName,
      owner: user?.name ?? "",
      mobile: user ? localMobile(user.mobile) : "",
      hostel,
      city: b.mainCity ? (lang === "ar" ? b.mainCity.nameAr : b.mainCity.nameEn) : (b.signupCity ?? ""),
      units: snap.units || b.approxUnits || 0,
      signed: iso(b.createdAt),
      step: snap.step,
      stepSince: iso(snap.stepSince),
      waiting: snap.waiting,
      trialEnd: b.trialEndsAt ? iso(b.trialEndsAt) : null,
      live: snap.liveSince ? iso(snap.liveSince) : null,
      paidUntil: day(b.paidUntil),
      c2: checkin(b.checkinDay2),
      c9: checkin(b.checkinDay9),
      ownerId: b.opsOwnerId,
      plan: b.planId && PLANS.some((p) => p.id === b.planId) ? b.planId : hostel ? site.hostelTrialPlan : site.trialPlan,
      notes: b.onboardingNotes.map((n) => ({ d: iso(n.createdAt), t: noteText(n.data as NoteData, lang, planName) })),
      noteCount: b.onboardingNotes.length,
    };
    if (onPage(a, info(a, today, t))) accounts.push(a);
  }

  const owners: Owner[] = (
    await prisma.user.findMany({
      where: { status: "ACTIVE", role: { modules: { some: { module: { key: "onboarding" } } } } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    })
  ).map((u) => ({ id: u.id, name: u.name }));
  // Someone who no longer has access still shows as the owner of their accounts.
  for (const b of brokers) {
    if (b.opsOwnerId && !owners.some((o) => o.id === b.opsOwnerId)) {
      const u = await prisma.user.findUnique({ where: { id: b.opsOwnerId }, select: { id: true, name: true } });
      if (u) owners.push(u);
    }
  }

  return { today, accounts, owners, plans: PLANS.map((p) => ({ id: p.id, name: p[lang] })) };
}

// The badge on the sidebar: accounts needing action, from what was stored
// the last time Home or this page looked at them (cheap, no set-up facts).
export async function needsActionCount(now = new Date()): Promise<number> {
  const today = calendarToday(now);
  const t = ONBOARDING_DICTS.en;
  const brokers = await prisma.broker.findMany({
    where: onTrial,
    select: {
      id: true,
      createdAt: true,
      trialEndsAt: true,
      liveAt: true,
      paidUntil: true,
      checkinDay2: true,
      checkinDay9: true,
      setupStep: true,
      setupStepSince: true,
      setupWaiting: true,
    },
  });
  let n = 0;
  for (const b of brokers) {
    const a: Account = {
      id: b.id,
      name: "",
      owner: "",
      mobile: "",
      hostel: false,
      city: "",
      units: 0,
      signed: iso(b.createdAt),
      step: Math.max(0, Math.min(4, b.setupStep ?? 0)),
      stepSince: iso(b.setupStepSince ?? b.createdAt),
      waiting: b.setupWaiting ? "-" : null,
      trialEnd: b.trialEndsAt ? iso(b.trialEndsAt) : null,
      live: b.liveAt ? iso(b.liveAt) : null,
      paidUntil: day(b.paidUntil),
      c2: checkin(b.checkinDay2),
      c9: checkin(b.checkinDay9),
      ownerId: null,
    };
    const i = info(a, today, t);
    if (onPage(a, i) && i.needs) n++;
  }
  return n;
}

// ---------------------------------------------------------------------------
// Changes. The caller has checked the Onboarding module.

type By = { id: string; name: string };

async function account(brokerId: string, now: Date) {
  const b = await prisma.broker.findFirst({ where: { id: brokerId, ...onTrial } });
  if (!b) return null;
  const today = calendarToday(now);
  const snap = await setupSnapshot(b.id, now);
  const a: Account = {
    id: b.id,
    name: b.companyName,
    owner: "",
    mobile: "",
    hostel: b.propertyKind === "hostel",
    city: "",
    units: 0,
    signed: iso(b.createdAt),
    step: snap.step,
    stepSince: iso(snap.stepSince),
    waiting: snap.waiting,
    trialEnd: b.trialEndsAt ? iso(b.trialEndsAt) : null,
    live: snap.liveSince ? iso(snap.liveSince) : null,
    paidUntil: day(b.paidUntil),
    c2: checkin(b.checkinDay2),
    c9: checkin(b.checkinDay9),
    ownerId: b.opsOwnerId,
  };
  return { b, a, i: info(a, today, ONBOARDING_DICTS.en), today };
}

export async function saveCheckin(brokerId: string, by: By, f: { kind: string; out: string; note: string }, now = new Date()) {
  const found = await account(brokerId, now);
  if (!found) return false;
  const result = f.out === "noans" ? "missed" : "done";
  const data: NoteData = { kind: "checkin", check: f.kind, out: f.out, note: f.note.trim() };
  await prisma.$transaction([
    ...(f.kind === "d2" || f.kind === "d9"
      ? [prisma.broker.update({ where: { id: brokerId }, data: f.kind === "d2" ? { checkinDay2: result } : { checkinDay9: result } })]
      : []),
    prisma.onboardingNote.create({ data: { brokerId, kind: "checkin", data, byId: by.id, byName: by.name, createdAt: now } }),
  ]);
  return true;
}

export async function savePayment(brokerId: string, by: By, f: PaymentInput, now = new Date()): Promise<{ until: string; wasPaused: boolean } | null> {
  const found = await account(brokerId, now);
  if (!found) return null;
  const months = Number(f.months);
  const { from, until } = paidPeriod(found.a, months, found.today);
  const amountCents = toCents(f.amount);
  const data: NoteData = { kind: "payment", amountCents, method: f.method, plan: f.plan, months, until };
  await prisma.$transaction([
    prisma.brokerPayment.create({
      data: {
        brokerId,
        planId: f.plan,
        units: Number(f.units),
        months,
        amountCents,
        paidOn: new Date(`${f.paidOn}T00:00:00Z`),
        method: f.method,
        reference: f.ref.trim().slice(0, 100),
        activeFrom: new Date(`${from}T00:00:00Z`),
        activeUntil: new Date(`${until}T00:00:00Z`),
        recordedById: by.id,
        recordedBy: by.name,
        createdAt: now,
      },
    }),
    prisma.broker.update({ where: { id: brokerId }, data: { paidUntil: new Date(`${until}T00:00:00Z`), planId: f.plan } }),
    prisma.onboardingNote.create({ data: { brokerId, kind: "payment", data, byId: by.id, byName: by.name, createdAt: now } }),
  ]);
  return { until, wasPaused: found.i.paused };
}

export async function saveExtension(brokerId: string, by: By, days: number, now = new Date()): Promise<{ until: string; wasPaused: boolean } | null> {
  const found = await account(brokerId, now);
  if (!found || found.i.paid) return null;
  // The trial keeps its time of day; once ended, it counts from now. Its
  // last day moves exactly as extendedTrialEnd says.
  const old = found.b.trialEndsAt!;
  const base = found.a.trialEnd && found.a.trialEnd >= found.today ? old : now;
  const ends = new Date(base.getTime() + days * 86_400_000);
  const until = calendarToday(ends);
  if (until !== extendedTrialEnd(found.a.trialEnd, days, found.today)) throw new Error("trial end mismatch");
  const data: NoteData = { kind: "trial", until };
  await prisma.$transaction([
    prisma.broker.update({ where: { id: brokerId }, data: { trialEndsAt: ends } }),
    prisma.onboardingNote.create({ data: { brokerId, kind: "trial", data, byId: by.id, byName: by.name, createdAt: now } }),
  ]);
  return { until, wasPaused: found.i.paused };
}

export async function saveOwner(brokerId: string, ownerId: string | null): Promise<boolean> {
  const b = await prisma.broker.findFirst({ where: { id: brokerId, ...onTrial }, select: { id: true } });
  if (!b) return false;
  if (ownerId) {
    const u = await prisma.user.findFirst({
      where: { id: ownerId, status: "ACTIVE", role: { modules: { some: { module: { key: "onboarding" } } } } },
      select: { id: true },
    });
    if (!u) return false;
  }
  await prisma.broker.update({ where: { id: brokerId }, data: { opsOwnerId: ownerId } });
  return true;
}

// "Call me back" on Home's Choose your plan dialog.
// One request an hour is enough; more presses just say it was received.
export async function requestCallback(brokerId: string, by: By, now = new Date()) {
  const recent = await prisma.onboardingNote.count({
    where: { brokerId, kind: "callback", createdAt: { gte: new Date(now.getTime() - 3_600_000) } },
  });
  if (recent) return;
  const data: NoteData = { kind: "callback" };
  await prisma.onboardingNote.create({ data: { brokerId, kind: "callback", data, byId: null, byName: by.name, createdAt: now } });
}
