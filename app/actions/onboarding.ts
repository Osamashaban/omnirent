"use server";

// Changes made from Ops › Onboarding (Claude Design Ops_Onboarding, v96):
// logging a check-in, recording an offline payment, extending a trial and
// changing the team owner. Every action checks again that the signed-in
// person's role has the Onboarding module: hiding a button is not a
// permission check. Each one answers with the page's fresh data.

import { revalidatePath } from "next/cache";
import { getCurrentUser, type CurrentUser } from "@/lib/auth";
import { canAct } from "@/lib/access";
import { isRowId } from "@/lib/action-args";
import { getLang } from "@/lib/lang";
import { calendarToday } from "@/lib/calendar-data";
import { ONBOARDING_DICTS } from "@/lib/onboarding-i18n";
import { EXTENSIONS, checkCheckin, checkPayment, expectedFor, type CheckinErrors, type PaymentErrors } from "@/lib/onboarding-rules";
import { onboardingPlans, loadOnboarding, saveCheckin, saveExtension, saveOwner, savePayment, voidPayment } from "@/lib/onboarding-data";
import { getSiteSettings } from "@/lib/site-settings";

export type OnboardingPage = Awaited<ReturnType<typeof loadOnboarding>>;
type Fail = { ok: false; error: "signedOut" | "failed" };
const signedOut: Fail = { ok: false, error: "signedOut" };
const failed: Fail = { ok: false, error: "failed" };

async function manager(): Promise<CurrentUser | null> {
  const user = await getCurrentUser();
  return user && canAct(user.actKeys, "onboarding") ? user : null;
}

// Design v106: recording and voiding payments is the Payments module, "view
// and act".
async function payer(): Promise<CurrentUser | null> {
  const user = await getCurrentUser();
  return user && canAct(user.actKeys, "payments") ? user : null;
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
  why?: unknown;
  sendReceipt?: unknown;
}): Promise<{ ok: true; data: OnboardingPage; wasPaused: boolean; receipt: "sent" | "off" | "failed" } | { ok: false; errors: PaymentErrors } | Fail> {
  const me = await payer();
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
    why: text(input.why, 500),
  };
  const site = await getSiteSettings();
  const expected = expectedFor(f, site.plans.map((p) => ({ id: p.id, pricePerUnit: p.pricePerUnit })), site.annualDiscountPercent);
  const errors = checkPayment(f, (await onboardingPlans()).map((p) => p.id), calendarToday(), ONBOARDING_DICTS[await getLang()], expected);
  if (Object.keys(errors).length) return { ok: false, errors };
  const saved = await savePayment(input.brokerId, { id: me.id, name: me.name }, { ...f, sendReceipt: input.sendReceipt === true });
  if (!saved) return failed;
  return { ok: true, data: await fresh(), wasPaused: saved.wasPaused, receipt: saved.receipt };
}

export async function voidOfflinePayment(input: { brokerId: unknown; paymentId: unknown; reason: unknown }): Promise<{ ok: true; data: OnboardingPage } | { ok: false; errors: { reason: string } } | Fail> {
  const me = await payer();
  if (!me) return signedOut;
  if (!isRowId(input?.brokerId) || !isRowId(input?.paymentId)) return failed;
  const reason = text(input.reason, 500);
  if (!reason.trim()) return { ok: false, errors: { reason: ONBOARDING_DICTS[await getLang()].errVoid } };
  if (!(await voidPayment(input.brokerId, input.paymentId, { id: me.id, name: me.name }, reason))) return failed;
  return { ok: true, data: await fresh() };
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
