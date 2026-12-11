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
import { applyForm, checkForm, normalize, validate, type FormErrors } from "@/lib/trial-plans-rules";
import { DEFAULT_SETTINGS, loadTrialPlans, saveTrialPlans } from "@/lib/site-settings";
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
    const result = await saveTrialPlans(applyForm(form, base), form, version, { id: me.id, name: me.name });
    if (result === "stale") return { ok: false, error: "stale" };
    revalidatePath("/settings/trial-plans");
    return { ok: true, result, data: await loadTrialPlans() };
  } catch (err) {
    console.error("trial and plans: save failed", err);
    return { ok: false, error: "failed" };
  }
}

