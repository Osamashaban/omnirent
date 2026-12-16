"use server";

// Changes made from Settings › Users and Settings › Roles. Every action checks
// again that the signed-in person's role has the "Users and roles" module:
// hiding a button is not a permission check.

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { getCurrentUser, signOutEverywhere, type CurrentUser } from "@/lib/auth";
import { canAct, roleWithinAccess, type AccessLevel } from "@/lib/access";
import { SUPER_ADMIN_ROLE_ID } from "@/lib/modules";
import { canApproveInvite, canCancelInvite, checkInviteEmail, checkUserChange, roleCanBeDeleted, roleIsProtected } from "@/lib/user-rules";
import { writeOpsLog } from "@/lib/ops-log";
import { looksLikeEmail, normalizeEmail } from "@/lib/login-rules";
import { hashSecret, newSecret } from "@/lib/tokens";
import { baseUrl } from "@/lib/request-info";
import { sendEmail } from "@/lib/email";
import { inviteEmail } from "@/lib/email-templates";
import { getLang } from "@/lib/lang";

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

async function requireManager(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user || !canAct(user.actKeys, "users_roles")) throw new Error("Not allowed");
  return user;
}

const isSuperAdmin = (u: CurrentUser) => u.roleId === SUPER_ADMIN_ROLE_ID;

// A role's access, module key -> "view" | "act".
async function roleLevels(roleId: string): Promise<Record<string, AccessLevel>> {
  const grants = await prisma.roleModule.findMany({ where: { roleId }, include: { module: true } });
  return Object.fromEntries(grants.map((g) => [g.module.key, g.level === "view" ? "view" : "act"]));
}

// "Nobody grants more than they have", and only a Super Admin grants Super
// Admin (design v106).
async function mayGrant(actor: CurrentUser, roleId: string): Promise<boolean> {
  if (isSuperAdmin(actor)) return true;
  if (roleId === SUPER_ADMIN_ROLE_ID) return false;
  return roleWithinAccess(await roleLevels(roleId), actor.levels, false);
}

async function activeSuperAdminCount() {
  return prisma.user.count({ where: { roleId: SUPER_ADMIN_ROLE_ID, status: "ACTIVE" } });
}

async function sendInvite(userId: string, inviter: CurrentUser) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { role: true } });
  const now = new Date();
  const secret = newSecret();
  await prisma.$transaction([
    // Resending cancels the older link.
    prisma.passwordResetToken.updateMany({
      where: { userId, type: "INVITE", usedAt: null },
      data: { usedAt: now },
    }),
    prisma.passwordResetToken.create({
      data: { type: "INVITE", userId, tokenHash: hashSecret(secret), expiresAt: new Date(now.getTime() + INVITE_TTL_MS) },
    }),
    prisma.user.update({ where: { id: userId }, data: { invitedAt: now, invitedById: inviter.id } }),
  ]);
  await sendEmail(
    inviteEmail({
      lang: await getLang(),
      to: user.email,
      firstName: user.name.split(" ")[0],
      inviterName: inviter.name,
      roleName: user.role.name,
      link: `${await baseUrl()}/accept-invite?token=${secret}`,
    }),
  );
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export type UserFormState = {
  done?: { kind: "invited" | "saved" | "requested"; email: string; userId: string; at: number };
  values?: { name: string; email: string; roleId: string };
  nameError?: "enterName";
  emailError?: "enterEmail" | "enterValidEmail" | "emailTaken" | "outsideDomain";
  roleError?: "chooseRole" | "roleTooHigh";
  formError?: "cannotChangeSelf" | "lastSuperAdmin" | "somethingWrong" | "userTooHigh";
};

export async function inviteUser(_prev: UserFormState, form: FormData): Promise<UserFormState> {
  const actor = await requireManager();
  const name = String(form.get("name") ?? "").trim();
  const email = normalizeEmail(String(form.get("email") ?? ""));
  const roleId = String(form.get("roleId") ?? "");
  const state: UserFormState = { values: { name, email, roleId } };

  if (!name) state.nameError = "enterName";
  if (!email) state.emailError = "enterEmail";
  else if (!looksLikeEmail(email)) state.emailError = "enterValidEmail";
  const role = roleId ? await prisma.role.findUnique({ where: { id: roleId } }) : null;
  if (!role) state.roleError = "chooseRole";
  else if (!(await mayGrant(actor, roleId))) state.roleError = "roleTooHigh";
  if (!state.emailError && (await prisma.user.findUnique({ where: { email } }))) state.emailError = "emailTaken";
  const domain = state.emailError ? "ok" : checkInviteEmail(email, isSuperAdmin(actor));
  if (domain === "outsideDomain") state.emailError = "outsideDomain";
  if (state.nameError || state.emailError || state.roleError) return state;

  if (domain === "needsApproval") {
    // Nothing is sent until a different Super Admin approves it.
    const user = await prisma.user.create({
      data: { name, email, roleId, status: "INVITED", approvalNeeded: true, requestedById: actor.id, requestedByName: actor.name },
    });
    await writeOpsLog(actor, "inviteRequest", { email, role: role!.name });
    revalidatePath("/settings", "layout");
    return { done: { kind: "requested", email, userId: user.id, at: Date.now() } };
  }

  const user = await prisma.user.create({ data: { name, email, roleId, status: "INVITED" } });
  await sendInvite(user.id, actor);
  await writeOpsLog(actor, "invite", { email, role: role!.name });
  revalidatePath("/settings", "layout");
  return { done: { kind: "invited", email, userId: user.id, at: Date.now() } };
}

export async function updateUser(_prev: UserFormState, form: FormData): Promise<UserFormState> {
  const actor = await requireManager();
  const userId = String(form.get("userId") ?? "");
  const name = String(form.get("name") ?? "").trim();
  const roleId = String(form.get("roleId") ?? "");
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) return { formError: "somethingWrong" };
  const state: UserFormState = { values: { name, email: target.email, roleId } };

  if (!name) state.nameError = "enterName";
  const role = roleId ? await prisma.role.findUnique({ where: { id: roleId } }) : null;
  if (!role) state.roleError = "chooseRole";
  else if (roleId !== target.roleId && !(await mayGrant(actor, roleId))) state.roleError = "roleTooHigh";
  if (state.nameError || state.roleError) return state;
  // Nobody changes someone whose access is above their own.
  if (target.id !== actor.id && !(await mayGrant(actor, target.roleId))) return { ...state, formError: "userTooHigh" };

  const ruleError = checkUserChange({
    actorId: actor.id,
    target,
    newRoleId: roleId,
    activeSuperAdminCount: await activeSuperAdminCount(),
  });
  if (ruleError) return { ...state, formError: ruleError };

  await prisma.user.update({ where: { id: userId }, data: { name, roleId } });
  if (roleId !== target.roleId) await writeOpsLog(actor, "userRole", { email: target.email, role: role!.name });
  revalidatePath("/settings", "layout");
  return { done: { kind: "saved", email: target.email, userId, at: Date.now() } };
}

export type RowActionResult = {
  ok: boolean;
  message?: "userDeactivated" | "userReactivated" | "inviteResent" | "inviteApproved" | "inviteCancelled";
  error?: "cannotChangeSelf" | "lastSuperAdmin" | "somethingWrong" | "userTooHigh" | "approveOwnRequest";
  email?: string;
};

export async function setUserActive(userId: string, active: boolean): Promise<RowActionResult> {
  const actor = await requireManager();
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) return { ok: false, error: "somethingWrong" };
  if (!(await mayGrant(actor, target.roleId))) return { ok: false, error: "userTooHigh" };

  const ruleError = checkUserChange({
    actorId: actor.id,
    target,
    newStatus: active ? "ACTIVE" : "DEACTIVATED",
    activeSuperAdminCount: await activeSuperAdminCount(),
  });
  if (ruleError) return { ok: false, error: ruleError };

  if (active) {
    // Someone who never accepted their invite goes back to "invited".
    await prisma.user.update({ where: { id: userId }, data: { status: target.passwordHash ? "ACTIVE" : "INVITED" } });
  } else {
    await prisma.user.update({ where: { id: userId }, data: { status: "DEACTIVATED" } });
    await signOutEverywhere(userId);
  }
  await writeOpsLog(actor, active ? "userEnabled" : "userDisabled", { email: target.email });
  revalidatePath("/settings", "layout");
  return { ok: true, message: active ? "userReactivated" : "userDeactivated", email: target.email };
}

export async function resendInvite(userId: string): Promise<RowActionResult> {
  const actor = await requireManager();
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target || target.status !== "INVITED" || target.approvalNeeded) return { ok: false, error: "somethingWrong" };
  if (!(await mayGrant(actor, target.roleId))) return { ok: false, error: "userTooHigh" };
  await sendInvite(userId, actor);
  revalidatePath("/settings", "layout");
  return { ok: true, message: "inviteResent", email: target.email };
}

// A second Super Admin approves an invite to an outside email; only then is
// the invite sent (design v106).
export async function approveInvite(userId: string): Promise<RowActionResult> {
  const actor = await requireManager();
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) return { ok: false, error: "somethingWrong" };
  if (target.approvalNeeded && target.requestedById === actor.id) return { ok: false, error: "approveOwnRequest" };
  if (!canApproveInvite({ id: actor.id, isSuperAdmin: isSuperAdmin(actor) }, target)) return { ok: false, error: "somethingWrong" };
  await prisma.user.update({ where: { id: userId }, data: { approvalNeeded: false } });
  await sendInvite(userId, actor);
  await writeOpsLog(actor, "inviteApproved", { email: target.email });
  revalidatePath("/settings", "layout");
  return { ok: true, message: "inviteApproved", email: target.email };
}

// Cancelling a pending invite removes it, and its link stops working (the
// link's token goes with it). Anyone who ever signed in is disabled instead.
export async function cancelInvite(userId: string): Promise<RowActionResult> {
  const actor = await requireManager();
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target || !canCancelInvite({ status: target.status, hasPassword: !!target.passwordHash })) return { ok: false, error: "somethingWrong" };
  if (!(await mayGrant(actor, target.roleId))) return { ok: false, error: "userTooHigh" };
  await prisma.user.delete({ where: { id: userId } });
  await writeOpsLog(actor, "inviteCancelled", { email: target.email });
  revalidatePath("/settings", "layout");
  return { ok: true, message: "inviteCancelled", email: target.email };
}

// ---------------------------------------------------------------------------
// Roles
// ---------------------------------------------------------------------------

export type RoleFormState = {
  done?: { at: number; roleId: string; name: string };
  values?: { name: string; moduleIds: string[] };
  nameError?: "enterRoleName" | "roleNameTaken";
  modulesError?: "pickOneModule" | "roleTooHigh";
  formError?: "somethingWrong";
};

export async function saveRole(_prev: RoleFormState, form: FormData): Promise<RoleFormState> {
  const actor = await requireManager();
  const roleId = String(form.get("roleId") ?? "") || null;
  const name = String(form.get("name") ?? "").trim();
  const requested = form.getAll("moduleIds").map(String);
  const modules = await prisma.module.findMany({ where: { id: { in: requested } } });
  const moduleIds = modules.map((m) => m.id);
  const state: RoleFormState = { values: { name, moduleIds } };

  if (roleId && roleIsProtected(roleId)) return { ...state, formError: "somethingWrong" };
  if (!name) state.nameError = "enterRoleName";
  else {
    const clash = await prisma.role.findFirst({ where: { name: { equals: name, mode: "insensitive" }, NOT: roleId ? { id: roleId } : undefined } });
    if (clash) state.nameError = "roleNameTaken";
  }
  if (moduleIds.length === 0) state.modulesError = "pickOneModule";
  // Each module is "view" or "view and act" (design v106); "act" if not said.
  const levelOf = (id: string): AccessLevel => (String(form.get(`level:${id}`) ?? "act") === "view" ? "view" : "act");
  const levels = Object.fromEntries(modules.map((m) => [m.key, levelOf(m.id)])) as Record<string, AccessLevel>;
  if (!state.modulesError && !isSuperAdmin(actor)) {
    // Nobody saves a role with more access than their own, or edits one
    // that already has more.
    const tooHigh = !roleWithinAccess(levels, actor.levels, false) || (roleId ? !(await mayGrant(actor, roleId)) : false);
    if (tooHigh) state.modulesError = "roleTooHigh";
  }
  if (state.nameError || state.modulesError) return state;

  const saved = await prisma.$transaction(async (tx) => {
    const role = roleId
      ? await tx.role.update({ where: { id: roleId }, data: { name } })
      : await tx.role.create({ data: { name } });
    await tx.roleModule.deleteMany({ where: { roleId: role.id } });
    await tx.roleModule.createMany({ data: moduleIds.map((moduleId) => ({ roleId: role.id, moduleId, level: levelOf(moduleId) })) });
    return role;
  });
  await writeOpsLog(actor, "roleSaved", { role: saved.name });
  revalidatePath("/settings", "layout");
  return { done: { at: Date.now(), roleId: saved.id, name: saved.name } };
}

export async function deleteRole(roleId: string): Promise<{ ok: boolean; userCount?: number }> {
  const actor = await requireManager();
  const userCount = await prisma.user.count({ where: { roleId } });
  if (!roleCanBeDeleted(roleId, userCount)) return { ok: false, userCount };
  if (!(await mayGrant(actor, roleId))) return { ok: false };
  const role = await prisma.role.delete({ where: { id: roleId } });
  await writeOpsLog(actor, "roleDeleted", { role: role.name });
  revalidatePath("/settings", "layout");
  return { ok: true };
}
