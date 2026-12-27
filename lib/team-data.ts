// Account settings (Claude Design App_Account_Settings, v102 + v103): the
// team, roles, ownership, plan and billing, and the signed-in person's
// profile. Everything is scoped to one broker company; the caller passes the
// signed-in person, never ids from the browser for the company.

import { randomInt, timingSafeEqual } from "node:crypto";
import type { BrokerRole, BrokerUser, Prisma } from "@prisma/client";
import { prisma } from "./db";
import { hashSecret, newSecret } from "./tokens";
import { BROKER_INVITE_TTL_MS, BROKER_RESET_TTL_MS, brokerLinkBase, formatMobile } from "./broker-rules";
import { sendEmail } from "./email";
import { brokerResetEmail, teamInviteEmail } from "./broker-emails";
import { baseUrl } from "./request-info";
import { deliverCode } from "./signup-codes";
import { CODE_LOCK_MS, CODE_MAX_WRONG, CODE_TTL_MS, newCode, sendDecision, CODE_SEND_WINDOW_MS } from "./signup-rules";
import { getSiteSettings } from "./site-settings";
import { whatsappDisplay, whatsappLinkFor } from "./trial-plans-rules";
import { MODULES, accountModules, teamFull, type AccountModules } from "./plan-modules";
import { RESET_DICTS, RESET_LINKS_PER_HOUR } from "./reset-link-rules";
import { stopLink } from "./channel-data";
import { TEAM_DICTS, fill, type TeamDict, type TeamLang } from "./team-i18n";
import {
  AREAS,
  DEFAULT_ROLES,
  allows,
  checkMember,
  checkRole,
  closeConfirmed,
  egyptMobile,
  formatEgp,
  isFixedKind,
  localMobile,
  logText,
  logWhen,
  longDate,
  memberLine,
  people,
  propsLabel,
  readAccess,
  roleDesc,
  roleName,
  type AccessMap,
  type MemberErrors,
  type MemberForm,
  type RoleErrors,
  type RoleForm,
  type RoleKind,
  type TeamAccess,
} from "./team-rules";

// ---------------------------------------------------------------------------
// Roles and access

// Makes the built-in roles for a company the first time, and gives anyone
// without a role one: the first person becomes the Owner (when there is
// none), everyone else an Admin. Safe to run again.
export async function ensureTeam(brokerId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    // One at a time per company, so two first page loads can't both add roles.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"team:" + brokerId}))`;
    const roles = await tx.brokerRole.findMany({ where: { brokerId } });
    const byKind = new Map(roles.map((r) => [r.kind, r]));
    for (const d of DEFAULT_ROLES) {
      if (!byKind.has(d.kind)) {
        const created = await tx.brokerRole.create({
          data: { brokerId, kind: d.kind, access: d.access, seesMoney: d.seesMoney, seesContacts: d.seesContacts },
        });
        byKind.set(d.kind, created);
      }
    }
    const loose = await tx.brokerUser.findMany({ where: { brokerId, roleId: null }, orderBy: { createdAt: "asc" } });
    if (loose.length === 0) return;
    const owner = byKind.get("owner")!;
    const hasOwner = (await tx.brokerUser.count({ where: { brokerId, roleId: owner.id } })) > 0;
    for (const [i, u] of loose.entries()) {
      const roleId = i === 0 && !hasOwner ? owner.id : byKind.get("admin")!.id;
      await tx.brokerUser.update({ where: { id: u.id }, data: { roleId } });
    }
  });
}

export function accessOf(user: Pick<BrokerUser, "allProperties" | "propertyIds">, role: BrokerRole): TeamAccess {
  const fixed = isFixedKind(role.kind);
  return {
    kind: role.kind as RoleKind,
    roleId: role.id,
    roleName: { kind: role.kind, name: role.name },
    areas: readAccess(role.kind, role.access),
    seesMoney: fixed || role.seesMoney,
    seesContacts: fixed || role.seesContacts,
    // Owner and Admin always see every property.
    propertyIds: fixed || user.allProperties ? null : user.propertyIds,
  };
}

// A property someone just added shows for everyone on "Chosen properties"
// with "Add new properties automatically" on.
export async function addNewPropertyToTeam(brokerId: string, propertyId: string, creatorId?: string): Promise<void> {
  // People limited to chosen properties get it when "Add new properties
  // automatically" is on; whoever added it always keeps seeing it.
  const users = await prisma.brokerUser.findMany({
    where: { brokerId, allProperties: false, OR: [{ autoAddProperties: true }, ...(creatorId ? [{ id: creatorId }] : [])] },
    select: { id: true, propertyIds: true },
  });
  for (const u of users) {
    if (!u.propertyIds.includes(propertyId)) {
      await prisma.brokerUser.update({ where: { id: u.id }, data: { propertyIds: { push: propertyId } } });
    }
  }
}

async function log(brokerId: string, byName: string, kind: string, params: Record<string, string>) {
  await prisma.brokerTeamLog.create({ data: { brokerId, byName, kind, params } });
}

function roleParams(role: { kind: string; name: string | null }) {
  return { rk: role.kind, rn: role.name ?? "" };
}

// ---------------------------------------------------------------------------
// The page's data

export type MemberView = {
  id: string;
  name: string;
  ini: string;
  mobile: string;
  mobileLocal: string;
  email: string;
  roleId: string;
  role: string;
  isOwner: boolean;
  isSelf: boolean;
  status: "ACTIVE" | "INVITED" | "DEACTIVATED";
  noPrices: boolean;
  props: string;
  allProperties: boolean;
  propertyIds: string[];
  auto: boolean;
  line: string;
};

export type RoleView = {
  id: string;
  kind: string;
  name: string;
  nameRaw: string;
  desc: string;
  fixed: boolean;
  count: number;
  countText: string;
  chips: string[];
  access: AccessMap;
  seesMoney: boolean;
  seesContacts: boolean;
};

export type ReceiptView = { id: string; date: string; period: string; amount: string; method: string; ref: string };

export type SettingsData = {
  me: { id: string; name: string; mobileLocal: string; mobile: string; email: string; role: string; isOwner: boolean };
  ownerName: string;
  canTeam: boolean;
  editTeam: boolean;
  canBill: boolean;
  members: MemberView[];
  activeCount: number;
  invitedCount: number;
  roles: RoleView[];
  properties: { id: string; name: string }[];
  log: { when: string; who: string; text: string }[];
  admins: { id: string; name: string }[];
  billing: {
    plan: string;
    units: string;
    status: string;
    receipts: ReceiptView[];
    whatsappLink: string;
    // What the plan includes (design v105): one line per module.
    includes: { id: string; name: string; state: "included" | "extra" | "soon" | "off"; text: string }[];
  } | null;
  whatsappLink: string;
};

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((w) => w[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export async function loadSettings(
  current: { user: BrokerUser; broker: { id: string; planId: string | null; propertyKind?: string | null; trialEndsAt: Date | null; paidUntil: Date | null }; access: TeamAccess },
  lang: TeamLang,
  now = new Date(),
): Promise<SettingsData> {
  const t = TEAM_DICTS[lang];
  const brokerId = current.broker.id;
  const canTeam = allows(current.access.areas, "team", "view");
  const editTeam = allows(current.access.areas, "team", "edit");
  const canBill = allows(current.access.areas, "bill", "view");

  const [users, roles, props, logs, payments, invites, site] = await Promise.all([
    prisma.brokerUser.findMany({ where: { brokerId }, include: { role: true }, orderBy: { createdAt: "asc" } }),
    prisma.brokerRole.findMany({ where: { brokerId }, orderBy: { createdAt: "asc" } }),
    prisma.property.findMany({ where: { brokerId, archivedAt: null }, select: { id: true, nickname: true }, orderBy: { createdAt: "asc" } }),
    canTeam ? prisma.brokerTeamLog.findMany({ where: { brokerId }, orderBy: { createdAt: "desc" }, take: 5 }) : Promise.resolve([]),
    canBill ? prisma.brokerPayment.findMany({ where: { brokerId, voidedAt: null }, orderBy: { paidOn: "desc" } }) : Promise.resolve([]),
    prisma.brokerToken.findMany({ where: { type: "INVITE", usedAt: null, brokerUser: { brokerId, status: "INVITED" } }, select: { brokerUserId: true, expiresAt: true } }),
    getSiteSettings(),
  ]);
  const properties = props.map((p) => ({ id: p.id, name: p.nickname }));
  const inviteEnds = new Map<string, Date>();
  for (const i of invites) {
    const prev = inviteEnds.get(i.brokerUserId);
    if (!prev || i.expiresAt > prev) inviteEnds.set(i.brokerUserId, i.expiresAt);
  }
  const ownerUser = users.find((u) => u.role?.kind === "owner");
  const ownerName = ownerUser?.name ?? "";

  // Owner first, then everyone else in the order they joined.
  const sorted = [...users].sort((a, b) => Number(b.role?.kind === "owner") - Number(a.role?.kind === "owner"));
  const members: MemberView[] = canTeam
    ? sorted.map((u) => {
        const role = u.role!;
        const fixed = isFixedKind(role.kind);
        return {
          id: u.id,
          name: u.name,
          ini: initials(u.name),
          mobile: u.mobile ? formatMobile(u.mobile) : "",
          mobileLocal: localMobile(u.mobile),
          email: u.email,
          roleId: role.id,
          role: roleName(role, t),
          isOwner: role.kind === "owner",
          isSelf: u.id === current.user.id,
          status: u.status,
          noPrices: !fixed && !role.seesMoney,
          props: propsLabel(fixed ? { allProperties: true, propertyIds: [], autoAddProperties: true } : u, properties, t),
          allProperties: fixed || u.allProperties,
          propertyIds: u.propertyIds,
          auto: u.autoAddProperties,
          line: memberLine({ status: u.status, lastLoginAt: u.lastLoginAt, deactivatedAt: u.deactivatedAt, inviteExpiresAt: inviteEnds.get(u.id) ?? null }, t, lang, now),
        };
      })
    : [];

  const roleViews: RoleView[] = canTeam
    ? roles
        .sort((a, b) => order(a.kind) - order(b.kind))
        .map((r) => {
          const access = readAccess(r.kind, r.access);
          const count = users.filter((u) => u.roleId === r.id && u.status !== "DEACTIVATED").length;
          const fixed = isFixedKind(r.kind);
          return {
            id: r.id,
            kind: r.kind,
            name: roleName(r, t),
            nameRaw: roleName(r, t),
            desc: roleDesc(r, t),
            fixed,
            count,
            countText: people(count, t),
            chips: AREAS.filter((a) => access[a] !== "none").map((a) => `${t.areas[a]} · ${t.levels[access[a]]}`),
            access,
            seesMoney: fixed || r.seesMoney,
            seesContacts: fixed || r.seesContacts,
          };
        })
    : [];

  const logRows = logs.map((l) => {
    const p = (l.params ?? {}) as Record<string, string>;
    const r = p.rk ? roleName({ kind: p.rk, name: p.rn || null }, t) : "";
    return { when: logWhen(l.createdAt, t, lang, now), who: l.byName, text: logText(l.kind, { ...p, r }, t) };
  });

  const waNumber = whatsappDisplay(site);
  const whatsappLink = waNumber ? whatsappLinkFor(site.whatsappCountry || "+20", site.whatsappNumber) : "";

  let billing: SettingsData["billing"] = null;
  if (canBill) {
    const plans = site.plans;
    const latest = payments[0];
    const plan = plans.find((p) => p.id === (latest?.planId ?? current.broker.planId));
    const unitCount = latest?.units ?? props.length;
    const bed = plan?.unit === "bed";
    const units = bed ? fill(t.beds, { n: unitCount }) : unitCount === 1 ? t.apartment : fill(t.apartments, { n: unitCount });
    const status = current.broker.paidUntil
      ? fill(t.paidUntil, { d: longDate(current.broker.paidUntil, lang) })
      : current.broker.trialEndsAt
        ? fill(t.trialUntil, { d: longDate(current.broker.trialEndsAt, lang) })
        : t.notPaid;
    billing = {
      plan: plan ? plan[lang] : "",
      units,
      status,
      whatsappLink,
      includes: planIncludes(
        accountModules(site, { id: brokerId, planId: current.broker.planId, propertyKind: current.broker.propertyKind ?? null }, now),
        users.filter((u) => u.role?.kind !== "owner" && u.status !== "DEACTIVATED").length,
        t,
        lang,
      ),
      receipts: payments.map((p) => ({
        id: p.id,
        date: longDate(p.paidOn, lang),
        period: `${p.months === 1 ? t.month : fill(t.months, { n: p.months })} · ${bed ? fill(t.beds, { n: p.units }) : p.units === 1 ? t.apartment : fill(t.apartments, { n: p.units })}`,
        amount: formatEgp(Math.round(p.amountCents / 100), lang),
        method: t.methods[p.method] ?? p.method,
        ref: p.reference,
      })),
    };
  }

  const me = current.user;
  return {
    me: {
      id: me.id,
      name: me.name,
      mobile: me.mobile ? formatMobile(me.mobile) : "",
      mobileLocal: localMobile(me.mobile),
      email: me.email,
      role: roleName(current.access.roleName, t),
      isOwner: current.access.kind === "owner",
    },
    ownerName,
    canTeam,
    editTeam,
    canBill,
    members,
    activeCount: users.filter((u) => u.status === "ACTIVE").length,
    invitedCount: users.filter((u) => u.status === "INVITED").length,
    roles: roleViews,
    properties,
    log: logRows,
    admins: users.filter((u) => u.role?.kind === "admin" && u.status === "ACTIVE").map((u) => ({ id: u.id, name: u.name })),
    billing,
    whatsappLink,
  };
}

// "What your plan includes": every module, and whether this account has it.
export function planIncludes(m: AccountModules, inUse: number, t: TeamDict, lang: TeamLang) {
  return MODULES.map((mod) => {
    const name = t.incNames[mod.id];
    if (mod.status === "soon") return { id: mod.id, name, state: "soon" as const, text: t.incSoon };
    if (mod.core) return { id: mod.id, name, state: "included" as const, text: t.incIncluded };
    if (mod.id === "team") {
      const text = m.team === 0 ? t.incTeamAny : m.team === 1 ? t.incTeamOne : t.incTeamUpTo;
      return { id: mod.id, name, state: "included" as const, text: fill(text, { n: m.team, u: inUse }) };
    }
    const k = mod.id as "waAlerts" | "reviews";
    if (!m[k]) return { id: mod.id, name, state: "off" as const, text: t.incNotIn };
    const until = m.fromExtra[k];
    if (until === undefined) return { id: mod.id, name, state: "included" as const, text: t.incIncluded };
    return {
      id: mod.id,
      name,
      state: "extra" as const,
      text: until ? fill(t.incExtraUntil, { d: longDate(new Date(until + "T12:00:00Z"), lang) }) : t.incExtra,
    };
  });
}

// The plan's team limit and how many of the team count against it (everyone
// besides the owner who is invited or active).
async function teamRoom(brokerId: string, t: TeamDict): Promise<string | null> {
  const [broker, inUse, site] = await Promise.all([
    prisma.broker.findUnique({ where: { id: brokerId }, select: { planId: true, propertyKind: true } }),
    prisma.brokerUser.count({ where: { brokerId, status: { not: "DEACTIVATED" }, role: { kind: { not: "owner" } } } }),
    getSiteSettings(),
  ]);
  if (!broker) return t.failed;
  const m = accountModules(site, { id: brokerId, planId: broker.planId, propertyKind: broker.propertyKind }, new Date());
  if (!teamFull(m.team, inUse)) return null;
  return m.team === 1 ? t.ePlanLimitOne : fill(t.ePlanLimit, { n: m.team });
}

function order(kind: string): number {
  return ["owner", "admin", "manager", "front"].indexOf(kind) >>> 0;
}

// ---------------------------------------------------------------------------
// Team changes. Each returns an error key or the toast to show.

export type Actor = { user: BrokerUser; brokerId: string; companyName: string; access: TeamAccess };
export type TeamResult = { ok: true; toast: string } | { ok: false; errors?: MemberErrors & RoleErrors & Record<string, string>; error?: string };

async function teamContext(brokerId: string, exceptId: string | null) {
  const [users, roles, props] = await Promise.all([
    prisma.brokerUser.findMany({ where: { brokerId }, select: { id: true, mobile: true, email: true } }),
    prisma.brokerRole.findMany({ where: { brokerId } }),
    prisma.property.findMany({ where: { brokerId, archivedAt: null }, select: { id: true } }),
  ]);
  const others = users.filter((u) => u.id !== exceptId);
  return {
    roles,
    teamMobiles: others.map((u) => u.mobile).filter(Boolean),
    teamEmails: others.map((u) => u.email.toLowerCase()),
    // The Owner role is only ever given by transferring ownership.
    roleIds: roles.filter((r) => r.kind !== "owner").map((r) => r.id),
    propertyIds: props.map((p) => p.id),
  };
}

async function sendTeamInvite(userId: string, actor: Actor, lang: TeamLang) {
  const user = await prisma.brokerUser.findUniqueOrThrow({ where: { id: userId } });
  const now = new Date();
  const secret = newSecret();
  await prisma.$transaction([
    prisma.brokerToken.updateMany({ where: { brokerUserId: userId, type: "INVITE", usedAt: null }, data: { usedAt: now } }),
    prisma.brokerToken.create({
      data: { type: "INVITE", brokerUserId: userId, tokenHash: hashSecret(secret), expiresAt: new Date(now.getTime() + BROKER_INVITE_TTL_MS) },
    }),
    prisma.brokerUser.update({ where: { id: userId }, data: { invitedAt: now } }),
  ]);
  await sendEmail(
    teamInviteEmail({
      lang,
      to: user.email,
      firstName: user.name.split(" ")[0],
      company: actor.companyName,
      inviter: actor.user.name,
      link: `${brokerLinkBase(await baseUrl())}/set-password?token=${secret}`,
    }),
  );
}

function scope(f: MemberForm, propertyIds: string[]) {
  const all = f.mode === "all";
  return {
    allProperties: all,
    propertyIds: all ? [] : f.propertyIds.filter((id) => propertyIds.includes(id)),
    autoAddProperties: all ? true : f.auto,
  };
}

export async function inviteMember(actor: Actor, f: MemberForm, lang: TeamLang): Promise<TeamResult> {
  const t = TEAM_DICTS[lang];
  const ctx = await teamContext(actor.brokerId, null);
  const email = f.email.trim().toLowerCase();
  const elsewhere = email ? await prisma.brokerUser.findUnique({ where: { email }, select: { brokerId: true } }) : null;
  const errors = checkMember(f, { isNew: true, ...ctx, takenElsewhere: !!elsewhere && elsewhere.brokerId !== actor.brokerId }, t);
  const full = await teamRoom(actor.brokerId, t);
  if (full && !errors.name) errors.name = full;
  if (Object.keys(errors).length) return { ok: false, errors };
  const role = ctx.roles.find((r) => r.id === f.roleId)!;
  const mobile = egyptMobile(f.mobile) || "";
  let created: BrokerUser;
  try {
    created = await prisma.brokerUser.create({
      data: { brokerId: actor.brokerId, name: f.name.trim().slice(0, 120), email, mobile, roleId: role.id, status: "INVITED", ...scope(f, ctx.propertyIds) },
    });
  } catch {
    return { ok: false, errors: { email: t.eEmailOther } };
  }
  await sendTeamInvite(created.id, actor, lang);
  await log(actor.brokerId, actor.user.name, "invited", { n: created.name, ...roleParams(role) });
  // No WhatsApp sender is connected yet, so the invite goes by email only.
  return { ok: true, toast: fill(t.tInvited, { n: created.name }) };
}

async function teammate(actor: Actor, id: unknown) {
  if (typeof id !== "string" || !id) return null;
  const u = await prisma.brokerUser.findFirst({ where: { id, brokerId: actor.brokerId }, include: { role: true } });
  // Nobody changes their own access or the Owner's.
  if (!u || u.id === actor.user.id || u.role?.kind === "owner") return null;
  return u;
}

export async function updateMember(actor: Actor, id: unknown, f: MemberForm, lang: TeamLang): Promise<TeamResult> {
  const t = TEAM_DICTS[lang];
  const u = await teammate(actor, id);
  if (!u) return { ok: false, error: t.notAllowed };
  const ctx = await teamContext(actor.brokerId, u.id);
  const errors = checkMember({ ...f, email: u.email }, { isNew: false, ...ctx, takenElsewhere: false }, t);
  if (Object.keys(errors).length) return { ok: false, errors };
  const role = ctx.roles.find((r) => r.id === f.roleId)!;
  await prisma.brokerUser.update({
    where: { id: u.id },
    data: { name: f.name.trim().slice(0, 120), mobile: egyptMobile(f.mobile) || "", roleId: role.id, ...scope(f, ctx.propertyIds) },
  });
  await log(actor.brokerId, actor.user.name, "access", { n: f.name.trim() });
  return { ok: true, toast: t.tSaved };
}

export async function resendInvite(actor: Actor, id: unknown, lang: TeamLang): Promise<TeamResult> {
  const t = TEAM_DICTS[lang];
  const u = await teammate(actor, id);
  if (!u || u.status !== "INVITED") return { ok: false, error: t.failed };
  await sendTeamInvite(u.id, actor, lang);
  await log(actor.brokerId, actor.user.name, "resent", { n: u.name });
  return { ok: true, toast: fill(t.tResent, { n: u.name }) };
}

export async function cancelInvite(actor: Actor, id: unknown, lang: TeamLang): Promise<TeamResult> {
  const t = TEAM_DICTS[lang];
  const u = await teammate(actor, id);
  if (!u || u.status !== "INVITED" || u.passwordHash) return { ok: false, error: t.failed };
  await prisma.brokerUser.delete({ where: { id: u.id } });
  await log(actor.brokerId, actor.user.name, "cancelled", { n: u.name });
  return { ok: true, toast: t.tCancelled };
}

export async function setMemberActive(actor: Actor, id: unknown, active: boolean, lang: TeamLang): Promise<TeamResult> {
  const t = TEAM_DICTS[lang];
  const u = await teammate(actor, id);
  if (!u) return { ok: false, error: t.failed };
  if (active ? u.status !== "DEACTIVATED" : u.status !== "ACTIVE") return { ok: false, error: t.failed };
  if (active) {
    const full = await teamRoom(actor.brokerId, t);
    if (full) return { ok: false, error: full };
    // Someone who never set a password goes back to "Invited".
    await prisma.brokerUser.update({ where: { id: u.id }, data: { status: u.passwordHash ? "ACTIVE" : "INVITED", deactivatedAt: null } });
    await log(actor.brokerId, actor.user.name, "reactivated", { n: u.name });
    return { ok: true, toast: fill(t.tReactivated, { n: u.name }) };
  }
  await prisma.$transaction([
    prisma.brokerUser.update({ where: { id: u.id }, data: { status: "DEACTIVATED", deactivatedAt: new Date() } }),
    prisma.brokerSession.deleteMany({ where: { brokerUserId: u.id } }),
  ]);
  await log(actor.brokerId, actor.user.name, "deactivated", { n: u.name });
  return { ok: true, toast: fill(t.tDeactivated, { n: u.name }) };
}

export async function removeMember(actor: Actor, id: unknown, lang: TeamLang): Promise<TeamResult> {
  const t = TEAM_DICTS[lang];
  const u = await teammate(actor, id);
  // Only after Deactivate.
  if (!u || u.status !== "DEACTIVATED") return { ok: false, error: t.failed };
  // What they did keeps their name: bookings, notes and changes copy the
  // name in, and the links to them are cleared by the database.
  await prisma.brokerUser.delete({ where: { id: u.id } });
  await log(actor.brokerId, actor.user.name, "removed", { n: u.name });
  return { ok: true, toast: fill(t.tRemoved, { n: u.name }) };
}

export async function saveRole(actor: Actor, id: unknown, f: RoleForm, lang: TeamLang): Promise<TeamResult> {
  const t = TEAM_DICTS[lang];
  const roles = await prisma.brokerRole.findMany({ where: { brokerId: actor.brokerId } });
  const existing = typeof id === "string" && id ? roles.find((r) => r.id === id) : null;
  if (id && !existing) return { ok: false, error: t.failed };
  if (existing && isFixedKind(existing.kind)) return { ok: false, error: t.notAllowed };
  const others = roles.filter((r) => r.id !== existing?.id).flatMap((r) => [roleName(r, TEAM_DICTS.en), roleName(r, TEAM_DICTS.ar)]);
  const errors = checkRole(f, others, t);
  if (Object.keys(errors).length) return { ok: false, errors };
  const name = f.name.trim().slice(0, 60);
  const data = { access: f.access as Prisma.InputJsonValue, seesMoney: f.seesMoney, seesContacts: f.seesContacts };
  if (!existing) {
    const created = await prisma.brokerRole.create({ data: { brokerId: actor.brokerId, kind: "custom", name, ...data } });
    await log(actor.brokerId, actor.user.name, "roleCreated", roleParams(created));
    return { ok: true, toast: fill(t.tRoleCreated, { r: name }) };
  }
  // A built-in role keeps its translated name unless it's really renamed.
  const keepName = !existing.name && (name === roleName(existing, TEAM_DICTS.en) || name === roleName(existing, TEAM_DICTS.ar));
  const saved = await prisma.brokerRole.update({ where: { id: existing.id }, data: { ...data, name: keepName ? null : name } });
  const count = await prisma.brokerUser.count({ where: { roleId: existing.id, status: { not: "DEACTIVATED" } } });
  await log(actor.brokerId, actor.user.name, "roleChanged", roleParams(saved));
  return { ok: true, toast: fill(t.tRoleSaved, { n: people(count, t) }) };
}

export async function deleteRole(actor: Actor, id: unknown, lang: TeamLang): Promise<TeamResult> {
  const t = TEAM_DICTS[lang];
  if (typeof id !== "string") return { ok: false, error: t.failed };
  const role = await prisma.brokerRole.findFirst({ where: { id, brokerId: actor.brokerId } });
  // Only custom roles can be deleted, and only with nobody on them
  // (deactivated people included, so they can be reactivated).
  if (!role || role.kind !== "custom") return { ok: false, error: t.notAllowed };
  const users = await prisma.brokerUser.count({ where: { roleId: role.id } });
  if (users > 0) return { ok: false, error: fill(t.delRoleBlocked, { n: people(users, t) }) };
  await prisma.brokerRole.delete({ where: { id: role.id } });
  await log(actor.brokerId, actor.user.name, "roleDeleted", roleParams(role));
  return { ok: true, toast: t.tRoleDeleted };
}

// ---------------------------------------------------------------------------
// Ownership (Owner only)

export async function sendTransferCode(actor: Actor, lang: TeamLang): Promise<{ ok: true; toast: string } | { ok: false; error: string }> {
  const t = TEAM_DICTS[lang];
  const phone = actor.user.mobile;
  if (!phone) return { ok: false, error: t.eMobRequired };
  const now = new Date();
  const [recent, locked] = await Promise.all([
    prisma.phoneCode.findMany({ where: { phone, purpose: "transfer", createdAt: { gte: new Date(now.getTime() - CODE_SEND_WINDOW_MS) } }, select: { createdAt: true } }),
    prisma.phoneCode.findFirst({ where: { phone, purpose: "transfer", lockedUntil: { gt: now } }, orderBy: { lockedUntil: "desc" }, select: { lockedUntil: true } }),
  ]);
  const decision = sendDecision(recent, locked?.lockedUntil ?? null, now);
  if (!decision.ok) return { ok: false, error: locked ? t.eCodeLocked : t.codeFailed };
  const code = newCode(() => randomInt(0, 1_000_000) / 1_000_000);
  await prisma.phoneCode.updateMany({ where: { phone, purpose: "transfer", verifiedAt: null, expiresAt: { gt: now } }, data: { expiresAt: now } });
  await prisma.phoneCode.create({
    data: { phone, purpose: "transfer", channel: "whatsapp", codeHash: hashSecret(`${phone}:${code}`), expiresAt: new Date(now.getTime() + CODE_TTL_MS), brokerUserId: actor.user.id },
  });
  try {
    const { testCode } = await deliverCode(phone, "whatsapp", code, lang === "ar" ? "ar" : "en");
    return { ok: true, toast: testCode ? fill(t.tCodeTest, { c: testCode }) : t.tCodeSent };
  } catch (error) {
    console.error("[team] could not send transfer code", error);
    return { ok: false, error: t.codeFailed };
  }
}

export async function transferOwnership(actor: Actor, toId: unknown, code: unknown, lang: TeamLang): Promise<TeamResult> {
  const t = TEAM_DICTS[lang];
  if (actor.access.kind !== "owner") return { ok: false, error: t.notAllowed };
  if (typeof toId !== "string" || !toId) return { ok: false, errors: { to: t.eTo } };
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) return { ok: false, errors: { code: t.eCode } };
  const to = await prisma.brokerUser.findFirst({ where: { id: toId, brokerId: actor.brokerId, status: "ACTIVE" }, include: { role: true } });
  if (!to || to.role?.kind !== "admin" || to.id === actor.user.id) return { ok: false, errors: { to: t.eTo } };

  const phone = actor.user.mobile;
  const now = new Date();
  const latest = await prisma.phoneCode.findFirst({ where: { phone, purpose: "transfer", brokerUserId: actor.user.id, verifiedAt: null }, orderBy: { createdAt: "desc" } });
  if (!latest || latest.expiresAt <= now) return { ok: false, errors: { code: latest?.lockedUntil && latest.lockedUntil > now ? t.eCodeLocked : t.eCodeOld } };
  const a = Buffer.from(latest.codeHash, "hex");
  const b = Buffer.from(hashSecret(`${phone}:${code}`), "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    const updated = await prisma.phoneCode.update({ where: { id: latest.id }, data: { wrongTries: { increment: 1 } }, select: { wrongTries: true } });
    if (updated.wrongTries >= CODE_MAX_WRONG) {
      await prisma.phoneCode.update({ where: { id: latest.id }, data: { lockedUntil: new Date(now.getTime() + CODE_LOCK_MS), expiresAt: now } });
      return { ok: false, errors: { code: t.eCodeLocked } };
    }
    return { ok: false, errors: { code: fill(t.eCodeWrong, { n: CODE_MAX_WRONG - updated.wrongTries }) } };
  }
  const claimed = await prisma.phoneCode.updateMany({ where: { id: latest.id, verifiedAt: null }, data: { verifiedAt: now, usedAt: now } });
  if (claimed.count !== 1) return { ok: false, errors: { code: t.eCodeOld } };

  const roles = await prisma.brokerRole.findMany({ where: { brokerId: actor.brokerId, kind: { in: ["owner", "admin"] } } });
  const owner = roles.find((r) => r.kind === "owner")!;
  const admin = roles.find((r) => r.kind === "admin")!;
  await prisma.$transaction([
    prisma.brokerUser.update({ where: { id: to.id }, data: { roleId: owner.id, allProperties: true } }),
    prisma.brokerUser.update({ where: { id: actor.user.id }, data: { roleId: admin.id } }),
  ]);
  await log(actor.brokerId, actor.user.name, "transferred", { n: to.name });
  return { ok: true, toast: fill(t.tTransferred, { n: to.name }) };
}

// Closes the company's account right away: sync stops on every platform,
// everyone is signed out and can't sign in. Data stays; Ops can reopen it.
export async function closeAccount(actor: Actor, typed: unknown, lang: TeamLang): Promise<TeamResult> {
  const t = TEAM_DICTS[lang];
  if (actor.access.kind !== "owner") return { ok: false, error: t.notAllowed };
  if (typeof typed !== "string" || !closeConfirmed(typed)) return { ok: false, errors: { conf: t.eConf } };
  const now = new Date();
  await prisma.$transaction([
    prisma.broker.update({ where: { id: actor.brokerId }, data: { status: "DEACTIVATED", deactivatedAt: now, closedAt: now, closedByName: actor.user.name } }),
    prisma.brokerSession.deleteMany({ where: { brokerUser: { brokerId: actor.brokerId } } }),
  ]);
  // Stop every link that is syncing. One failing link doesn't stop the rest.
  const links = await prisma.channelLink.findMany({ where: { syncOn: true, unitType: { property: { brokerId: actor.brokerId } } }, select: { id: true } });
  for (const l of links) {
    try {
      await stopLink(actor.brokerId, l.id);
    } catch (error) {
      console.error("[team] could not stop sync on close", l.id, error);
    }
  }
  return { ok: true, toast: "" };
}

// ---------------------------------------------------------------------------
// My profile

export async function saveProfile(actor: Actor, input: { name: unknown; mobile: unknown }, lang: TeamLang): Promise<TeamResult> {
  const t = TEAM_DICTS[lang];
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 120) : "";
  const mob = typeof input.mobile === "string" ? egyptMobile(input.mobile) : null;
  const errors: Record<string, string> = {};
  if (!name) errors.pname = t.eName;
  if (mob === null) errors.pmob = t.eMob;
  else if (mob) {
    const clash = await prisma.brokerUser.findFirst({ where: { brokerId: actor.brokerId, mobile: mob, id: { not: actor.user.id } }, select: { id: true } });
    if (clash) errors.pmob = t.eMobTaken;
  }
  // The Owner's mobile gets the transfer codes, so it can't be emptied.
  if (mob === "" && actor.access.kind === "owner") errors.pmob = t.eMob;
  if (Object.keys(errors).length) return { ok: false, errors };
  await prisma.brokerUser.update({ where: { id: actor.user.id }, data: { name, mobile: mob || "" } });
  return { ok: true, toast: t.tProfile };
}

export async function sendPasswordLink(actor: Actor, lang: TeamLang): Promise<TeamResult> {
  const t = TEAM_DICTS[lang];
  const now = new Date();
  const recent = await prisma.brokerToken.count({ where: { brokerUserId: actor.user.id, type: "RESET", createdAt: { gt: new Date(now.getTime() - 60 * 60 * 1000) } } });
  // Same limit and words as the reset link page (Claude Design OwnerResetLink).
  if (recent >= RESET_LINKS_PER_HOUR) return { ok: false, error: RESET_DICTS[lang].limit };
  const secret = newSecret();
  await prisma.$transaction([
    prisma.brokerToken.updateMany({ where: { brokerUserId: actor.user.id, type: "RESET", usedAt: null }, data: { usedAt: now } }),
    prisma.brokerToken.create({ data: { type: "RESET", brokerUserId: actor.user.id, tokenHash: hashSecret(secret), expiresAt: new Date(now.getTime() + BROKER_RESET_TTL_MS) } }),
  ]);
  await sendEmail(
    brokerResetEmail({ lang, to: actor.user.email, firstName: actor.user.name.split(" ")[0], link: `${brokerLinkBase(await baseUrl())}/reset-password?token=${secret}` }),
  );
  return { ok: true, toast: t.tPassword };
}

export async function signOutOtherDevices(actor: Actor, currentTokenHash: string, lang: TeamLang): Promise<TeamResult> {
  const t = TEAM_DICTS[lang];
  await prisma.brokerSession.deleteMany({ where: { brokerUserId: actor.user.id, tokenHash: { not: currentTokenHash } } });
  return { ok: true, toast: t.tOut };
}

// ---------------------------------------------------------------------------
// Receipts

export async function receiptFor(brokerId: string, paymentId: string, lang: TeamLang) {
  const t: TeamDict = TEAM_DICTS[lang];
  const p = await prisma.brokerPayment.findFirst({ where: { id: paymentId, brokerId, voidedAt: null }, include: { broker: { select: { companyName: true } } } });
  if (!p) return null;
  const site = await getSiteSettings();
  const plan = site.plans.find((x) => x.id === p.planId);
  const bed = plan?.unit === "bed";
  return {
    company: p.broker.companyName,
    number: p.id.slice(-8).toUpperCase(),
    plan: plan ? plan[lang] : p.planId,
    paidOn: longDate(p.paidOn, lang),
    period: `${longDate(p.activeFrom, lang)} – ${longDate(p.activeUntil, lang)}`,
    months: p.months === 1 ? t.month : fill(t.months, { n: p.months }),
    units: bed ? fill(t.beds, { n: p.units }) : p.units === 1 ? t.apartment : fill(t.apartments, { n: p.units }),
    amount: formatEgp(Math.round(p.amountCents / 100), lang),
    method: t.methods[p.method] ?? p.method,
    ref: p.reference,
  };
}
