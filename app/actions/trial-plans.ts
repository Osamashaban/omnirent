"use server";

// Saving Ops › Settings › Trial and plans (Claude Design v97). Checks again
// that the signed-in person's role has the Trial and plans module (hiding
// the menu item is not a permission check), checks every field again, and
// answers with the page's fresh data.

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { canAccess } from "@/lib/access";
import { getLang } from "@/lib/lang";
import { TRIAL_PLANS_DICTS } from "@/lib/trial-plans-i18n";
import { applyForm, checkForm, formModules, normalize, validate, type FormErrors, type SiteSettings, type TrialPlansForm } from "@/lib/trial-plans-rules";
import { DEFAULT_SETTINGS, changeContext, loadTrialPlans, planAccounts, saveTrialPlans } from "@/lib/site-settings";
import { accountModules, addDaysIso, cairoDay, extraBlock } from "@/lib/plan-modules";
import { prisma } from "@/lib/db";

export type TrialPlansPage = Awaited<ReturnType<typeof loadTrialPlans>>;

type Answer =
  | { ok: true; data: TrialPlansPage; result: "saved" | "unchanged" }
  | { ok: false; errors: FormErrors }
  | { ok: false; error: "signedOut" | "failed" | "stale" };

export async function saveTrialPlansAction(input: { form: unknown; version: unknown }): Promise<Answer> {
  const me = await getCurrentUser();
  if (!me || !canAccess(me.moduleKeys, "trial_plans")) return { ok: false, error: "signedOut" };
  const form = input?.form;
  const version = input?.version;
  if (!checkForm(form) || typeof version !== "number" || !Number.isInteger(version) || version < 0) return { ok: false, error: "failed" };
  const errors = validate(form, TRIAL_PLANS_DICTS[await getLang()]);
  if (Object.keys(errors).length) return { ok: false, errors };
  try {
    // Over what is stored now, so fields this page doesn't edit are kept.
    const row = await prisma.siteSettings.findUnique({ where: { id: "site" } });
    const base = row ? normalize(row.data, DEFAULT_SETTINGS) : DEFAULT_SETTINGS;
    const accounts = (await planAccounts()).map((a) => ({ ...a, plan: accountModules(base, a, new Date()).planId }));
    const extras = checkExtras(form, base, accounts, me.name, new Date());
    if (!extras) return { ok: false, error: "failed" };
    const next = { ...form, extras };
    const result = await saveTrialPlans(applyForm(next, base), next, version, { id: me.id, name: me.name }, changeContext(accounts));
    if (result === "stale") return { ok: false, error: "stale" };
    revalidatePath("/settings/trial-plans");
    return { ok: true, result, data: await loadTrialPlans() };
  } catch (err) {
    console.error("trial and plans: save failed", err);
    return { ok: false, error: "failed" };
  }
}


// Account extras (design v105) can only be added or removed. Ones already
// saved keep what is stored; new ones get who added them and when from the
// server, and are checked again: a real account, a module its plan (as
// edited on this page) doesn't include, no second extra for the same
// module, and an end 30 or 90 days away or none.
function checkExtras(
  form: TrialPlansForm,
  base: SiteSettings,
  accounts: { id: string; plan: string }[],
  byName: string,
  now: Date,
): TrialPlansForm["extras"] | null {
  const today = cairoDay(now);
  const out: TrialPlansForm["extras"] = [];
  for (const x of form.extras) {
    const saved = base.extras.find((e) => e.id === x.id);
    if (saved) {
      out.push({ id: saved.id, acc: saved.brokerId, mod: saved.module, until: saved.until, by: saved.byName, note: saved.note, at: saved.createdAt });
      continue;
    }
    const acc = accounts.find((a) => a.id === x.acc);
    const plan = acc ? form.plans.find((p) => p.id === acc.plan) : undefined;
    const planMods = acc ? (plan ? formModules(plan.mods) : accountModules(base, { id: acc.id, planId: acc.plan, propertyKind: null }, now)) : null;
    const others = out.map((e) => ({ brokerId: e.acc, module: e.mod, until: e.until }));
    if (extraBlock({ brokerId: x.acc, module: x.mod }, planMods && { waAlerts: planMods.waAlerts, reviews: planMods.reviews, team: planMods.team }, others, today)) return null;
    const ok = x.until === "" || (x.until >= addDaysIso(today, 28) && x.until <= addDaysIso(today, 92));
    if (!ok || x.note.trim().length > 200) return null;
    out.push({ ...x, note: x.note.trim(), by: byName, at: now.toISOString() });
  }
  return out;
}
