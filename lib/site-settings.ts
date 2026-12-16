// The settings the landing page, sign-up and the broker Home read (trial,
// plans, features, WhatsApp contact), edited by Ops in Settings › Trial and
// plans (design v97). Stored in the database once Ops saves the page; until
// then lib/site-config.json holds the starting values. The rules live in
// lib/trial-plans-rules.ts.

import { cache } from "react";
import { prisma } from "./db";
import defaultsJson from "./site-config.json";
import { changesBoth, normalize, toForm, type ChangeContext, type SiteSettings, type TrialPlansForm } from "./trial-plans-rules";
import { accountModules } from "./plan-modules";

const ROW = "site";

export const DEFAULT_SETTINGS: SiteSettings = normalize(
  (() => {
    const { _note: _ignored, ...rest } = defaultsJson as Record<string, unknown>;
    void _ignored;
    return rest;
  })(),
  {
    trialDays: 14,
    trialPlan: "growth",
    hostelTrialPlan: "hostel",
    cardRequired: false,
    reminderDays: [7, 3, 1],
    pausedReadOnlyDays: 30,
    annualDiscountPercent: 0,
    plans: [],
    features: [],
    whatsappCountry: "+20",
    whatsappNumber: "",
    extras: [],
  },
);

async function readRow() {
  return prisma.siteSettings.findUnique({ where: { id: ROW } });
}

// Once per request. If the database can't be read, the starting values are
// used so the landing page keeps working.
export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  try {
    const row = await readRow();
    return row ? normalize(row.data, DEFAULT_SETTINGS) : DEFAULT_SETTINGS;
  } catch (err) {
    console.error("site settings: falling back to the starting values", err);
    return DEFAULT_SETTINGS;
  }
});

export type HistoryRow = { at: Date; byName: string; textEn: string; textAr: string };

// What the Ops page needs. Unlike getSiteSettings, a database error is not
// hidden here: the page shows its error state instead of the wrong values.
export async function loadTrialPlans(now = new Date()) {
  const [row, history, onTrial, accounts] = await Promise.all([
    readRow(),
    prisma.siteSettingChange.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
    accountsOnTrial(now),
    planAccounts(),
  ]);
  const settings = row ? normalize(row.data, DEFAULT_SETTINGS) : DEFAULT_SETTINGS;
  return {
    form: toForm(settings),
    version: row?.version ?? 0,
    onTrial,
    accounts: accounts.map((a) => ({ ...a, plan: accountModules(settings, a, now).planId })),
    history: history.map((h) => ({ at: h.createdAt, byName: h.byName, textEn: h.textEn, textAr: h.textAr })),
  };
}

// Open accounts and their units, for the plan list's account counts and
// Account extras (design v105). Units = the apartments, rooms and beds the
// owner added; before that, what they said at sign-up.
export async function planAccounts() {
  const brokers = await prisma.broker.findMany({
    where: { status: "ACTIVE" },
    orderBy: { companyName: "asc" },
    select: {
      id: true,
      companyName: true,
      planId: true,
      propertyKind: true,
      approxUnits: true,
      properties: { select: { unitTypes: { select: { count: true } } } },
    },
  });
  return brokers.map((b) => {
    const added = b.properties.reduce((n, p) => n + p.unitTypes.reduce((m, u) => m + u.count, 0), 0);
    return { id: b.id, name: b.companyName, planId: b.planId, propertyKind: b.propertyKind, units: added || b.approxUnits || 0 };
  });
}

// The change list's account counts and names.
export function changeContext(accounts: { id: string; name: string; plan: string }[]): ChangeContext {
  const onPlan: Record<string, number> = {};
  const names: Record<string, { name: string }> = {};
  for (const a of accounts) {
    onPlan[a.plan] = (onPlan[a.plan] ?? 0) + 1;
    names[a.id] = { name: a.name };
  }
  return { onPlan, accounts: names };
}

// Owners on a free trial right now: trial not over and not paid.
async function accountsOnTrial(now: Date): Promise<number> {
  const today = new Date(now.toISOString().slice(0, 10) + "T00:00:00Z");
  return prisma.broker.count({
    where: { status: "ACTIVE", trialEndsAt: { gt: now }, OR: [{ paidUntil: null }, { paidUntil: { lt: today } }] },
  });
}

// Saves the page. `version` is the one the page loaded: if someone else
// saved since, nothing is written and "stale" comes back.
export async function saveTrialPlans(
  next: SiteSettings,
  nextForm: TrialPlansForm,
  version: number,
  by: { id: string; name: string },
  ctx: ChangeContext = {},
): Promise<"saved" | "unchanged" | "stale"> {
  return prisma.$transaction(async (tx) => {
    const row = await tx.siteSettings.findUnique({ where: { id: ROW } });
    if ((row?.version ?? 0) !== version) return "stale";
    const before = row ? normalize(row.data, DEFAULT_SETTINGS) : DEFAULT_SETTINGS;
    const list = changesBoth(toForm(before), nextForm, ctx);
    if (list.length === 0) return "unchanged";
    const data = JSON.parse(JSON.stringify(next));
    if (row) {
      const done = await tx.siteSettings.updateMany({
        where: { id: ROW, version },
        data: { data, version: version + 1, byId: by.id, byName: by.name },
      });
      if (done.count !== 1) return "stale";
    } else {
      await tx.siteSettings.create({ data: { id: ROW, data, version: 1, byId: by.id, byName: by.name } });
    }
    // Newest first in the history: the list is written in reverse so the
    // first change gets the latest time when they tie.
    const at = Date.now();
    await tx.siteSettingChange.createMany({
      data: list.map((c, i) => ({
        textEn: c.en,
        textAr: c.ar,
        isPublic: c.pub,
        byId: by.id,
        byName: by.name,
        createdAt: new Date(at + (list.length - i)),
      })),
    });
    return "saved";
  });
}
