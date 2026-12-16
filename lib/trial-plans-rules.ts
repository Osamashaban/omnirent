// The rules behind Ops › Settings › Trial and plans (Claude Design
// Ops_Trial_Plans, v97): the settings the landing page, sign-up and the
// broker Home read (trial, plans, features, WhatsApp contact), the checks on
// every field, and the list of changes shown before saving and kept as the
// change history. Pure functions only, so they can be tested without a
// database.
//
// Two shapes:
// - SiteSettings is what is stored and what the site reads. It is the shape
//   of lib/site-config.json, which stays as the starting values until Ops
//   first saves this page.
// - TrialPlansForm is what the page edits: text boxes hold text, so numbers
//   are strings until they are checked.

import { TRIAL_PLANS_DICTS, type TrialPlansDict, type TrialPlansLang } from "./trial-plans-i18n.ts";
import {
  EXTRA_MODULES,
  NEW_PLAN_MODULES,
  isTeamLimit,
  readExtras,
  readPlanModules,
  type ExtraModule,
  type PlanModules,
  type StoredExtra,
} from "./plan-modules.ts";

export type Unit = "apartment" | "bed";

export type StoredPlan = {
  id: string;
  en: string;
  ar: string;
  unit: Unit;
  pricePerUnit: number | null;
  status: "live" | "soon";
  hidden?: boolean;
  include: string[];
  // What the plan includes beyond the core modules (design v105).
  modules: PlanModules;
  // Fields the landing page uses that this page doesn't edit (who the plan
  // is for, unit range, highlight, button). Kept as they are.
  [extra: string]: unknown;
};

export type StoredFeature = { key: string; en: string; ar: string; for?: Unit };

export type SiteSettings = {
  trialDays: number;
  trialPlan: string;
  hostelTrialPlan: string;
  cardRequired: boolean;
  reminderDays: number[];
  pausedReadOnlyDays: number;
  annualDiscountPercent: number;
  plans: StoredPlan[];
  features: StoredFeature[];
  whatsappCountry: string;
  // As Ops typed it, without the country code (e.g. "0100 555 0199").
  whatsappNumber: string;
  // Modules Ops gave single accounts outside their plan (design v105).
  extras: StoredExtra[];
  // Everything else in site-config.json (platform lists, currency...).
  [extra: string]: unknown;
};

export type PlanForm = {
  id: string;
  ar: string;
  en: string;
  unit: "apt" | "bed";
  price: string;
  status: "live" | "soon";
  hidden: boolean;
  inc: string[];
  // Team as text so the chips compare simply: "1", "3", "10" or "0" (no limit).
  mods: { waAlerts: boolean; team: string; reviews: boolean };
};
// `acc` is the broker id; `until` the last day (YYYY-MM-DD) or "".
export type ExtraForm = { id: string; acc: string; mod: ExtraModule; until: string; by: string; note: string; at: string };
export type FeatureForm = { id: string; ar: string; en: string; for: "both" | "apt" | "bed" };
export type TrialPlansForm = {
  trial: { days: string; aptPlan: string; hostelPlan: string; reminders: number[]; readOnly: string };
  discount: string;
  plans: PlanForm[];
  features: FeatureForm[];
  wa: { cc: string; num: string };
  extras: ExtraForm[];
};

export const COUNTRY_CODES = ["+20", "+966", "+971"] as const;
export const MAX_PLANS = 20;
export const MAX_FEATURES = 40;
export const MAX_REMINDERS = 5;
export const MAX_PRICE = 1_000_000;
export const MAX_EXTRAS = 200;

export function fill(s: string, o: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (o[k] != null ? String(o[k]) : m));
}

export function num(n: number): string {
  return new Intl.NumberFormat("en-US").format(n);
}

export function egp(n: number, lang: TrialPlansLang): string {
  return lang === "ar" ? `${num(n)} ج.م` : `EGP ${num(n)}`;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, fallback = "") => (typeof v === "string" ? v : fallback);
const int = (v: unknown, fallback: number) => (typeof v === "number" && Number.isInteger(v) ? v : fallback);

// ---------------------------------------------------------------------------
// Stored settings

// Reads what is stored (any shape, it is JSON) over the starting values, so a
// missing or broken field falls back instead of breaking the landing page.
export function normalize(raw: unknown, defaults: SiteSettings): SiteSettings {
  const r = isObj(raw) ? raw : {};
  const plans = Array.isArray(r.plans) ? r.plans.filter(isObj).map(storedPlan).filter((p): p is StoredPlan => !!p) : defaults.plans;
  const features = Array.isArray(r.features)
    ? r.features.filter(isObj).map(storedFeature).filter((f): f is StoredFeature => !!f)
    : defaults.features;
  const reminders = Array.isArray(r.reminderDays) ? r.reminderDays.filter((d): d is number => Number.isInteger(d) && d > 0) : defaults.reminderDays;
  return {
    ...defaults,
    ...r,
    trialDays: int(r.trialDays, defaults.trialDays),
    trialPlan: str(r.trialPlan, defaults.trialPlan),
    hostelTrialPlan: str(r.hostelTrialPlan, defaults.hostelTrialPlan),
    cardRequired: false,
    reminderDays: reminders,
    pausedReadOnlyDays: int(r.pausedReadOnlyDays, defaults.pausedReadOnlyDays),
    annualDiscountPercent: int(r.annualDiscountPercent, defaults.annualDiscountPercent),
    plans,
    features,
    whatsappCountry: str(r.whatsappCountry, defaults.whatsappCountry || "+20"),
    whatsappNumber: str(r.whatsappNumber, defaults.whatsappNumber),
    extras: readExtras(r.extras),
  };
}

function storedPlan(p: Record<string, unknown>): StoredPlan | null {
  if (typeof p.id !== "string" || !p.id) return null;
  return {
    ...p,
    id: p.id,
    en: str(p.en),
    ar: str(p.ar),
    unit: p.unit === "bed" ? "bed" : "apartment",
    pricePerUnit: typeof p.pricePerUnit === "number" && p.pricePerUnit > 0 ? p.pricePerUnit : null,
    status: p.status === "soon" ? "soon" : "live",
    hidden: p.hidden === true,
    include: Array.isArray(p.include) ? p.include.filter((k): k is string => typeof k === "string") : [],
    modules: readPlanModules(p.id, p.modules),
  };
}

function storedFeature(f: Record<string, unknown>): StoredFeature | null {
  if (typeof f.key !== "string" || !f.key) return null;
  const out: StoredFeature = { key: f.key, en: str(f.en), ar: str(f.ar) };
  if (f.for === "apartment" || f.for === "bed") out.for = f.for;
  return out;
}

// The WhatsApp number as the site shows it. An Egyptian number stays as typed
// (the pages turn a leading 0 into 20); others get their country code.
export function whatsappDisplay(s: Pick<SiteSettings, "whatsappCountry" | "whatsappNumber">): string {
  const n = s.whatsappNumber.trim();
  if (!n) return "";
  return s.whatsappCountry === "+20" || !s.whatsappCountry ? n : `${s.whatsappCountry} ${n.replace(/^0/, "")}`;
}

export function whatsappLinkFor(cc: string, number: string): string {
  const digits = number.replace(/\D/g, "").replace(/^0/, "");
  return `https://wa.me/${cc.replace(/\D/g, "")}${digits}`;
}

// What the landing page and sign-up get: hidden plans left out, and the
// WhatsApp number ready to show.
export function publicSettings(s: SiteSettings): Omit<SiteSettings, "whatsappCountry" | "extras"> {
  // Extras name customer accounts: never on the public site.
  const { whatsappCountry: _cc, extras: _x, ...rest } = s;
  void _cc;
  void _x;
  return {
    ...rest,
    plans: s.plans.filter((p) => !p.hidden).map(({ hidden: _h, ...p }) => (void _h, p as StoredPlan)),
    whatsappNumber: whatsappDisplay(s),
  };
}

// Plans a new owner can sign up on.
export function signupPlans(s: SiteSettings): StoredPlan[] {
  return s.plans.filter((p) => !p.hidden);
}

// ---------------------------------------------------------------------------
// Stored <-> page

export function toForm(s: SiteSettings): TrialPlansForm {
  return {
    trial: {
      days: String(s.trialDays),
      aptPlan: s.trialPlan,
      hostelPlan: s.hostelTrialPlan,
      reminders: [...s.reminderDays],
      readOnly: String(s.pausedReadOnlyDays),
    },
    discount: String(s.annualDiscountPercent),
    plans: s.plans.map((p) => ({
      id: p.id,
      ar: p.ar,
      en: p.en,
      unit: p.unit === "bed" ? "bed" : "apt",
      price: p.pricePerUnit ? String(p.pricePerUnit) : "",
      status: p.status,
      hidden: !!p.hidden,
      inc: p.include.filter((k) => s.features.some((f) => f.key === k)),
      mods: { waAlerts: p.modules.waAlerts, team: String(p.modules.team), reviews: p.modules.reviews },
    })),
    features: s.features.map((f) => ({ id: f.key, ar: f.ar, en: f.en, for: f.for === "apartment" ? "apt" : f.for === "bed" ? "bed" : "both" })),
    wa: { cc: s.whatsappCountry || "+20", num: s.whatsappNumber },
    extras: s.extras.map((x) => ({ id: x.id, acc: x.brokerId, mod: x.module, until: x.until, by: x.byName, note: x.note, at: x.createdAt })),
  };
}

// The page's form over the stored settings. Call only with a form that
// passed checkForm and validate.
export function applyForm(f: TrialPlansForm, base: SiteSettings): SiteSettings {
  const old = new Map(base.plans.map((p) => [p.id, p]));
  return {
    ...base,
    trialDays: Number(f.trial.days),
    trialPlan: f.trial.aptPlan,
    hostelTrialPlan: f.trial.hostelPlan,
    cardRequired: false,
    reminderDays: [...f.trial.reminders].sort((a, b) => b - a),
    pausedReadOnlyDays: Number(f.trial.readOnly),
    annualDiscountPercent: Number(f.discount),
    plans: f.plans.map((p) => {
      const was = old.get(p.id);
      const unit: Unit = p.unit === "bed" ? "bed" : "apartment";
      return {
        // New plans: the extra landing page fields start plain.
        ...(was ?? { for_en: "", for_ar: "", minUnits: null, maxUnits: null, highlight: false, cta: "trial" }),
        id: p.id,
        en: p.en.trim(),
        ar: p.ar.trim(),
        unit,
        pricePerUnit: p.price ? Number(p.price) : null,
        status: p.status,
        hidden: p.hidden,
        // Features in the feature list's order, only those that fit the unit.
        include: f.features.filter((ft) => p.inc.includes(ft.id) && fits(ft.for, p.unit)).map((ft) => ft.id),
        modules: formModules(p.mods),
      };
    }),
    features: f.features.map((ft) => {
      const out: StoredFeature = { key: ft.id, en: ft.en.trim(), ar: ft.ar.trim() };
      if (ft.for !== "both") out.for = ft.for === "apt" ? "apartment" : "bed";
      return out;
    }),
    whatsappCountry: f.wa.cc,
    whatsappNumber: f.wa.num.trim(),
    extras: f.extras.map((x) => ({ id: x.id, brokerId: x.acc, module: x.mod, until: x.until, byName: x.by, note: x.note.trim(), createdAt: x.at })),
  };
}

export function formModules(m: PlanForm["mods"] | undefined): PlanModules {
  if (!m) return { ...NEW_PLAN_MODULES };
  const team = Number(m.team);
  return { waAlerts: !!m.waAlerts, team: isTeamLimit(team) ? team : NEW_PLAN_MODULES.team, reviews: !!m.reviews };
}

export function fits(forWhom: FeatureForm["for"], unit: PlanForm["unit"]): boolean {
  return forWhom === "both" || forWhom === unit;
}

// An id for a new plan or feature from its English name, not already taken.
export function newId(name: string, taken: string[], fallback: string): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || fallback;
  let id = base;
  for (let i = 2; taken.includes(id); i++) id = `${base}-${i}`;
  return id;
}

// ---------------------------------------------------------------------------
// Checks

const ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;

// The form as the server receives it: right shape and sizes, ids unique,
// plans' features exist. Field values are checked by validate.
export function checkForm(v: unknown): v is TrialPlansForm {
  if (!isObj(v) || !isObj(v.trial) || !isObj(v.wa) || !Array.isArray(v.plans) || !Array.isArray(v.features)) return false;
  const t = v.trial;
  if (!isText(t.days, 6) || !isText(t.readOnly, 6) || !isText(t.aptPlan, 40) || !isText(t.hostelPlan, 40)) return false;
  if (!Array.isArray(t.reminders) || t.reminders.length > MAX_REMINDERS || !t.reminders.every((d) => Number.isInteger(d) && d >= 1 && d <= 365))
    return false;
  if (new Set(t.reminders).size !== t.reminders.length) return false;
  if (!isText(v.discount, 6)) return false;
  if (!isText(v.wa.cc, 5) || !(COUNTRY_CODES as readonly string[]).includes(v.wa.cc) || !isText(v.wa.num, 30)) return false;
  if (v.features.length > MAX_FEATURES || v.plans.length > MAX_PLANS) return false;
  const fIds: string[] = [];
  for (const f of v.features) {
    if (!isObj(f) || typeof f.id !== "string" || !ID.test(f.id) || fIds.includes(f.id)) return false;
    if (!isText(f.ar, 200) || !isText(f.en, 200) || !["both", "apt", "bed"].includes(f.for as string)) return false;
    fIds.push(f.id);
  }
  const pIds: string[] = [];
  for (const p of v.plans) {
    if (!isObj(p) || typeof p.id !== "string" || !ID.test(p.id) || pIds.includes(p.id)) return false;
    if (!isText(p.ar, 200) || !isText(p.en, 200) || !isText(p.price, 12)) return false;
    if (p.unit !== "apt" && p.unit !== "bed") return false;
    if (p.status !== "live" && p.status !== "soon") return false;
    if (typeof p.hidden !== "boolean" || !Array.isArray(p.inc) || !p.inc.every((k) => typeof k === "string" && fIds.includes(k))) return false;
    const m = p.mods;
    if (!isObj(m) || typeof m.waAlerts !== "boolean" || typeof m.reviews !== "boolean" || !["1", "3", "10", "0"].includes(m.team as string)) return false;
    pIds.push(p.id);
  }
  if (!Array.isArray(v.extras) || v.extras.length > MAX_EXTRAS) return false;
  const xIds: string[] = [];
  for (const x of v.extras) {
    if (!isObj(x) || typeof x.id !== "string" || !ID.test(x.id) || xIds.includes(x.id)) return false;
    if (!isText(x.acc, 40) || !x.acc || !EXTRA_MODULES.includes(x.mod as ExtraModule)) return false;
    if (!isText(x.until, 10) || (x.until !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(x.until))) return false;
    if (!isText(x.by, 200) || !isText(x.note, 200) || !isText(x.at, 40)) return false;
    xIds.push(x.id);
  }
  return true;
}

export type FormErrors = Partial<Record<"days" | "aptPlan" | "hostelPlan" | "reminders" | "readOnly" | "discount" | "plans" | "planFields" | "wa", string>>;

export function validate(f: TrialPlansForm, t: TrialPlansDict): FormErrors {
  const e: FormErrors = {};
  const n = f.trial.days;
  if (!/^\d+$/.test(n) || +n < 1 || +n > 90) e.days = t.eDays;
  const ap = f.plans.find((p) => p.id === f.trial.aptPlan);
  const hp = f.plans.find((p) => p.id === f.trial.hostelPlan);
  if (!ap || ap.hidden || ap.status !== "live" || ap.unit !== "apt") e.aptPlan = t.eAptPlan;
  if (!hp || hp.hidden || hp.status !== "live" || hp.unit !== "bed") e.hostelPlan = t.eHostelPlan;
  if (f.trial.reminders.some((x) => x >= +n)) e.reminders = fill(t.eReminders, { n });
  const r = f.trial.readOnly;
  if (!/^\d+$/.test(r) || +r > 365) e.readOnly = t.eReadOnly;
  if (!/^\d+$/.test(f.discount) || +f.discount > 50) e.discount = t.eDiscount;
  if (!f.plans.some((p) => !p.hidden && p.status === "live")) e.plans = t.ePlans;
  // The plan and feature dialogs check these one by one; checked again here
  // because the server can't trust the page.
  const planErr = f.plans.some((p) => Object.keys(checkPlan(p, f, null, t)).length > 0);
  const featErr = f.features.some((ft) => Object.keys(checkFeature(ft, t)).length > 0);
  if (planErr || featErr) e.planFields = t.ePlans;
  const wa = checkWhatsapp(f.wa.cc, f.wa.num, t);
  if (wa) e.wa = wa;
  return e;
}

export function checkWhatsapp(cc: string, number: string, t: TrialPlansDict): string | null {
  const digits = number.replace(/\s/g, "");
  if (cc === "+20" && !/^01[0125]\d{8}$/.test(digits)) return t.eWaEgypt;
  if (cc !== "+20" && !/^0?\d{8,10}$/.test(digits)) return t.eWa;
  return null;
}

// The tab an error is on, so saving can take Ops there.
export function errorTab(e: FormErrors): "trial" | "plans" | "contact" | null {
  if (e.days || e.aptPlan || e.hostelPlan || e.reminders || e.readOnly) return "trial";
  if (e.discount || e.plans || e.planFields) return "plans";
  if (e.wa) return "contact";
  return null;
}

export type PlanErrors = Partial<Record<"ar" | "en" | "price" | "status", string>>;

// One plan from the dialog. `before` is the plan as it was when the dialog
// opened (null for a new plan, or when checking the saved form).
export function checkPlan(p: PlanForm, f: TrialPlansForm, before: PlanForm | null, t: TrialPlansDict): PlanErrors {
  const e: PlanErrors = {};
  const ar = p.ar.trim();
  const en = p.en.trim();
  if (!ar) e.ar = t.eArName;
  else if (ar.length > 40) e.ar = t.eNameLong;
  if (!en) e.en = t.eEnName;
  else if (en.length > 40) e.en = t.eNameLong;
  if (!e.en && !e.ar && f.plans.some((o) => o.id !== p.id && (o.en.trim().toLowerCase() === en.toLowerCase() || o.ar.trim() === ar))) e.en = t.eNameTaken;
  if (p.price !== "" && (!/^\d+$/.test(p.price) || +p.price < 1 || +p.price > MAX_PRICE)) e.price = t.ePrice;
  const trial = f.trial.aptPlan === p.id || f.trial.hostelPlan === p.id;
  if (trial && before && (p.status !== "live" || before.unit !== p.unit)) e.status = t.eTrialPlanStatus;
  return e;
}

export type FeatureErrors = Partial<Record<"ar" | "en", string>>;

export function checkFeature(ft: FeatureForm, t: TrialPlansDict): FeatureErrors {
  const e: FeatureErrors = {};
  const ar = ft.ar.trim();
  const en = ft.en.trim();
  if (!ar) e.ar = t.eArText;
  else if (ar.length > 80) e.ar = t.eLong;
  if (!en) e.en = t.eEnText;
  else if (en.length > 80) e.en = t.eLong;
  return e;
}

// "Add a reminder": a whole number below the trial length, not there yet,
// five at most.
export function checkReminder(value: string, f: TrialPlansForm, t: TrialPlansDict): string | null {
  const days = Number(f.trial.days) || 0;
  const v = Number(value);
  if (!/^\d+$/.test(value) || v < 1 || v >= days) return fill(t.eRemRange, { n: Math.max(1, days - 1) });
  if (f.trial.reminders.includes(v)) return t.eRemDup;
  if (f.trial.reminders.length >= MAX_REMINDERS) return t.eRemMax;
  return null;
}

// Why a plan can't be hidden right now, or null if it can.
export function hideBlock(p: PlanForm, f: TrialPlansForm, t: TrialPlansDict): string | null {
  if (p.hidden) return null;
  if (f.trial.aptPlan === p.id || f.trial.hostelPlan === p.id) return t.trialPlanNoHide;
  const live = f.plans.filter((x) => !x.hidden && x.status === "live");
  if (live.length === 1 && live[0].id === p.id) return t.lastLivePlan;
  return null;
}

// ---------------------------------------------------------------------------
// What changed

export type Change = { pub: boolean; t: string };

// Everything that differs between the saved settings and the page, in the
// viewer's language. Public = shows on the landing page, sign-up or Home;
// reminder days and read-only days are internal.
// What the change list needs beyond the forms: how many accounts are on each
// plan, and account names for extras.
export type ChangeContext = { onPlan?: Record<string, number>; accounts?: Record<string, { name: string }> };

export function changes(a: TrialPlansForm, b: TrialPlansForm, lang: TrialPlansLang, ctx: ChangeContext = {}): Change[] {
  const t = TRIAL_PLANS_DICTS[lang];
  const out: Change[] = [];
  const name = (p: { ar: string; en: string }) => (lang === "ar" ? p.ar : p.en);
  const pn = (id: string, src: TrialPlansForm) => {
    const p = src.plans.find((x) => x.id === id);
    return p ? name(p) : id || t.none;
  };
  const list = (d: number[]) => (d.length ? d.join(", ") : t.none);
  if (a.trial.days !== b.trial.days) out.push({ pub: true, t: fill(t.cDays, { a: a.trial.days, b: b.trial.days }) });
  if (a.trial.aptPlan !== b.trial.aptPlan) out.push({ pub: true, t: fill(t.cAptPlan, { a: pn(a.trial.aptPlan, a), b: pn(b.trial.aptPlan, b) }) });
  if (a.trial.hostelPlan !== b.trial.hostelPlan)
    out.push({ pub: true, t: fill(t.cHostelPlan, { a: pn(a.trial.hostelPlan, a), b: pn(b.trial.hostelPlan, b) }) });
  if (a.trial.reminders.join() !== b.trial.reminders.join())
    out.push({ pub: false, t: fill(t.cReminders, { a: list(a.trial.reminders), b: list(b.trial.reminders) }) });
  if (a.trial.readOnly !== b.trial.readOnly) out.push({ pub: false, t: fill(t.cReadOnly, { a: a.trial.readOnly, b: b.trial.readOnly }) });
  if (a.discount !== b.discount) out.push({ pub: true, t: fill(t.cDiscount, { a: a.discount, b: b.discount }) });
  const price = (v: string) => (v ? egp(Number(v), lang) : t.cPriceSoon);
  for (const p of b.plans) {
    const o = a.plans.find((x) => x.id === p.id);
    if (!o) {
      out.push({ pub: true, t: fill(t.cNewPlan, { n: name(p) }) });
      continue;
    }
    const bits: string[] = [];
    if (o.ar !== p.ar || o.en !== p.en) bits.push(t.cName);
    if (o.unit !== p.unit) bits.push(t.cUnit);
    if (o.price !== p.price) bits.push(fill(t.cPrice, { a: price(o.price), b: price(p.price) }));
    if (o.status !== p.status) bits.push(p.status === "live" ? t.cNowLive : t.cNowSoon);
    if (o.hidden !== p.hidden) bits.push(p.hidden ? t.cHidden : t.cShown);
    if ([...o.inc].sort().join() !== [...p.inc].sort().join()) bits.push(t.cFeatures);
    const om = o.mods ?? { waAlerts: true, team: "1", reviews: false };
    const pm = p.mods ?? om;
    const n = num(ctx.onPlan?.[p.id] ?? 0);
    if (om.reviews !== pm.reviews) bits.push(fill(pm.reviews ? t.cRevAdded : t.cRevRemoved, { n }));
    if (om.waAlerts !== pm.waAlerts) bits.push(pm.waAlerts ? t.cWaAdded : fill(t.cWaRemoved, { n }));
    if (om.team !== pm.team) bits.push(fill(t.cTeam, { a: t.team[om.team] ?? om.team, b: t.team[pm.team] ?? pm.team }));
    if (bits.length) out.push({ pub: true, t: fill(t.cPlan, { n: name(p), b: bits.join(t.cSep) }) });
  }
  const kept = (x: TrialPlansForm, y: TrialPlansForm) => x.plans.filter((p) => y.plans.some((q) => q.id === p.id)).map((p) => p.id).join();
  if (kept(a, b) !== kept(b, a)) out.push({ pub: true, t: t.cPlanOrder });
  for (const ft of b.features) {
    const o = a.features.find((x) => x.id === ft.id);
    if (!o) out.push({ pub: true, t: fill(t.cNewFeature, { n: name(ft) }) });
    else if (o.ar !== ft.ar || o.en !== ft.en || o.for !== ft.for) out.push({ pub: true, t: fill(t.cFeatureEdited, { n: name(ft) }) });
  }
  for (const ft of a.features) if (!b.features.some((x) => x.id === ft.id)) out.push({ pub: true, t: fill(t.cFeatureRemoved, { n: name(ft) }) });
  const keptF = (x: TrialPlansForm, y: TrialPlansForm) => x.features.filter((p) => y.features.some((q) => q.id === p.id)).map((p) => p.id).join();
  if (keptF(a, b) !== keptF(b, a)) out.push({ pub: true, t: t.cFeatureOrder });
  const accName = (id: string) => ctx.accounts?.[id]?.name ?? id;
  const ax = a.extras ?? [];
  const bx = b.extras ?? [];
  for (const x of bx) {
    if (ax.some((y) => y.id === x.id)) continue;
    const u = x.until ? fill(t.cExtraUntil, { d: x.until }) : t.cExtraNoEnd;
    out.push({ pub: false, t: fill(t.cExtraAdded, { a: accName(x.acc), m: t.modName[x.mod], u }) });
  }
  for (const x of ax) if (!bx.some((y) => y.id === x.id)) out.push({ pub: false, t: fill(t.cExtraRemoved, { a: accName(x.acc), m: t.modName[x.mod] }) });
  if (a.wa.cc !== b.wa.cc || a.wa.num !== b.wa.num)
    out.push({ pub: true, t: fill(t.cWa, { a: waText(a.wa, t), b: waText(b.wa, t) }) });
  return out;
}

function waText(wa: { cc: string; num: string }, t: TrialPlansDict): string {
  if (!wa.num.trim()) return t.none;
  return wa.cc === "+20" ? wa.num.trim() : `${wa.cc} ${wa.num.trim()}`;
}

// Both languages, in the same order, for the change history.
export function changesBoth(a: TrialPlansForm, b: TrialPlansForm, ctx: ChangeContext = {}): { pub: boolean; en: string; ar: string }[] {
  const en = changes(a, b, "en", ctx);
  const ar = changes(a, b, "ar", ctx);
  return en.map((c, i) => ({ pub: c.pub, en: c.t, ar: ar[i]?.t ?? c.t }));
}

// "Dec 2, 2026, 11:20" in Cairo time, or the Arabic equivalent.
export function historyDate(d: Date, lang: TrialPlansLang): string {
  const opts: Intl.DateTimeFormatOptions = {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: lang === "ar" ? "long" : "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    numberingSystem: "latn",
  };
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-US", opts).format(d);
}
