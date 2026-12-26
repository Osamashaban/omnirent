import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { canAccess, canAct } from "@/lib/access";
import { getDict } from "@/lib/lang";
import { TRIAL_PLANS_DICTS } from "@/lib/trial-plans-i18n";
import { loadTrialPlans } from "@/lib/site-settings";
import { AppShell } from "@/components/ops/AppShell";
import { TrialPlansView } from "./TrialPlansView";
import { TrialPlansNoAccess } from "./NoAccess";

export const metadata: Metadata = { title: "Omnirent Ops · Trial and plans" };
export const dynamic = "force-dynamic";

// Ops › Settings › Trial and plans (Claude Design Ops_Trial_Plans, v97).
export default async function TrialPlansPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/login");
  const { lang, t } = await getDict();
  const tp = TRIAL_PLANS_DICTS[lang];
  const shell = { user: me, lang, t, active: "trial_plans" as const, back: "/settings/trial-plans", title: tp.title };
  if (!canAccess(me.moduleKeys, "trial_plans")) {
    return (
      <AppShell {...shell}>
        <TrialPlansNoAccess lang={lang} />
      </AppShell>
    );
  }
  let data: Awaited<ReturnType<typeof loadTrialPlans>> | null = null;
  try {
    data = await loadTrialPlans();
  } catch (err) {
    console.error("trial and plans: couldn't load", err);
  }
  return (
    <AppShell {...shell}>
      <TrialPlansView lang={lang} initial={data} loadError={!data} meName={me.name} canAct={canAct(me.actKeys, "trial_plans")} />
    </AppShell>
  );
}
