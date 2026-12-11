import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { canAccess } from "@/lib/access";
import { getDict } from "@/lib/lang";
import { OPS_PROPS_DICTS } from "@/lib/ops-properties-i18n";
import { loadOpsProperties } from "@/lib/ops-properties-data";
import { AppShell } from "@/components/ops/AppShell";
import { NoAccess } from "@/components/ops/PageStates";
import { PropertiesView } from "./PropertiesView";

export const metadata: Metadata = { title: "Omnirent Ops · Properties" };

// Ops › Properties, view only (Claude Design Ops_Properties, v98).
export default async function OpsPropertiesPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/login");
  const { lang, t } = await getDict();
  const shell = { user: me, lang, t, active: "properties" as const, back: "/properties", title: OPS_PROPS_DICTS[lang].title };
  if (!canAccess(me.moduleKeys, "properties_view")) {
    return (
      <AppShell {...shell}>
        <NoAccess t={t} roleName={me.roleName} />
      </AppShell>
    );
  }
  const data = await loadOpsProperties(lang);
  return (
    <AppShell {...shell}>
      <PropertiesView lang={lang} initial={data} canOnboarding={canAccess(me.moduleKeys, "onboarding")} />
    </AppShell>
  );
}
