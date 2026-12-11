"use server";

// Changes made from the broker Account settings page (Claude Design
// App_Account_Settings, v102 + v103). Every action looks up the signed-in
// person again, checks their role allows it (hiding a button is not a
// permission check), and only touches their own company's data.

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { BROKER_SESSION_COOKIE, getCurrentBroker, type CurrentBroker } from "@/lib/broker-auth";
import { getLang } from "@/lib/lang";
import { hashSecret } from "@/lib/tokens";
import { requestCallback } from "@/lib/onboarding-data";
import { TEAM_DICTS } from "@/lib/team-i18n";
import { allows, readAccessInput, type Area } from "@/lib/team-rules";
import {
  cancelInvite,
  closeAccount,
  deleteRole,
  inviteMember,
  loadSettings,
  removeMember,
  resendInvite,
  saveProfile,
  saveRole,
  sendPasswordLink,
  sendTransferCode,
  setMemberActive,
  signOutOtherDevices,
  transferOwnership,
  updateMember,
  type Actor,
  type SettingsData,
  type TeamResult,
} from "@/lib/team-data";
import type { MemberForm, RoleForm } from "@/lib/team-rules";

type Fail = { ok: false; error: "signedOut" | "notAllowed" | "failed" };
type Result = (TeamResult & { data?: SettingsData }) | Fail;
const signedOut: Fail = { ok: false, error: "signedOut" };

function actorOf(current: CurrentBroker): Actor {
  return { user: current.user, brokerId: current.broker.id, companyName: current.broker.companyName, access: current.access };
}

function can(current: CurrentBroker, area: Area, level: "view" | "edit"): boolean {
  return allows(current.access.areas, area, level);
}

// After a change: the page's fresh data, read as the same person.
async function after(result: TeamResult): Promise<Result> {
  revalidatePath("/broker/settings");
  if (!result.ok) return result;
  const current = await getCurrentBroker();
  if (!current) return result;
  return { ...result, data: await loadSettings(current, await getLang()) };
}

function readMember(input: unknown): MemberForm {
  const r = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  return {
    name: str(r.name, 120),
    mobile: str(r.mobile, 30),
    email: str(r.email, 254),
    roleId: str(r.roleId, 40),
    mode: r.mode === "some" ? "some" : "all",
    propertyIds: Array.isArray(r.propertyIds) ? r.propertyIds.filter((x): x is string => typeof x === "string").slice(0, 500) : [],
    auto: r.auto === true,
  };
}

function readRole(input: unknown): RoleForm {
  const r = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  return {
    name: typeof r.name === "string" ? r.name.slice(0, 60) : "",
    access: readAccessInput(r.access),
    seesMoney: r.seesMoney === true,
    seesContacts: r.seesContacts === true,
  };
}

export async function reloadSettings(): Promise<{ ok: true; data: SettingsData } | Fail> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  return { ok: true, data: await loadSettings(current, await getLang()) };
}

export async function inviteTeamMember(input: unknown): Promise<Result> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  if (!can(current, "team", "edit")) return { ok: false, error: "notAllowed" };
  return after(await inviteMember(actorOf(current), readMember(input), await getLang()));
}

export async function saveTeamMember(id: unknown, input: unknown): Promise<Result> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  if (!can(current, "team", "edit")) return { ok: false, error: "notAllowed" };
  return after(await updateMember(actorOf(current), id, readMember(input), await getLang()));
}

export async function resendTeamInvite(id: unknown): Promise<Result> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  if (!can(current, "team", "edit")) return { ok: false, error: "notAllowed" };
  return after(await resendInvite(actorOf(current), id, await getLang()));
}

export async function cancelTeamInvite(id: unknown): Promise<Result> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  if (!can(current, "team", "edit")) return { ok: false, error: "notAllowed" };
  return after(await cancelInvite(actorOf(current), id, await getLang()));
}

export async function setTeamMemberActive(id: unknown, active: unknown): Promise<Result> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  if (!can(current, "team", "edit")) return { ok: false, error: "notAllowed" };
  if (typeof active !== "boolean") return { ok: false, error: "failed" };
  return after(await setMemberActive(actorOf(current), id, active, await getLang()));
}

export async function removeTeamMember(id: unknown): Promise<Result> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  if (!can(current, "team", "edit")) return { ok: false, error: "notAllowed" };
  return after(await removeMember(actorOf(current), id, await getLang()));
}

export async function saveTeamRole(id: unknown, input: unknown): Promise<Result> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  if (!can(current, "team", "edit")) return { ok: false, error: "notAllowed" };
  return after(await saveRole(actorOf(current), id, readRole(input), await getLang()));
}

export async function deleteTeamRole(id: unknown): Promise<Result> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  if (!can(current, "team", "edit")) return { ok: false, error: "notAllowed" };
  return after(await deleteRole(actorOf(current), id, await getLang()));
}

export async function sendOwnershipCode(): Promise<{ ok: true; toast: string } | { ok: false; error: string }> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  if (current.access.kind !== "owner") return { ok: false, error: "notAllowed" };
  return sendTransferCode(actorOf(current), await getLang());
}

export async function transferTeamOwnership(toId: unknown, code: unknown): Promise<Result> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  if (current.access.kind !== "owner") return { ok: false, error: "notAllowed" };
  return after(await transferOwnership(actorOf(current), toId, code, await getLang()));
}

export async function closeTeamAccount(typed: unknown): Promise<TeamResult | Fail> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  if (current.access.kind !== "owner") return { ok: false, error: "notAllowed" };
  // closeAccount deletes every session of the company in the database, so the
  // cookie is already dead. Clearing it here would make Next.js re-render this
  // page at once and jump to sign-in before the "account closed" panel shows.
  return closeAccount(actorOf(current), typed, await getLang());
}

export async function askBillingCall(): Promise<{ ok: true; toast: string } | Fail> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  if (!can(current, "bill", "view")) return { ok: false, error: "notAllowed" };
  await requestCallback(current.broker.id, { id: current.user.id, name: current.user.name });
  return { ok: true, toast: TEAM_DICTS[await getLang()].tCall };
}

export async function saveMyProfile(input: { name: unknown; mobile: unknown }): Promise<Result> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  return after(await saveProfile(actorOf(current), input ?? { name: "", mobile: "" }, await getLang()));
}

export async function sendMyPasswordLink(): Promise<Result> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  return sendPasswordLink(actorOf(current), await getLang());
}

export async function signOutMyOtherDevices(): Promise<Result> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  const secret = (await cookies()).get(BROKER_SESSION_COOKIE)?.value ?? "";
  return signOutOtherDevices(actorOf(current), hashSecret(secret), await getLang());
}
