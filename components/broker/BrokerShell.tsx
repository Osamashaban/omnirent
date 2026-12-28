// The signed-in broker app frame (app.getomnirent.com): sidebar on desktop
// with the company card, the Home, Alerts (design v104, with a red count of
// open Urgent and Important alerts), Properties, Calendar, Channels, Bookings and
// Guests links, Settings under a divider (design v103) and the user card.
// Links to areas the person's role can't open are left out;
// under 900px a top bar instead. As in Ops, the language button sits above
// the user card.

import Link from "next/link";
import { brokerSignOut } from "@/app/actions/broker-auth";
import type { CurrentBroker } from "@/lib/broker-auth";
import type { Lang } from "@/lib/i18n";
import type { PropertyDict } from "@/lib/property-i18n";
import { LogoMark, Wordmark } from "@/components/ops/Logo";
import { MobileMenu } from "@/components/ops/MobileMenu";
import { LogOut, X } from "@/components/ops/icons";
import { Initials } from "@/components/ops/ui";
import { Building, CalendarIcon, Plug } from "./property-icons";
import { CalendarCheck, Users } from "./booking-icons";
import { BrokerLangButton } from "./BrokerLangButton";
import { TEAM_DICTS } from "@/lib/team-i18n";
import { REVIEW_DICTS } from "@/lib/review-i18n";
import { SECTION_AREA, roleName, type AccessMap } from "@/lib/team-rules";
import { alertsBadge } from "@/lib/alert-data";
import { ALERT_DICTS } from "@/lib/alert-i18n";
import { pauseView } from "@/lib/pause-view";
import { planHasReviews } from "@/lib/plan-menu";
import { PauseProvider } from "./Paused";

export type BrokerSection = "home" | "alerts" | "properties" | "calendar" | "channels" | "bookings" | "guests" | "reviews" | "settings";

// The frame is the layout of every Properties and Calendar page, so the
// sidebar stays put while pages load. Each page draws its own phone top bar:
// the list and calendar have the menu button, the wizard and property page a
// close (X) back to the list.
export async function BrokerFrame({
  current,
  lang,
  p,
  section = "properties",
  children,
}: {
  current: CurrentBroker;
  lang: Lang;
  p: PropertyDict;
  section?: BrokerSection;
  children: React.ReactNode;
}) {
  const alerts = await alertsBadge(current).catch(() => 0);
  const pause = await pauseView(current, lang).catch(() => null);
  const reviews = await planHasReviews(current).catch(() => true);
  return (
    <div
      lang={lang}
      dir={lang === "ar" ? "rtl" : "ltr"}
      className="flex min-h-screen bg-[#F9FAFB] text-[#111827] [font-family:var(--font-outfit),var(--font-plex-arabic),sans-serif] max-[899px]:flex-col"
    >
      <aside className="sticky top-0 hidden h-screen w-[248px] flex-none flex-col gap-5 border-e border-[#E5E7EB] bg-white px-3.5 py-5 min-[900px]:flex">
        <Brand />
        <CompanyCard current={current} p={p} />
        <SideNav p={p} section={section} areas={current.access.areas} settings={TEAM_DICTS[lang].settings} alerts={alerts} lang={lang} reviews={reviews} />
        <div className="mt-auto">
          <UserCard current={current} p={p} lang={lang} />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <PauseProvider view={pause}>{children}</PauseProvider>
      </div>
    </div>
  );
}

// The page body inside the frame.
export { BrokerMain } from "./BrokerMain";

const phoneBarClass = "sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-[#E5E7EB] bg-white px-2 min-[900px]:hidden";

// Phone top bar with the slide-out menu (the properties list, the calendar).
export async function BrokerMenuBar({
  current,
  lang,
  p,
  title,
  section = "properties",
  action,
}: {
  current: CurrentBroker;
  lang: Lang;
  p: PropertyDict;
  title: string;
  section?: BrokerSection;
  // Shown instead of the user's initials (the Channels bell).
  action?: React.ReactNode;
}) {
  const alerts = await alertsBadge(current).catch(() => 0);
  const reviews = await planHasReviews(current).catch(() => true);
  return (
    <header className={phoneBarClass}>
      <MobileMenu openLabel={p.openMenu} closeLabel={p.closeMenu} brand={<Brand />} footer={<UserCard current={current} p={p} lang={lang} />}>
        <CompanyCard current={current} p={p} />
        <SideNav p={p} section={section} areas={current.access.areas} settings={TEAM_DICTS[lang].settings} alerts={alerts} lang={lang} reviews={reviews} />
      </MobileMenu>
      <span className="min-w-0 flex-1 truncate text-[17px] font-bold">{title}</span>
      {action ?? (
        <>
          <Initials name={current.user.name} size={32} />
          <span className="w-2" />
        </>
      )}
    </header>
  );
}

// Phone top bar with a close (X) back to the list (wizard, property page).
export function BrokerCloseBar({ userName, p, title, href = "/broker/properties" }: { userName: string; p: PropertyDict; title: string; href?: string }) {
  return (
    <header className={phoneBarClass}>
      <Link href={href} aria-label={p.close} className="flex h-11 w-11 items-center justify-center rounded-lg text-[#111827]">
        <X />
      </Link>
      <span className="min-w-0 flex-1 truncate text-[17px] font-bold">{title}</span>
      <Initials name={userName} size={32} />
      <span className="w-2" />
    </header>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5 px-2">
      <LogoMark />
      <Wordmark className="text-[19px]" />
    </div>
  );
}

function CompanyCard({ current, p }: { current: CurrentBroker; p: PropertyDict }) {
  const initials = current.broker.companyName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-2.5">
      <span aria-hidden="true" className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-[#173404] text-[12px] font-bold text-white">
        {initials}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-[14px] font-semibold">{current.broker.companyName}</span>
        <span className="truncate text-[12px] text-[#6B7280]">{p.brokerAccount}</span>
      </span>
    </div>
  );
}

const navLinkClass =
  "flex h-10 items-center gap-2.5 rounded-lg px-3 text-[14px] font-medium text-[#4B5563] no-underline aria-[current=page]:bg-[#EAF3DE] aria-[current=page]:font-semibold aria-[current=page]:text-[#27500A] hover:bg-[#F3F4F6]";

function SideNav({
  p,
  section,
  areas,
  settings,
  alerts,
  lang,
  reviews,
}: {
  p: PropertyDict;
  section: BrokerSection;
  areas: AccessMap;
  settings: string;
  alerts: number;
  lang: Lang;
  // false when the account's plan doesn't include Reviews: the link is hidden.
  reviews: boolean;
}) {
  const links: { key: Exclude<BrokerSection, "alerts" | "settings">; href: string; label: string; icon: React.ReactNode }[] = [
    { key: "home", href: "/broker", label: p.home, icon: <HomeIcon /> },
    { key: "properties", href: "/broker/properties", label: p.properties, icon: <Building /> },
    { key: "calendar", href: "/broker/calendar", label: p.calendar, icon: <CalendarIcon /> },
    { key: "channels", href: "/broker/channels", label: p.channels, icon: <Plug /> },
    { key: "bookings", href: "/broker/bookings", label: p.bookings, icon: <CalendarCheck /> },
    { key: "guests", href: "/broker/guests", label: p.guests, icon: <Users /> },
    // Reviews (design v105): after Guests, opened by the same role area.
    { key: "reviews", href: "/broker/reviews", label: REVIEW_DICTS[lang].title, icon: <StarIcon /> },
  ];
  const a = ALERT_DICTS[lang];
  const shown = links.filter((l) => areas[SECTION_AREA[l.key]] !== "none" && (l.key !== "reviews" || reviews));
  const item = (l: (typeof links)[number]) => (
    <Link key={l.key} href={l.href} aria-current={section === l.key ? "page" : undefined} className={navLinkClass}>
      {l.icon}
      {l.label}
    </Link>
  );
  return (
    <nav aria-label={p.mainMenu} className="flex flex-col gap-1">
      {shown.filter((l) => l.key === "home").map(item)}
      {/* Alerts (design v104): under Home for everyone; each person sees the
          alerts for the areas and properties their role opens. */}
      <Link href="/broker/alerts" aria-current={section === "alerts" ? "page" : undefined} className={navLinkClass}>
        <BellIcon />
        <span className="flex-1">{a.title}</span>
        {alerts > 0 && (
          <span aria-label={`${alerts} ${a.title}`} className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DC2626] px-1.5 text-[12px] font-bold text-white">
            {alerts}
          </span>
        )}
      </Link>
      {shown.filter((l) => l.key !== "home").map(item)}
      <div aria-hidden="true" className="my-2 h-px bg-[#E5E7EB]" />
      <Link href="/broker/settings" aria-current={section === "settings" ? "page" : undefined} className={navLinkClass}>
        <GearIcon />
        {settings}
      </Link>
    </nav>
  );
}

function UserCard({ current, p, lang }: { current: CurrentBroker; p: PropertyDict; lang: Lang }) {
  return (
    <div className="flex flex-col gap-3">
      <BrokerLangButton lang={lang} label={p.otherLang} />
      <div className="flex items-center gap-2.5 rounded-xl border border-[#E5E7EB] p-3">
        <Initials name={current.user.name} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[14px] font-semibold">{current.user.name}</span>
          <span className="truncate text-[12px] text-[#6B7280]">{roleName(current.access.roleName, TEAM_DICTS[lang])}</span>
        </div>
        <form action={brokerSignOut}>
          <button
            type="submit"
            aria-label={p.signOut}
            title={p.signOut}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6]"
          >
            <LogOut className="rtl:rotate-180" />
          </button>
        </form>
      </div>
    </div>
  );
}

// Reviews (design App_Reviews, v105).
function StarIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      <path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z" />
    </svg>
  );
}

// Home (design App_Home, v94): the first item in the menu on every page.
function HomeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
      <path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </svg>
  );
}

// Settings (design v103): last in the menu, under a divider.
function GearIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

// Alerts (design v104): a bell.
export function BellIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      <path d="M10.268 21a2 2 0 0 0 3.464 0" />
      <path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" />
    </svg>
  );
}
