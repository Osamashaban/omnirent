// Where Ops sign-in lands (test scenario O1.1). The Ops dashboard has no home
// screen yet, so signing in opens the first module the role can use, in the
// sidebar's order (Alerts first, as in the design).

import { canAccess } from "./access.ts";
import type { ModuleKey } from "./modules.ts";

export const LANDING_ORDER: { module: ModuleKey; href: string }[] = [
  { module: "alerts", href: "/alerts" },
  { module: "onboarding", href: "/onboarding" },
  { module: "leads", href: "/leads" },
  { module: "properties_view", href: "/properties" },
  { module: "brokers", href: "/brokers" },
  { module: "listing_cost", href: "/listing-cost" },
  { module: "users_roles", href: "/settings/users" },
  { module: "property_types", href: "/settings/property-types" },
  { module: "countries_cities", href: "/settings/countries" },
  { module: "trial_plans", href: "/settings/trial-plans" },
];

// The first page this role may open, or null when it has none built yet.
export function opsLandingPath(moduleKeys: readonly string[] | null | undefined): string | null {
  return LANDING_ORDER.find((l) => canAccess(moduleKeys, l.module))?.href ?? null;
}
