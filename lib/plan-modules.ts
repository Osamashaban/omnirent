// Plans with modules (Claude Design v105, Ops_Trial_Plans › Modules and
// Account extras): the fixed list of what Omnirent can do, what each plan
// includes, extras Ops gives one account outside its plan, and what an
// account can use right now. Pure functions only, so they can be tested
// without a database.
//
// Ops can only package these modules into plans. They can't create new ones:
// the list lives here, in code.

export type ModuleId = "core" | "alerts" | "waAlerts" | "team" | "reviews" | "inbox" | "reports";

// Team members besides the owner. 0 = no limit.
export type TeamLimit = 0 | 1 | 3 | 10;
export const TEAM_LIMITS: TeamLimit[] = [1, 3, 10, 0];

// What a plan includes beyond the core modules every plan has.
export type PlanModules = { waAlerts: boolean; team: TeamLimit; reviews: boolean };

// Modules an extra can give (optional on/off modules that are live).
export type ExtraModule = "waAlerts" | "reviews";
export const EXTRA_MODULES: ExtraModule[] = ["waAlerts", "reviews"];

// One module given to one account outside its plan. `until` is the last day
// it works (YYYY-MM-DD), or "" for no end date.
export type StoredExtra = { id: string; brokerId: string; module: ExtraModule; until: string; byName: string; note: string; createdAt: string };

export type ModuleDef = {
  id: ModuleId;
  core: boolean;
  status: "live" | "soon";
  kind: "core" | "switch" | "limit";
  // Channex's extra cost per unit per month, in US dollars.
  cost: number;
};

export const MODULES: ModuleDef[] = [
  { id: "core", core: true, status: "live", kind: "core", cost: 0 },
  { id: "alerts", core: true, status: "live", kind: "core", cost: 0 },
  { id: "waAlerts", core: false, status: "live", kind: "switch", cost: 0 },
  { id: "team", core: false, status: "live", kind: "limit", cost: 0 },
  // Channex's "Messages & Reviews" app.
  { id: "reviews", core: false, status: "live", kind: "switch", cost: 0.5 },
  { id: "inbox", core: false, status: "soon", kind: "switch", cost: 0.5 },
  { id: "reports", core: false, status: "soon", kind: "switch", cost: 0 },
];

// What Channex charges per unit per month for the base connection.
export const BASE_COST = 0.5;

// The design's sample packaging, used for plans saved before v105 (they
// have no modules yet). Any other plan starts with WhatsApp alerts and one
// team member.
const STARTING: Record<string, PlanModules> = {
  solo: { waAlerts: true, team: 1, reviews: false },
  growth: { waAlerts: true, team: 10, reviews: false },
  business: { waAlerts: true, team: 0, reviews: true },
  hostel: { waAlerts: true, team: 3, reviews: false },
};
export const NEW_PLAN_MODULES: PlanModules = { waAlerts: true, team: 1, reviews: false };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function isTeamLimit(v: unknown): v is TeamLimit {
  return v === 0 || v === 1 || v === 3 || v === 10;
}

// A plan's modules as stored, over the starting values for that plan.
export function readPlanModules(planId: string, raw: unknown): PlanModules {
  const base = STARTING[planId] ?? NEW_PLAN_MODULES;
  if (!isObj(raw)) return { ...base };
  return {
    waAlerts: typeof raw.waAlerts === "boolean" ? raw.waAlerts : base.waAlerts,
    team: isTeamLimit(raw.team) ? raw.team : base.team,
    reviews: typeof raw.reviews === "boolean" ? raw.reviews : base.reviews,
  };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function readExtras(raw: unknown): StoredExtra[] {
  if (!Array.isArray(raw)) return [];
  const out: StoredExtra[] = [];
  for (const x of raw) {
    if (!isObj(x) || typeof x.id !== "string" || typeof x.brokerId !== "string") continue;
    if (!EXTRA_MODULES.includes(x.module as ExtraModule)) continue;
    const until = typeof x.until === "string" && DAY.test(x.until) ? x.until : "";
    out.push({
      id: x.id,
      brokerId: x.brokerId,
      module: x.module as ExtraModule,
      until,
      byName: typeof x.byName === "string" ? x.byName : "",
      note: typeof x.note === "string" ? x.note : "",
      createdAt: typeof x.createdAt === "string" ? x.createdAt : "",
    });
  }
  return out;
}

// The day as YYYY-MM-DD in Cairo time, so an extra "until Mar 16" works all
// of Mar 16 where the customers are.
export function cairoDay(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addDaysIso(day: string, n: number): string {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// An extra still works today (extras end on their own after `until`).
export function extraActive(x: Pick<StoredExtra, "until">, today: string): boolean {
  return !x.until || x.until >= today;
}

// Channex's estimated cost per unit per month for a plan.
export function planCost(m: PlanModules): number {
  return BASE_COST + (m.reviews ? 0.5 : 0);
}

export function usd(n: number): string {
  return "$" + n.toFixed(2);
}

// What one account can use right now: its plan's modules, plus any extra
// that hasn't ended. `extraUntil` says which modules come from an extra
// ("" = an extra with no end date).
export type AccountModules = {
  planId: string;
  waAlerts: boolean;
  reviews: boolean;
  team: TeamLimit;
  fromExtra: Partial<Record<ExtraModule, string>>;
};

type PlanLike = { id: string; modules?: unknown };

export function accountModules(
  settings: { plans: PlanLike[]; extras?: unknown; trialPlan: string; hostelTrialPlan: string },
  broker: { id: string; planId: string | null; propertyKind: string | null },
  now: Date,
): AccountModules {
  // Accounts Ops added before plans existed have no plan: they get the trial
  // plan for their kind of property.
  const planId = broker.planId || (broker.propertyKind === "hostel" ? settings.hostelTrialPlan : settings.trialPlan);
  const plan = settings.plans.find((p) => p.id === planId);
  const m = plan ? readPlanModules(plan.id, plan.modules) : readPlanModules(planId, null);
  const out: AccountModules = { planId, waAlerts: m.waAlerts, reviews: m.reviews, team: m.team, fromExtra: {} };
  const today = cairoDay(now);
  for (const x of readExtras(settings.extras)) {
    if (x.brokerId !== broker.id || !extraActive(x, today)) continue;
    if (out[x.module]) continue;
    out[x.module] = true;
    out.fromExtra[x.module] = x.until;
  }
  return out;
}

// WhatsApp alerts (Ossama 2026-12-27, design v109): only paying accounts whose
// plan includes WhatsApp. A trial counts as free even when its trial plan
// includes WhatsApp. An extra Ops granted to this account also counts.
export function whatsAppAllowed(m: AccountModules, paidUntil: Date | null, now: Date): boolean {
  if (m.fromExtra.waAlerts) return true;
  const paid = !!paidUntil && paidUntil.toISOString().slice(0, 10) >= cairoDay(now);
  return paid && m.waAlerts;
}

// Can the owner invite one more person? `inUse` = team members besides the
// owner who are invited or active.
export function teamFull(limit: TeamLimit, inUse: number): boolean {
  return limit !== 0 && inUse >= limit;
}

// Why an extra can't be added, or null.
export function extraBlock(
  x: { brokerId: string; module: ExtraModule },
  accountPlan: PlanModules | null,
  extras: Pick<StoredExtra, "brokerId" | "module" | "until">[],
  today: string,
): "noAccount" | "inPlan" | "hasExtra" | null {
  if (!accountPlan) return "noAccount";
  if (accountPlan[x.module]) return "inPlan";
  if (extras.some((e) => e.brokerId === x.brokerId && e.module === x.module && extraActive(e, today))) return "hasExtra";
  return null;
}
