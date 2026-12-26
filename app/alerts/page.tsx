import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { canAccess, canAct } from "@/lib/access";
import { getDict } from "@/lib/lang";
import { ALERT_DICTS } from "@/lib/alert-i18n";
import { loadOpsAlerts } from "@/lib/alert-data";
import { AppShell } from "@/components/ops/AppShell";
import { Lock } from "@/components/ops/icons";
import { OpsAlertsView } from "./OpsAlertsView";

export const metadata: Metadata = { title: "Omnirent Ops · Alerts" };

// Ops › Alerts (Claude Design Ops_Alerts, v104): first in the Ops menu, for
// roles with the "Alerts" module.
export default async function OpsAlertsPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/login");
  const { lang, t } = await getDict();
  const a = ALERT_DICTS[lang];
  const shell = { user: me, lang, t, active: "alerts" as const, back: "/alerts", title: a.title };
  if (!canAccess(me.moduleKeys, "alerts")) {
    return (
      <AppShell {...shell}>
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-[#D1D5DB] bg-white px-6 py-12 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#F3F4F6] text-[#4B5563]">
            <Lock size={26} />
          </span>
          <h2 className="m-0 text-[20px] font-bold">{a.noAccessTitle}</h2>
          <p className="m-0 max-w-[460px] text-[15px] leading-[1.7] text-[#4B5563]">{a.noAccessBody}</p>
        </div>
      </AppShell>
    );
  }
  const data = await loadOpsAlerts(me, lang);
  return (
    <AppShell {...shell}>
      <OpsAlertsView lang={lang} initial={data} canAct={canAct(me.actKeys, "alerts")} />
    </AppShell>
  );
}
