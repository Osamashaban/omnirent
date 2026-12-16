// Server side of the one sync status (Claude Design v106, TrustSyncStatus):
// reads the broker's channel connections, unit links and the last calendar
// update, and turns them into one state per unit and per property with
// lib/sync-status.ts.

import { prisma } from "./db";
import { isPropertyLevel, platformById } from "./channel-catalog";
import { combineSync, unitSync, type ChannelFacts, type UnitSync } from "./sync-status";

export type SyncBoard = {
  units: Record<string, UnitSync>;
  properties: Record<string, UnitSync>;
  // When the channels last accepted an update, per property.
  lastAt: Record<string, string | null>;
  // Platform names by id, for messages ("Sent to Airbnb and Booking.com").
  names: Record<string, string>;
  // The company is live (went live on Home).
  live: boolean;
};

type Link = { unitTypeId: string; platform: string; syncOn: boolean; status: string; error: unknown };

function why(e: unknown): string | undefined {
  if (e && typeof e === "object" && "why" in e && typeof (e as { why: unknown }).why === "string") return (e as { why: string }).why;
  return undefined;
}

export async function loadSyncBoard(brokerId: string, propertyIds?: string[]): Promise<SyncBoard> {
  const whereProp = propertyIds ? { id: { in: propertyIds } } : {};
  const [broker, accounts, connections, props, changes] = await Promise.all([
    prisma.broker.findUnique({ where: { id: brokerId }, select: { liveAt: true } }),
    prisma.channelAccount.findMany({ where: { brokerId }, select: { platform: true, state: true } }),
    prisma.channelConnection.findMany({
      where: { brokerId, ...(propertyIds ? { propertyId: { in: propertyIds } } : {}) },
      select: { platform: true, propertyId: true, state: true, rejectReason: true },
    }),
    prisma.property.findMany({
      where: { brokerId, ...whereProp },
      select: { id: true, unitTypes: { select: { id: true, channelLinks: { select: { unitTypeId: true, platform: true, syncOn: true, status: true, error: true } } } } },
    }),
    prisma.calendarChange.findMany({
      where: { brokerId, status: { in: ["LIVE", "FAILED"] } },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { status: true, values: true, error: true, sentAt: true, createdAt: true },
    }),
  ]);

  const names: Record<string, string> = {};
  const nameOf = (id: string) => (names[id] ??= platformById(id)?.name ?? id);

  // Last update per property: the newest change that touched it.
  const lastAt: Record<string, string | null> = {};
  const lastFailed: Record<string, boolean> = {};
  for (const c of changes) {
    const touched = c.values && typeof c.values === "object" ? Object.keys(c.values as object) : [];
    const failedFor = c.error && typeof c.error === "object" ? Object.keys(c.error as object) : [];
    for (const pid of touched) {
      if (pid in lastAt) continue;
      const failed = c.status === "FAILED" && failedFor.includes(pid);
      lastFailed[pid] = failed;
      lastAt[pid] = failed ? null : (c.sentAt ?? c.createdAt).toISOString();
    }
  }

  const units: Record<string, UnitSync> = {};
  const properties: Record<string, UnitSync> = {};
  for (const p of props) {
    const perUnit: UnitSync[] = [];
    for (const u of p.unitTypes) {
      const facts: ChannelFacts[] = [];
      const platforms = new Set<string>([
        ...u.channelLinks.map((l: Link) => l.platform),
        ...connections.filter((c) => c.propertyId === p.id).map((c) => c.platform),
      ]);
      for (const id of platforms) {
        const plat = platformById(id);
        const conn = plat && isPropertyLevel(plat)
          ? connections.find((c) => c.propertyId === p.id && c.platform === id)
          : accounts.find((a) => a.platform === id);
        const link = u.channelLinks.find((l: Link) => l.platform === id);
        facts.push({
          platform: nameOf(id),
          state: (conn?.state as ChannelFacts["state"]) ?? null,
          link: link ? { syncOn: link.syncOn, status: link.status, why: why(link.error) } : null,
          rejectReason: conn && "rejectReason" in conn ? (conn.rejectReason as string | null) : null,
        });
      }
      const s = unitSync(facts, Boolean(lastFailed[p.id]));
      units[u.id] = s;
      perUnit.push(s);
    }
    properties[p.id] = combineSync(perUnit);
    lastAt[p.id] ??= null;
  }

  return { units, properties, lastAt, names, live: Boolean(broker?.liveAt) };
}
