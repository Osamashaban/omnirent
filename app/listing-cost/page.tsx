import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { canAccess } from "@/lib/access";
import { getDict } from "@/lib/lang";
import { LISTING_COST_DICTS } from "@/lib/listing-cost-i18n";
import { loadListingCost } from "@/lib/listing-cost-data";
import { monthOptions, pickMonth } from "@/lib/listing-cost-rules";
import { AppShell } from "@/components/ops/AppShell";
import { Lock } from "@/components/ops/icons";
import { CostView } from "./CostView";

export const metadata: Metadata = { title: "Omnirent Ops · Listing cost" };

// Ops › Listing cost (Claude Design CostList, v106). Read only.
export default async function ListingCostPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const me = await getCurrentUser();
  if (!me) redirect("/login");
  const { lang, t } = await getDict();
  const c = LISTING_COST_DICTS[lang];
  const shell = { user: me, lang, t, active: "listing_cost" as const, back: "/listing-cost", title: c.title };
  if (!canAccess(me.moduleKeys, "listing_cost")) {
    return (
      <AppShell {...shell}>
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-[#D1D5DB] bg-white px-6 py-12 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#F3F4F6] text-[#4B5563]">
            <Lock size={26} />
          </span>
          <h2 className="m-0 text-[20px] font-bold">{c.noAccessTitle}</h2>
          <p className="m-0 max-w-[460px] text-[15px] leading-[1.7] text-[#4B5563]">{c.noAccessBody}</p>
        </div>
      </AppShell>
    );
  }
  const now = new Date();
  const month = pickMonth((await searchParams).month, now);
  const data = await loadListingCost(lang, month, now);
  return (
    <AppShell {...shell}>
      <CostView lang={lang} data={data} months={monthOptions(now)} />
    </AppShell>
  );
}
