// Pages a plan doesn't include are left out of the owner's menu (Ossama,
// 27 Dec 2026: "we can hide them from the plan that's unpaid"). Today that is
// Reviews, which only the Business plan or a Reviews extra includes. The page
// itself still explains the plan if someone opens its address directly.

import { getSiteSettings } from "./site-settings";
import { accountModules } from "./plan-modules";
import type { CurrentBroker } from "./broker-auth";

export async function planHasReviews(current: CurrentBroker, now = new Date()): Promise<boolean> {
  const site = await getSiteSettings();
  const b = current.broker;
  return accountModules(site, { id: b.id, planId: b.planId, propertyKind: b.propertyKind ?? null }, now).reviews;
}
