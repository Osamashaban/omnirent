// Ops › Leads (Claude Design Ops_Leads, v98): reading and changing leads.
//
// There is no background job in this app, so the housekeeping the design
// asks for runs whenever the Leads page loads: unfinished sign-ups older than
// an hour become leads, leads whose mobile now has an account move to Signed
// up, and leads older than 12 months are deleted.

import { prisma } from "./db";
import {
  afterNote,
  keepAfter,
  unfinishedToLead,
  type LeadNoteView,
  type LeadSource,
  type LeadStatus,
  type LeadView,
} from "./leads-rules";

type Me = { id: string; name: string };

// Links every not-yet-converted lead with this mobile to the new account.
// Called when someone signs up, and by the housekeeping for older sign-ups.
export async function convertLeads(mobile: string, broker: { id: string; companyName: string }): Promise<number> {
  const leads = await prisma.lead.findMany({ where: { mobile, status: { not: "converted" } }, select: { id: true } });
  for (const l of leads) {
    await prisma.$transaction([
      prisma.lead.update({ where: { id: l.id }, data: { status: "converted", brokerId: broker.id } }),
      prisma.leadNote.create({ data: { leadId: l.id, kind: "converted", text: broker.companyName } }),
    ]);
  }
  return leads.length;
}

export async function housekeeping(now = new Date()): Promise<void> {
  // 1. Leads older than 12 months are deleted, with their notes.
  await prisma.lead.deleteMany({ where: { createdAt: { lt: keepAfter(now) } } });

  // 2. Unfinished sign-ups become leads.
  const since = keepAfter(now);
  const codes = await prisma.phoneCode.findMany({
    where: { verifiedAt: { not: null, gte: since }, usedAt: null },
    orderBy: { verifiedAt: "desc" },
    select: { id: true, phone: true, verifiedAt: true, usedAt: true, ip: true },
    take: 500,
  });
  if (codes.length) {
    const phones = [...new Set(codes.map((c) => c.phone))];
    const [leads, users] = await Promise.all([
      prisma.lead.findMany({ where: { OR: [{ mobile: { in: phones } }, { phoneCodeId: { in: codes.map((c) => c.id) } }] }, select: { mobile: true, phoneCodeId: true } }),
      prisma.brokerUser.findMany({ where: { mobile: { in: phones } }, select: { mobile: true } }),
    ]);
    const add = unfinishedToLead(
      codes,
      {
        leadCodeIds: new Set(leads.map((l) => l.phoneCodeId).filter((x): x is string => !!x)),
        leadMobiles: new Set(leads.map((l) => l.mobile)),
        accountMobiles: new Set(users.map((u) => u.mobile)),
      },
      now,
    );
    for (const c of add) {
      await prisma.lead
        .create({
          data: {
            name: "",
            mobile: c.phone,
            type: "",
            city: "",
            units: "",
            lang: "",
            source: "signup",
            phoneCodeId: c.id,
            ip: codes.find((x) => x.id === c.id)?.ip ?? null,
            createdAt: c.verifiedAt,
          },
        })
        .catch(() => null); // made by another page load at the same moment
    }
  }

  // 3. Leads whose mobile signed up some other way (or before this page
  // existed) move to Signed up.
  const open = await prisma.lead.findMany({ where: { status: { not: "converted" } }, select: { mobile: true } });
  if (open.length) {
    const users = await prisma.brokerUser.findMany({
      where: { mobile: { in: [...new Set(open.map((l) => l.mobile))] } },
      select: { mobile: true, broker: { select: { id: true, companyName: true } } },
    });
    for (const u of users) await convertLeads(u.mobile, u.broker);
  }
}

export async function newLeadsCount(): Promise<number> {
  return prisma.lead.count({ where: { status: "new", archivedAt: null } });
}

const noteKind = (k: string): LeadNoteView["kind"] => (k === "status" || k === "converted" ? k : "note");

export async function loadLeads(now = new Date()) {
  await housekeeping(now);
  const rows = await prisma.lead.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      notes: { orderBy: { createdAt: "asc" } },
      broker: { select: { id: true, companyName: true } },
    },
  });
  const leads: LeadView[] = rows.map((l) => ({
    id: l.id,
    name: l.name,
    mobile: l.mobile,
    email: l.email,
    source: (l.source === "signup" ? "signup" : "landing") as LeadSource,
    type: l.type,
    units: l.units,
    city: l.city,
    platforms: l.platforms,
    message: l.message ?? "",
    lang: l.lang,
    at: l.createdAt.toISOString(),
    status: (["new", "contacted", "converted", "lost"].includes(l.status) ? l.status : "new") as LeadStatus,
    ownerId: l.ownerId,
    account: l.broker ? { id: l.broker.id, name: l.broker.companyName } : null,
    notes: l.notes.map((n) => ({ at: n.createdAt.toISOString(), by: n.byName, kind: noteKind(n.kind), text: n.text })),
    archivedAt: l.archivedAt ? l.archivedAt.toISOString() : null,
    archivedBy: l.archivedByName,
  }));

  // The team: active Ops users whose role has Leads, plus anyone who still
  // owns a lead after losing access.
  const owners = await prisma.user.findMany({
    where: { status: "ACTIVE", role: { modules: { some: { module: { key: "leads" } } } } },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  const missing = [...new Set(rows.map((l) => l.ownerId).filter((x): x is string => !!x && !owners.some((o) => o.id === x)))];
  if (missing.length) owners.push(...(await prisma.user.findMany({ where: { id: { in: missing } }, select: { id: true, name: true } })));

  return { now: now.toISOString(), leads, owners };
}

export async function saveStatus(id: string, me: Me, status: LeadStatus): Promise<boolean> {
  const lead = await prisma.lead.findUnique({ where: { id }, select: { status: true, ownerId: true } });
  if (!lead || lead.status === "converted" || lead.status === status) return !!lead && lead.status === status;
  await prisma.$transaction([
    prisma.lead.update({ where: { id }, data: { status, ownerId: lead.ownerId ?? me.id } }),
    prisma.leadNote.create({ data: { leadId: id, byId: me.id, byName: me.name, kind: "status", text: status } }),
  ]);
  return true;
}

export async function saveOwner(id: string, ownerId: string | null): Promise<boolean> {
  if (ownerId) {
    const u = await prisma.user.findUnique({ where: { id: ownerId }, select: { status: true } });
    if (!u || u.status !== "ACTIVE") return false;
  }
  const r = await prisma.lead.updateMany({ where: { id }, data: { ownerId } });
  return r.count === 1;
}

export async function saveNote(id: string, me: Me, text: string): Promise<boolean> {
  const lead = await prisma.lead.findUnique({ where: { id }, select: { status: true, ownerId: true } });
  if (!lead) return false;
  const next = afterNote({ status: lead.status as LeadStatus, ownerId: lead.ownerId }, me.id);
  await prisma.$transaction([
    prisma.leadNote.create({ data: { leadId: id, byId: me.id, byName: me.name, kind: "note", text } }),
    prisma.lead.update({ where: { id }, data: next }),
  ]);
  return true;
}

// Archive a lead (Claude Design LeadArchive, v108; Ossama chose archive only,
// so there is no delete-for-good button). It leaves the lists and the
// late-leads banner, keeps its notes, and the 12-month clean-up above still
// removes it.
export async function archiveLead(id: string, me: Me): Promise<boolean> {
  const r = await prisma.lead.updateMany({ where: { id, archivedAt: null }, data: { archivedAt: new Date(), archivedByName: me.name.slice(0, 120) } });
  if (r.count === 1) return true;
  return (await prisma.lead.count({ where: { id } })) === 1;
}

export async function restoreLead(id: string): Promise<boolean> {
  const r = await prisma.lead.updateMany({ where: { id }, data: { archivedAt: null, archivedByName: "" } });
  return r.count === 1;
}
