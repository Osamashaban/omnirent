// Ops › Listing cost (Claude Design CostList, v106): reads every property's
// units, rates and channels and works out the month's Channex cost. Nothing
// here writes. The rules are in lib/listing-cost-rules.ts.
//
// A past month is counted from what exists today, as it stood at the end of
// that month (by creation dates): units, rates or channel links removed since
// are not seen.

import { prisma } from "./db";
import { billingFor } from "./channex-catalog";
import { LISTING_COST_DICTS, type ListingCostLang } from "./listing-cost-i18n";
import { countedAt, extraRates, isBilled, listingCost, rentalUnits, setupText, totals, type CostRow, type UnitKind } from "./listing-cost-rules";

export async function loadListingCost(lang: ListingCostLang, month: string, now = new Date()) {
  const t = LISTING_COST_DICTS[lang];
  const at = countedAt(month, now);
  const monthStart = new Date(`${month}-01T00:00:00Z`);
  const rows = await prisma.property.findMany({
    where: {
      createdAt: { lte: at },
      OR: [{ archivedAt: null }, { archivedAt: { gte: monthStart } }],
    },
    orderBy: [{ broker: { companyName: "asc" } }, { createdAt: "asc" }],
    select: {
      id: true,
      nickname: true,
      titleEn: true,
      titleAr: true,
      status: true,
      rentMode: true,
      propertyType: { select: { nameEn: true, nameAr: true, channexType: true } },
      channelConnections: { where: { state: "CONNECTED", createdAt: { lte: at } }, select: { id: true } },
      unitTypes: {
        where: { createdAt: { lte: at } },
        select: {
          kind: true,
          count: true,
          rates: { where: { createdAt: { lte: at } }, select: { id: true } },
          channelLinks: { where: { confirmed: true, createdAt: { lte: at } }, select: { id: true } },
        },
      },
    },
  });

  const costRows: CostRow[] = rows.map((p) => {
    const channexType = p.propertyType?.channexType ?? "";
    const billing = billingFor(channexType);
    const units = p.unitTypes.map((u) => ({ kind: u.kind as UnitKind, count: u.count }));
    const unitCount = billing === "property" ? p.unitTypes.length : rentalUnits(units);
    const rates = p.unitTypes.reduce((a, u) => a + u.rates.length, 0);
    const draft = p.status === "DRAFT";
    const billed = isBilled({
      draft,
      links: p.unitTypes.reduce((a, u) => a + u.channelLinks.length, 0),
      connections: p.channelConnections.length,
    });
    const input = { billing, units: unitCount, rates };
    const wouldCost = listingCost(input);
    return {
      id: p.id,
      name: p.nickname || p.titleEn || p.titleAr,
      type: p.propertyType ? (lang === "ar" ? p.propertyType.nameAr : p.propertyType.nameEn) : t.noType,
      channexType,
      billing,
      setup: setupText(p.rentMode, units, billing, t),
      units: billing === "property" ? t.roomTypes(unitCount) : String(unitCount),
      rates: draft ? null : rates,
      cost: billed ? wouldCost : 0,
      wouldCost,
      extra: extraRates(input),
      billed,
      draft,
    };
  });

  return { month, rows: costRows, totals: totals(costRows) };
}

export type ListingCostPage = Awaited<ReturnType<typeof loadListingCost>>;
