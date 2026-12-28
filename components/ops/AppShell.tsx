// The signed-in Ops dashboard frame: sidebar on desktop, a top bar with a
// slide-out menu under 900px. The sidebar shows only the modules the signed-in
// user's role has. Order from design v98, with Alerts first (design v104,
// red count of open Urgent and Ops-only alerts): Alerts, Onboarding (with how many accounts
// need action), Leads (with how many are new), Properties and Brokers at the
// top level, then the Settings group (Users, Property types, Countries &
// cities and Trial and plans), each shown only when the role has its module.

import Link from "next/link";
import { signOut } from "@/app/actions/auth";
import type { CurrentUser } from "@/lib/auth";
import { canAccess } from "@/lib/access";
import type { ModuleKey } from "@/lib/modules";
import type { Dict, Lang } from "@/lib/i18n";
import { LogoMark, Wordmark } from "./Logo";
import { LangButton } from "./LangButton";
import { MobileMenu } from "./MobileMenu";
import { Bell, Briefcase, Building, Chevron, Flag, Inbox, LogOut, Receipt, Settings } from "./icons";
import { Initials } from "./ui";
import { needsActionCount } from "@/lib/onboarding-data";
import { newLeadsCount } from "@/lib/leads-data";
import { opsAlertsBadge } from "@/lib/alert-data";

export type NavKey = "alerts" | "onboarding" | "leads" | "properties" | "brokers" | "listing_cost" | "users" | "property_types" | "countries" | "trial_plans";

type Props = { user: CurrentUser; lang: Lang; t: Dict; active: NavKey; back: string; title: string; children: React.ReactNode };

export async function AppShell({ user, lang, t, active, back, title, children }: Props) {
  const badge = canAccess(user.moduleKeys, "onboarding") ? await needsActionCount().catch(() => null) : null;
  const leadsBadge = canAccess(user.moduleKeys, "leads") ? await newLeadsCount().catch(() => null) : null;
  const alertsBadge = canAccess(user.moduleKeys, "alerts") ? await opsAlertsBadge().catch(() => null) : null;
  const nav = <SideNav user={user} t={t} active={active} badges={{ onboarding: badge, leads: leadsBadge, alerts: alertsBadge }} />;
  const footer = <UserCard user={user} t={t} lang={lang} back={back} />;
  return (
    <div
      lang={lang}
      dir={lang === "ar" ? "rtl" : "ltr"}
      className="flex min-h-screen bg-[#F9FAFB] text-[#111827] [font-family:var(--font-outfit),var(--font-plex-arabic),sans-serif] max-[899px]:flex-col"
    >
      <aside className="sticky top-0 hidden h-screen w-[248px] flex-none flex-col gap-7 border-e border-[#E5E7EB] bg-white px-3.5 py-5 min-[900px]:flex">
        <Brand t={t} />
        {nav}
        <div className="mt-auto">{footer}</div>
      </aside>
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-[#E5E7EB] bg-white px-2 min-[900px]:hidden">
        <MobileMenu openLabel={t.openMenu} closeLabel={t.closeMenu} brand={<Brand t={t} />} footer={footer}>
          {nav}
        </MobileMenu>
        <span className="flex-1 text-[17px] font-bold">{title}</span>
        <Initials name={user.name} size={32} />
        <span className="w-2" />
      </header>
      <main className="flex min-w-0 max-w-[1280px] flex-1 flex-col gap-6 px-4 py-4 min-[900px]:px-10 min-[900px]:py-8">{children}</main>
    </div>
  );
}

function Brand({ t }: { t: Dict }) {
  return (
    <div className="flex items-center gap-2.5 px-2">
      <LogoMark />
      <Wordmark className="text-[19px]" />
      <span className="rounded-full bg-[#EAF3DE] px-2 py-0.5 text-[11px] font-bold text-[#3B6D11]">{t.opsBadge}</span>
    </div>
  );
}

type TopLink = { key: NavKey; module: ModuleKey; href: string; label: string; icon: React.ReactNode; badge?: number | null; red?: boolean };

const topClass =
  "flex h-10 items-center gap-2.5 rounded-lg px-3 text-[14px] font-medium text-[#4B5563] no-underline aria-[current=page]:bg-[#EAF3DE] aria-[current=page]:font-semibold aria-[current=page]:text-[#27500A] hover:bg-[#F3F4F6]";

function SideNav({
  user,
  t,
  active,
  badges,
}: {
  user: CurrentUser;
  t: Dict;
  active: NavKey;
  badges: { onboarding: number | null; leads: number | null; alerts: number | null };
}) {
  const links: { key: NavKey; module: ModuleKey; href: string; label: string }[] = [
    { key: "users", module: "users_roles", href: "/settings/users", label: t.usersNav },
    { key: "property_types", module: "property_types", href: "/settings/property-types", label: t.propertyTypesNav },
    { key: "countries", module: "countries_cities", href: "/settings/countries", label: t.countriesNav },
    { key: "trial_plans", module: "trial_plans", href: "/settings/trial-plans", label: t.trialPlansNav },
  ];
  const top: TopLink[] = [
    { key: "alerts", module: "alerts", href: "/alerts", label: t.alertsNav, icon: <Bell />, badge: badges.alerts, red: true },
    { key: "onboarding", module: "onboarding", href: "/onboarding", label: t.onboardingNav, icon: <Flag />, badge: badges.onboarding },
    { key: "leads", module: "leads", href: "/leads", label: t.leadsNav, icon: <Inbox />, badge: badges.leads },
    { key: "properties", module: "properties_view", href: "/properties", label: t.propertiesNav, icon: <Building /> },
    { key: "brokers", module: "brokers", href: "/brokers", label: t.brokersNav, icon: <Briefcase /> },
    { key: "listing_cost", module: "listing_cost", href: "/listing-cost", label: t.listingCostNav, icon: <Receipt /> },
  ];
  const allowed = links.filter((l) => canAccess(user.moduleKeys, l.module));
  const shownTop = top.filter((l) => canAccess(user.moduleKeys, l.module));
  if (allowed.length === 0 && shownTop.length === 0) return <nav aria-label={t.mainMenu} />;
  return (
    <nav aria-label={t.mainMenu} className="flex flex-col gap-1">
      {shownTop.map((l) => (
        <Link key={l.key} href={l.href} aria-current={active === l.key ? "page" : undefined} className={topClass}>
          {l.icon}
          <span className="flex-1">{l.label}</span>
          {l.badge ? (
            <span className={`rounded-full px-2 py-px text-[12px] font-bold ${l.red ? "bg-[#DC2626] text-white" : "bg-[#FEF3C7] text-[#92400E]"}`}>{l.badge}</span>
          ) : null}
        </Link>
      ))}
      {allowed.length > 0 && (
      /* The arrow opens and closes the group; it starts open on every page. */
      <details open className="group">
        <summary className="flex h-10 cursor-pointer list-none items-center gap-2.5 rounded-lg px-3 text-[14px] font-semibold text-[#111827] hover:bg-[#F3F4F6] [&::-webkit-details-marker]:hidden">
          <Settings />
          {t.settings}
          <Chevron className="ms-auto -rotate-90 text-[#6B7280] transition-transform group-open:rotate-0 rtl:rotate-90 rtl:group-open:rotate-0" />
        </summary>
        <div className="mt-1 flex flex-col gap-0.5 ps-7">
          {allowed.map((l) => (
            <Link
              key={l.key}
              href={l.href}
              aria-current={active === l.key ? "page" : undefined}
              className="flex h-9 items-center rounded-lg px-3 text-[14px] font-medium text-[#4B5563] no-underline aria-[current=page]:bg-[#EAF3DE] aria-[current=page]:font-semibold aria-[current=page]:text-[#27500A] hover:bg-[#F3F4F6]"
            >
              {l.label}
            </Link>
          ))}
        </div>
      </details>
      )}
    </nav>
  );
}

function UserCard({ user, t, lang, back }: { user: CurrentUser; t: Dict; lang: Lang; back: string }) {
  return (
    <div className="flex flex-col gap-3">
      <LangButton lang={lang} t={t} back={back} />
      <div className="flex items-center gap-2.5 rounded-xl border border-[#E5E7EB] p-3">
        <Initials name={user.name} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[14px] font-semibold">{user.name}</span>
          <span className="truncate text-[12px] text-[#6B7280]">{user.roleName}</span>
        </div>
        <form action={signOut}>
          <button
            type="submit"
            aria-label={t.signOut}
            title={t.signOut}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6]"
          >
            <LogOut className="rtl:rotate-180" />
          </button>
        </form>
      </div>
    </div>
  );
}
