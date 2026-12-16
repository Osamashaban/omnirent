// ---------------------------------------------------------------------------
// The one rule for "may this person use this module?".
//
// A role may use exactly the modules it has been granted, and nothing else.
// Every role, Super Admin included, follows this same rule.
// ---------------------------------------------------------------------------

import type { ModuleKey } from "./modules";

export function canAccess(
  grantedModuleKeys: readonly string[] | null | undefined,
  module: ModuleKey | (string & {}),
): boolean {
  if (!grantedModuleKeys) return false;
  return grantedModuleKeys.includes(module);
}

// Design v106: each granted module is either "view" (sees the page) or "act"
// (records payments, suspends accounts, edits). Every change an Ops person
// makes checks this, not canAccess.
export function canAct(
  actModuleKeys: readonly string[] | null | undefined,
  module: ModuleKey | (string & {}),
): boolean {
  if (!actModuleKeys) return false;
  return actModuleKeys.includes(module);
}

export type AccessLevel = "none" | "view" | "act";
const RANK: Record<AccessLevel, number> = { none: 0, view: 1, act: 2 };

// "Nobody grants more than they have": a role may be given (to a user) or
// saved (in the role editor) only if, module by module, it has no more
// access than the person doing it. Super Admins may grant anything.
export function roleWithinAccess(
  role: Readonly<Record<string, AccessLevel>>,
  mine: Readonly<Record<string, AccessLevel>>,
  iAmSuperAdmin: boolean,
): boolean {
  if (iAmSuperAdmin) return true;
  return Object.entries(role).every(([k, lv]) => RANK[lv] <= RANK[mine[k] ?? "none"]);
}
