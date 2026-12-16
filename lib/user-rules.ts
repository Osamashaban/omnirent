// ---------------------------------------------------------------------------
// Protections on the Users and Roles tabs, kept free of the database so they
// can be tested directly. The server actions call these before every change.
//
// - Nobody can change their own role or deactivate themselves.
// - The last active Super Admin can't be deactivated or moved to another role,
//   so there is always someone who can manage users.
// - Super Admin itself can't be renamed, edited or deleted.
// - A role can only be deleted when nobody has it.
// ---------------------------------------------------------------------------

import { SUPER_ADMIN_ROLE_ID } from "./modules.ts";

export type UserChange = {
  actorId: string;
  target: { id: string; roleId: string; status: "INVITED" | "ACTIVE" | "DEACTIVATED" };
  newRoleId?: string;
  newStatus?: "ACTIVE" | "DEACTIVATED";
  // Active users who currently have the Super Admin role.
  activeSuperAdminCount: number;
};

export type RuleError = "cannotChangeSelf" | "lastSuperAdmin";

export function checkUserChange(change: UserChange): RuleError | null {
  const { actorId, target, newRoleId, newStatus, activeSuperAdminCount } = change;
  const rolesChanges = newRoleId !== undefined && newRoleId !== target.roleId;
  const deactivates = newStatus === "DEACTIVATED" && target.status !== "DEACTIVATED";

  if (target.id === actorId && (rolesChanges || deactivates)) return "cannotChangeSelf";

  const isActiveSuperAdmin = target.roleId === SUPER_ADMIN_ROLE_ID && target.status === "ACTIVE";
  if (isActiveSuperAdmin && (rolesChanges || deactivates) && activeSuperAdminCount <= 1) return "lastSuperAdmin";

  return null;
}

export function roleIsProtected(roleId: string): boolean {
  return roleId === SUPER_ADMIN_ROLE_ID;
}

export function roleCanBeDeleted(roleId: string, userCount: number): boolean {
  return !roleIsProtected(roleId) && userCount === 0;
}

// ---------------------------------------------------------------------------
// Design v106 (Ops_Access_Payments, Samer's audit)
//
// - Internal users use @getomnirent.com. Only a Super Admin can invite an
//   outside email, and that invite waits until a DIFFERENT Super Admin
//   approves it.
// - Only a Super Admin grants Super Admin; nobody grants a role with more
//   access than their own (roleWithinAccess in lib/access.ts).
// - A pending invite can be cancelled; real users are disabled, never deleted.
// ---------------------------------------------------------------------------

export const COMPANY_DOMAIN = "getomnirent.com";

export function isCompanyEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith(`@${COMPANY_DOMAIN}`);
}

export type InviteCheck = "ok" | "needsApproval" | "outsideDomain";

export function checkInviteEmail(email: string, actorIsSuperAdmin: boolean): InviteCheck {
  if (isCompanyEmail(email)) return "ok";
  return actorIsSuperAdmin ? "needsApproval" : "outsideDomain";
}

export function canApproveInvite(actor: { id: string; isSuperAdmin: boolean }, invite: { approvalNeeded: boolean; requestedById: string | null; status: string }): boolean {
  return actor.isSuperAdmin && invite.approvalNeeded && invite.status === "INVITED" && !!invite.requestedById && invite.requestedById !== actor.id;
}

// Only an invite nobody accepted yet can be cancelled (and so removed): it
// has no history. Anyone who ever set a password is disabled instead.
export function canCancelInvite(target: { status: string; hasPassword: boolean }): boolean {
  return target.status === "INVITED" && !target.hasPassword;
}
