"use server";

// Changes made from Ops › Onboarding (Claude Design Ops_Onboarding, v96):
// logging a check-in, recording an offline payment, extending a trial and
// changing the team owner. Every action checks again that the signed-in
// person's role has the Onboarding module: hiding a button is not a
// permission check. Each one answers with the page's fresh data.

import { revalidatePath } from "next/cache";
import { getCurrentUser, type CurrentUser } from "@/lib/auth";
import { canAccess } from "@/lib/access";
import { isRowId } from "@/lib/action-args";
import { getLang } from "@/lib/lang";
import { calendarToday } from "@/lib/calendar-data";
import { ONBOARDING_DICTS } from "@/lib/onboarding-i18n";
import { EXTENSIONS, checkCheckin, checkPayment, type CheckinErrors, type PaymentErrors } from "@/lib/onboarding-rules";
import { onboardingPlans, loadOnboarding, saveCheckin, saveExtension, saveOwner, savePayment } from "@/lib/onboarding-data";

export type OnboardingPage = Awaited<ReturnType<typeof loadOnboarding>>;
type Fail = { ok: false; error: "signedOut" | "failed" };
const signedOut: Fail = { ok: false, error: "signedOut" };
const failed: Fail = { ok: false, error: "failed" };

async function manager(): Promise<CurrentUser | null> {
  const user = await getCurrentUser();
  return user && canAccess(user.moduleKeys, "onboarding") ? user : null;
}

async function fresh(): Promise<OnboardingPage> {
  revalidatePath("/onboarding");
  return loadOnboarding(await getLang());
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

export async function logCheckin(input: {
  brokerId: unknown;
  kind: unknown;
  out: unknown;
  note: unknown;
}): Promise<{ ok: true; data: OnboardingPage } | { ok: false; errors: CheckinErrors } | Fail> {
  const me = await manager();
  if (!me) return signedOut;
  if (!isRowId(input?.brokerId)) return failed;
  const f = { kind: text(input.kind, 10), out: text(input.out, 10), note: text(input.note, 1000) };
  const errors = checkCheckin(f, ONBOARDING_DICTS[await getLang()]);
  if (Object.keys(errors).length) return { ok: false, errors };
  if (!(await saveCheckin(input.brokerId, { id: me.id, name: me.name }, f))) return failed;
  return { ok: true, data: await fresh() };
}

export async function recordPayment(input: {
  brokerId: unknown;
  plan: unknown;
  units: unknown;
  months: unknown;
  amount: unknown;
  paidOn: unknown;
  method: unknown;
  ref: unknown;
}): Promise<{ ok: true; data: OnboardingPage; wasPaused: boolean } | { ok: false; errors: PaymentErrors } | Fail> {
  const me = await manager();
  if (!me) return signedOut;
  if (!isRowId(input?.brokerId)) return failed;
  const f = {
    plan: text(input.plan, 20),
    units: text(input.units, 10),
    months: text(input.months, 3),
    amount: text(input.amount, 15),
    paidOn: text(input.paidOn, 10),
    method: text(input.method, 10),
    ref: text(input.ref, 100),
  };
  const errors = checkPayment(f, (await onboardingPlans()).map((p) => p.id), calendarToday(), ONBOARDING_DICTS[await getLang()]);
  if (Object.keys(errors).length) return { ok: false, errors };
  const saved = await savePayment(input.brokerId, { id: me.id, name: me.name }, f);
  if (!saved) return failed;
  return { ok: true, data: await fresh(), wasPaused: saved.wasPaused };
}

export async function extendTrial(input: { brokerId: unknown; days: unknown }): Promise<{ ok: true; data: OnboardingPage; wasPaused: boolean } | Fail> {
  const me = await manager();
  if (!me) return signedOut;
  if (!isRowId(input?.brokerId)) return failed;
  const days = Number(input.days);
  if (!(EXTENSIONS as readonly number[]).includes(days)) return failed;
  const saved = await saveExtension(input.brokerId, { id: me.id, name: me.name }, days);
  if (!saved) return failed;
  return { ok: true, data: await fresh(), wasPaused: saved.wasPaused };
}

export async function setTeamOwner(input: { brokerId: unknown; ownerId: unknown }): Promise<{ ok: true; data: OnboardingPage } | Fail> {
  const me = await manager();
  if (!me) return signedOut;
  if (!isRowId(input?.brokerId)) return failed;
  const ownerId = input.ownerId === "" || input.ownerId === null ? null : isRowId(input.ownerId) ? input.ownerId : undefined;
  if (ownerId === undefined) return failed;
  if (!(await saveOwner(input.brokerId, ownerId))) return failed;
  return { ok: true, data: await fresh() };
}
