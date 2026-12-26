import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { canAccess, canAct } from "@/lib/access";
import { getDict } from "@/lib/lang";
import { LEADS_DICTS } from "@/lib/leads-i18n";
import { loadLeads } from "@/lib/leads-data";
import { AppShell } from "@/components/ops/AppShell";
import { NoAccess } from "@/components/ops/PageStates";
import { LeadsView } from "./LeadsView";

export const metadata: Metadata = { title: "Omnirent Ops · Leads" };

// Ops › Leads (Claude Design Ops_Leads, v98).
export default async function LeadsPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/login");
  const { lang, t } = await getDict();
  const shell = { user: me, lang, t, active: "leads" as const, back: "/leads", title: LEADS_DICTS[lang].title };
  if (!canAccess(me.moduleKeys, "leads")) {
    return (
      <AppShell {...shell}>
        <NoAccess t={t} roleName={me.roleName} />
      </AppShell>
    );
  }
  const data = await loadLeads();
  return (
    <AppShell {...shell}>
      <LeadsView lang={lang} me={me.id} initial={data} canAct={canAct(me.actKeys, "leads")} />
    </AppShell>
  );
}
