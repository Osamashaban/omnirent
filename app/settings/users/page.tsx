import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { canAccess, canAct } from "@/lib/access";
import { getDict } from "@/lib/lang";
import { formatLastLogin } from "@/lib/dates";
import { moduleName } from "@/lib/i18n";
import { SUPER_ADMIN_ROLE_ID } from "@/lib/modules";
import { roleWithinAccess, type AccessLevel } from "@/lib/access";
import { canApproveInvite, canCancelInvite } from "@/lib/user-rules";
import { readOpsLog } from "@/lib/ops-log";
import { formatDateTime } from "@/lib/dates";
import { AppShell } from "@/components/ops/AppShell";
import { NoAccess } from "@/components/ops/PageStates";
import { SettingsHeader } from "@/components/ops/SettingsHeader";
import { UsersView, type UserRow } from "./UsersView";

export const metadata: Metadata = { title: "Omnirent Ops · Users" };

type Props = { searchParams: Promise<{ q?: string; role?: string; status?: string }> };

const STATUSES = ["ACTIVE", "INVITED", "DEACTIVATED"] as const;

export default async function UsersPage({ searchParams }: Props) {
  const me = await getCurrentUser();
  if (!me) redirect("/login");
  const [{ lang, t }, params] = await Promise.all([getDict(), searchParams]);

  if (!canAccess(me.moduleKeys, "users_roles")) {
    return (
      <AppShell user={me} lang={lang} t={t} active="users" back="/settings/users" title={t.usersAndRoles}>
        <NoAccess t={t} roleName={me.roleName} />
      </AppShell>
    );
  }

  const [users, roles, log] = await Promise.all([
    prisma.user.findMany({ include: { role: true }, orderBy: { name: "asc" } }),
    prisma.role.findMany({
      orderBy: { createdAt: "asc" },
      include: { modules: { include: { module: true }, orderBy: { module: { sortOrder: "asc" } } } },
    }),
    readOpsLog(lang, { kinds: ["invite", "inviteRequest", "inviteApproved", "inviteCancelled", "userRole", "userDisabled", "userEnabled", "roleSaved", "roleDeleted"] }, 30),
  ]);

  // Design v106: what this person may grant and change.
  const iAmSuper = me.roleId === SUPER_ADMIN_ROLE_ID;
  const mayAct = canAct(me.actKeys, "users_roles");
  const levelsOf = (r: (typeof roles)[number]) =>
    Object.fromEntries(r.modules.map((g) => [g.module.key, g.level === "view" ? "view" : "act"])) as Record<string, AccessLevel>;
  const grantable = new Set(
    roles.filter((r) => iAmSuper || (r.id !== SUPER_ADMIN_ROLE_ID && roleWithinAccess(levelsOf(r), me.levels, false))).map((r) => r.id),
  );

  const q = (params.q ?? "").trim().toLowerCase();
  const roleFilter = roles.some((r) => r.id === params.role) ? params.role! : "";
  const statusFilter = (STATUSES as readonly string[]).includes(params.status ?? "") ? params.status! : "";
  const filtered = users.filter(
    (u) =>
      (!q || u.name.toLowerCase().includes(q) || u.email.includes(q)) &&
      (!roleFilter || u.roleId === roleFilter) &&
      (!statusFilter || u.status === statusFilter),
  );

  const activeSuperAdmins = users.filter((u) => u.roleId === SUPER_ADMIN_ROLE_ID && u.status === "ACTIVE").length;
  const rows: UserRow[] = filtered.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    roleId: u.roleId,
    roleName: u.role.name,
    status: u.status,
    lastLogin: formatLastLogin(u.lastLoginAt, lang, t),
    isMe: u.id === me.id,
    isLastSuperAdmin: u.roleId === SUPER_ADMIN_ROLE_ID && u.status === "ACTIVE" && activeSuperAdmins <= 1,
    approval: u.approvalNeeded && u.status === "INVITED",
    canApprove: mayAct && canApproveInvite({ id: me.id, isSuperAdmin: iAmSuper }, u),
    canCancel: canCancelInvite({ status: u.status, hasPassword: !!u.passwordHash }),
    canManage: mayAct && grantable.has(u.roleId),
  }));
  const roleOptions = roles.map((r) => ({
    id: r.id,
    name: r.name,
    modules: r.modules.map((g) => moduleName(t, g.module)).join(lang === "ar" ? "، " : ", "),
    grantable: grantable.has(r.id),
  }));

  const query = new URLSearchParams(Object.entries({ q: params.q ?? "", role: roleFilter, status: statusFilter }).filter(([, v]) => v));
  const back = `/settings/users${query.size ? `?${query}` : ""}`;

  return (
    <AppShell user={me} lang={lang} t={t} active="users" back={back} title={t.usersAndRoles}>
      <SettingsHeader t={t} active="users" userCount={users.length} roleCount={roles.length} />
      <UsersView
        lang={lang}
        rows={rows}
        totalUsers={users.length}
        roles={roleOptions}
        filters={{ q: params.q ?? "", role: roleFilter, status: statusFilter }}
        iAmSuper={iAmSuper}
        canAct={mayAct}
        log={log.map((l) => ({ d: formatDateTime(l.at, lang), w: l.by, t: l.text }))}
      />
    </AppShell>
  );
}
