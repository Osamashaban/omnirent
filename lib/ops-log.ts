// The Ops activity log (design v106, Ops_Access_Payments): every invite,
// approval, cancelled invite, role change, payment and void is written here,
// and read back in the reader's language. Pure text helpers first, so they
// can be tested; the two database helpers are at the bottom.

import { prisma } from "./db";

export type OpsLogKind =
  | "invite"
  | "inviteRequest"
  | "inviteApproved"
  | "inviteCancelled"
  | "userRole"
  | "userDisabled"
  | "userEnabled"
  | "roleSaved"
  | "roleDeleted"
  | "payment"
  | "paymentVoid";

type Params = Record<string, string | number | boolean>;

const TEXT: Record<"ar" | "en", Record<OpsLogKind, string>> = {
  en: {
    invite: "Invited {email} as {role}",
    inviteRequest: "Requested an invite for {email} as {role} (needs a second Super Admin)",
    inviteApproved: "Approved the invite for {email}",
    inviteCancelled: "Cancelled the invite for {email}",
    userRole: "Changed {email} to {role}",
    userDisabled: "Disabled {email}",
    userEnabled: "Enabled {email} again",
    roleSaved: "Saved the role {role}",
    roleDeleted: "Deleted the role {role}",
    payment: "Recorded {amount} for {account} ({months} months, {units} units){diff}",
    paymentVoid: "Voided {amount} for {account}: {reason}",
  },
  ar: {
    invite: "دعا {email} بدور {role}",
    inviteRequest: "طلب دعوة {email} بدور {role} (تحتاج موافقة مدير عام آخر)",
    inviteApproved: "وافق على دعوة {email}",
    inviteCancelled: "ألغى دعوة {email}",
    userRole: "غيّر دور {email} إلى {role}",
    userDisabled: "عطّل {email}",
    userEnabled: "أعاد تفعيل {email}",
    roleSaved: "حفظ الدور {role}",
    roleDeleted: "حذف الدور {role}",
    payment: "سجّل دفعة {amount} لـ {account} ({months} أشهر، {units} وحدة){diff}",
    paymentVoid: "ألغى دفعة {amount} لـ {account}: {reason}",
  },
};

const DIFF = { en: " · differs from expected", ar: " · مختلف عن المتوقع" };

export function opsLogText(kind: string, params: unknown, lang: "ar" | "en"): string {
  const tpl = TEXT[lang][kind as OpsLogKind];
  if (!tpl) return kind;
  const p = (params && typeof params === "object" ? params : {}) as Params;
  return tpl.replace(/\{(\w+)\}/g, (_m, k: string) => {
    if (k === "diff") return p.diff ? DIFF[lang] : "";
    const v = p[k];
    return v === undefined || v === null ? "" : String(v);
  });
}

export async function writeOpsLog(by: { id: string; name: string }, kind: OpsLogKind, params: Params, brokerId?: string) {
  await prisma.opsLog.create({ data: { kind, params, byId: by.id, byName: by.name, brokerId: brokerId ?? null } });
}

export type OpsLogRow = { at: Date; by: string; text: string };

export async function readOpsLog(lang: "ar" | "en", where: { brokerId?: string; kinds?: OpsLogKind[] } = {}, take = 50): Promise<OpsLogRow[]> {
  const rows = await prisma.opsLog.findMany({
    where: { ...(where.brokerId ? { brokerId: where.brokerId } : {}), ...(where.kinds ? { kind: { in: where.kinds } } : {}) },
    orderBy: { createdAt: "desc" },
    take,
  });
  return rows.map((r) => ({ at: r.createdAt, by: r.byName, text: opsLogText(r.kind, r.params, lang) }));
}
