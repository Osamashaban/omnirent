// What the paused-account banner, dialogs and "Payment received" notice
// show (Claude Design AccountPaused). Loaded by the broker frame for every
// signed-in page.

import { cookies } from "next/headers";
import { prisma } from "./db";
import { getSiteSettings } from "./site-settings";
import { whatsappLinkFor } from "./trial-plans-rules";
import { supportWhatsapp } from "./support";
import { calendarToday } from "./calendar-data";
import type { CurrentBroker } from "./broker-auth";
import { PAUSE_DICTS, daysText, pauseDate, readOnlyDaysLeft, showPaidNotice, type PauseLang } from "./pause-rules";

export const PAID_SEEN_COOKIE = "omni_paid_seen";

export type PauseView = {
  lang: PauseLang;
  paused: boolean;
  trialEnd: string; // "Dec 28"
  trialEndFull: string; // "Dec 28, 2026"
  days: string; // "30 more days"
  planName: string;
  whatsapp: string; // wa.me link, or ""
  paid: { id: string; plan: string; until: string } | null;
};

function waLink(cc: string, number: string, message: string): string {
  if (number.trim()) return `${whatsappLinkFor(cc || "+20", number)}?text=${encodeURIComponent(message)}`;
  const env = supportWhatsapp()?.replace(/\D/g, "");
  return env ? `https://wa.me/${env}?text=${encodeURIComponent(message)}` : "";
}

export async function pauseView(current: CurrentBroker, lang: PauseLang, now = new Date()): Promise<PauseView | null> {
  const b = current.broker;
  if (!b.trialEndsAt) return null;
  let paid: PauseView["paid"] = null;
  if (!current.paused) {
    const last = await prisma.brokerPayment.findFirst({
      where: { brokerId: b.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, planId: true, createdAt: true, voidedAt: true },
    });
    const seen = (await cookies()).get(PAID_SEEN_COOKIE)?.value;
    if (last && seen !== last.id && showPaidNotice(last, b.trialEndsAt, now) && b.paidUntil) {
      const site = await getSiteSettings();
      const plan = site.plans.find((p) => p.id === last.planId);
      paid = { id: last.id, plan: plan ? plan[lang] : last.planId, until: pauseDate(b.paidUntil.toISOString().slice(0, 10), lang, true) };
    }
    if (!paid) return null;
  }
  const site = await getSiteSettings();
  const plan = site.plans.find((p) => p.id === b.planId) ?? site.plans.find((p) => p.id === (b.propertyKind === "hostel" ? site.hostelTrialPlan : site.trialPlan));
  const end = calendarToday(b.trialEndsAt);
  return {
    lang,
    paused: current.paused,
    trialEnd: pauseDate(end, lang),
    trialEndFull: pauseDate(end, lang, true),
    days: daysText(readOnlyDaysLeft(b.trialEndsAt, now), lang),
    planName: plan ? plan[lang] : "",
    whatsapp: waLink(site.whatsappCountry, site.whatsappNumber, PAUSE_DICTS[lang].whatsappMessage),
    paid,
  };
}
