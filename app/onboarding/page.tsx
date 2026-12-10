import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { canAccess } from "@/lib/access";
import { getDict } from "@/lib/lang";
import { ONBOARDING_DICTS } from "@/lib/onboarding-i18n";
import { loadOnboarding } from "@/lib/onboarding-data";
import { AppShell } from "@/components/ops/AppShell";
import { NoAccess } from "@/components/ops/PageStates";
import { OnboardingView } from "./OnboardingView";

export const metadata: Metadata = { title: "Omnirent Ops · Onboarding" };

// Ops › Onboarding (Claude Design Ops_Onboarding, v96).
export default async function OnboardingPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/login");
  const { lang, t } = await getDict();
  const shell = { user: me, lang, t, active: "onboarding" as const, back: "/onboarding", title: ONBOARDING_DICTS[lang].title };
  if (!canAccess(me.moduleKeys, "onboarding")) {
    return (
      <AppShell {...shell}>
        <NoAccess t={t} roleName={me.roleName} />
      </AppShell>
    );
  }
  const data = await loadOnboarding(lang);
  return (
    <AppShell {...shell}>
      <OnboardingView lang={lang} initial={data} />
    </AppShell>
  );
}
