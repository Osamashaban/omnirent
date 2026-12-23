// Ops › Properties, view only (Claude Design Ops_Properties, v98): every
// account's properties with their units and platforms, read for Ops. Nothing
// here writes. The rules are in lib/ops-properties-rules.ts.

import { prisma } from "./db";
import { initials, isPropertyLevel, platformById } from "./channel-catalog";
import { OPS_PROPS_DICTS, type OpsPropsLang } from "./ops-properties-i18n";
import {
  isHostelUnit,
  isLive,
  kindLabel,
  lastUpdate,
  matchText,
  money,
  needsAttention,
  platformState,
  quantity,
  sizeText,
  unitSize,
  unitsTotal,
  type ConnState,
  type LinkIn,
  type OpsProperty,
  type UnitKind,
} from "./ops-properties-rules";

export async function loadOpsProperties(lang: OpsPropsLang, now = new Date()) {
  const t = OPS_PROPS_DICTS[lang];
  const rows = await prisma.property.findMany({
    where: { archivedAt: null },
    orderBy: [{ broker: { companyName: "asc" } }, { createdAt: "asc" }],
    include: {
      city: { select: { nameEn: true, nameAr: true } },
      broker: {
        select: {
          id: true,
          companyName: true,
          users: { orderBy: { createdAt: "asc" }, select: { name: true, mobile: true, status: true } },
          channelAccounts: { select: { platform: true, state: true } },
        },
      },
      channelConnections: { select: { platform: true, state: true } },
      unitTypes: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: {
          channelLinks: { select: { platform: true, confirmed: true, syncOn: true, status: true } },
          rates: { where: { parentId: null }, orderBy: { createdAt: "asc" }, take: 1, select: { price: true } },
        },
      },
    },
  });

  const name = (id: string) => platformById(id)?.name ?? id;
  const properties: OpsProperty[] = rows.map((p) => {
    const links: (LinkIn & { platform: string })[] = p.unitTypes.flatMap((u) => u.channelLinks.map((l) => ({ ...l, unitTypeId: u.id })));

    // Platforms shown: the company's account-level connections, this
    // property's own connections, and any platform a unit is linked to.
    const conns = new Map<string, ConnState>();
    for (const a of p.broker.channelAccounts) {
      const pl = platformById(a.platform);
      if (a.state && pl && !isPropertyLevel(pl)) conns.set(a.platform, a.state);
    }
    for (const c of p.channelConnections) conns.set(c.platform, c.state);
    for (const l of links) if (!conns.has(l.platform)) conns.set(l.platform, null);
    const platforms = [...conns.entries()].map(([id, state]) => {
      const pl = platformById(id);
      return {
        name: name(id),
        color: pl?.color ?? "#4B5563",
        initial: initials(name(id)),
        state: platformState(state, links.filter((l) => l.platform === id)),
      };
    });

    const units = p.unitTypes.map((u) => ({ kind: u.kind as UnitKind, count: u.count, capacity: u.capacity, adults: u.adults, children: u.children }));
    const live = isLive(links);
    const failedAt = p.syncError && p.syncStartedAt ? p.syncStartedAt.toISOString() : null;
    const owner = p.broker.users.find((u) => u.status === "ACTIVE") ?? p.broker.users[0];
    const city = p.city ? (lang === "ar" ? p.city.nameAr : p.city.nameEn) : "";

    return {
      id: p.id,
      name: p.nickname || p.titleEn || p.titleAr,
      accountId: p.broker.id,
      account: p.broker.companyName,
      owner: owner?.name ?? "",
      mobile: owner?.mobile ?? "",
      city,
      address: [p.address, city].filter(Boolean).join(lang === "ar" ? "، " : ", "),
      checkIn: p.checkInTime,
      checkOut: p.checkOutTime,
      hostel: units.some((u) => isHostelUnit(u.kind)),
      live,
      attention: needsAttention(
        platforms.map((x) => x.state),
        !!p.syncError,
      ),
      size: sizeText(units, t),
      units: unitsTotal(units),
      update: lastUpdate({ live, syncedAt: p.syncedAt?.toISOString() ?? null, failedAt }, now, t),
      platforms,
      unitList: p.unitTypes.map((u, i) => {
        const m = matchText(
          u.channelLinks.map((l) => ({ platform: name(l.platform), confirmed: l.confirmed, status: l.status })),
          t,
        );
        return {
          name: u.name,
          kind: kindLabel(units[i].kind, t),
          size: unitSize(units[i], t),
          qty: quantity(units[i]),
          price: u.rates[0] ? money(Number(u.rates[0].price), p.currency, lang) : "",
          match: m.text,
          bad: m.bad,
        };
      }),
    };
  });

  return { properties };
}
