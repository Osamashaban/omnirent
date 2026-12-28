// An owner's account after the free trial ends without a payment (Claude
// Design AccountPaused, 2026-12-26): sync to the booking platforms stops,
// every page turns read-only except plan and billing, and both come back as
// soon as Ops records a payment. Pure functions and texts only, so they can
// be tested without a database.

import type { AccessMap, Area } from "./team-rules";

export type PauseLang = "ar" | "en";

// "Your data stays here, read-only, for N more days" counts from the trial's
// last day.
export const READ_ONLY_DAYS = 30;
// "Payment received" shows for this long after the payment is recorded,
// until dismissed.
export const PAID_NOTICE_DAYS = 7;

// What still works while paused: plan and billing. Everything else drops to
// view only (areas a role can't see at all stay hidden).
const STILL_EDITABLE: Area[] = ["bill"];

export type PauseDays = {
  trialEnd: string | null; // the trial's last day, Cairo calendar date
  paidUntil: string | null; // the last day a recorded payment covers
};

// Paused once the trial's last day has passed and no payment covers today,
// the same rule Ops › Onboarding uses for "Paused". Brokers Ops added
// themselves have no trial and are never paused.
export function isPausedOn(d: PauseDays, today: string): boolean {
  if (!d.trialEnd || d.trialEnd >= today) return false;
  return !(d.paidUntil && d.paidUntil >= today);
}

export function readOnlyDaysLeft(trialEndsAt: Date, now: Date): number {
  const days = Math.floor((now.getTime() - trialEndsAt.getTime()) / 86_400_000);
  return Math.max(1, READ_ONLY_DAYS - days);
}

export function pausedAccess(areas: AccessMap): AccessMap {
  const out = { ...areas };
  for (const key of Object.keys(out) as Area[]) {
    if (out[key] === "edit" && !STILL_EDITABLE.includes(key)) out[key] = "view";
  }
  return out;
}

// The "Payment received" notice: a payment recorded after the trial ended,
// in the last few days, not voided.
export function showPaidNotice(p: { createdAt: Date; voidedAt: Date | null } | null, trialEndsAt: Date | null, now: Date): boolean {
  if (!p || p.voidedAt || !trialEndsAt) return false;
  if (p.createdAt.getTime() < trialEndsAt.getTime()) return false;
  return now.getTime() - p.createdAt.getTime() <= PAID_NOTICE_DAYS * 86_400_000;
}

const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

// "2026-12-28" -> "Dec 28" / "28 ديسمبر"; with year "Dec 28, 2026" / "28 ديسمبر 2026".
export function pauseDate(iso: string, lang: PauseLang, withYear = false): string {
  const y = iso.slice(0, 4);
  const m = Number(iso.slice(5, 7)) - 1;
  const d = Number(iso.slice(8, 10));
  if (lang === "ar") return `${d} ${MONTHS_AR[m]}${withYear ? ` ${y}` : ""}`;
  return `${MONTHS_EN[m]} ${d}${withYear ? `, ${y}` : ""}`;
}

// "30 more days" / "30 يوماً", with the noun counted properly.
export function daysText(n: number, lang: PauseLang): string {
  if (lang === "en") return n === 1 ? "1 more day" : `${n} more days`;
  if (n === 1) return "يوم واحد";
  if (n === 2) return "يومين";
  if (n <= 10) return `${n} أيام`;
  return `${n} يوماً`;
}

export function fill(s: string, o: Record<string, string>): string {
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (o[k] != null ? o[k] : m));
}

const en = {
  bannerTitle: "Your free trial ended on {d}. Sync to your booking platforms is paused.",
  bannerBody:
    "Prices and dates no longer update on Airbnb and Booking.com, so a booking on one platform won’t close the dates on the others. Your data stays here, read-only, for {n}.",
  choosePlan: "Choose a plan",
  whatsapp: "Message us on WhatsApp",
  paidTitle: "Payment received. Sync is back on.",
  paidBody: "Your {p} plan is active until {d}. We’re sending your latest prices and dates to every platform now, and every page can be edited again.",
  dismiss: "Dismiss",
  syncPaused: "Sync paused",
  cardTitle: "Your account is read-only until you choose a plan",
  pausedNow: "Paused now",
  pausedList: ["Price and date updates to Airbnb and Booking.com", "Closing dates on other platforms after a booking", "Any change or new direct booking in Omnirent"],
  stillWorks: "Still works",
  stillList: ["Seeing your bookings, guests and calendar", "Plan and billing, and your profile", "Platforms keep taking bookings as usual"],
  cardPay:
    "Pay by bank transfer, InstaPay, Vodafone Cash or cash. Sync and editing come back within minutes of our team recording your payment, and we resend all your prices and dates.",
  lockedTitle: "Your account is read-only",
  lockedBody: "Your free trial ended, so changes are paused. Choose a plan and we turn editing and sync back on as soon as we record your payment.",
  close: "Close",
  planTitle: "Choose your plan",
  trialPlan: "Trial plan:",
  trialEnded: "Trial ended on {d}",
  waysToPay: "Ways to pay",
  methods: "Bank transfer · InstaPay · Vodafone Cash · Cash",
  payNote: "Message us and we’ll send the amount and payment details. Sync comes back as soon as we record the payment.",
  callBack: "Call me back",
  calledBack: "We got your request. Our team will call you today.",
  failed: "Something went wrong. Try again.",
  guestNote: "Contacting a guest always works. Editing, cancelling and recording stop until you pay.",
  calHint: "Tap any day to see its price. Editing is paused until you pay.",
  paused: "Paused",
  whatsappMessage: "Hi Omnirent, my free trial ended and I’d like to choose a plan.",
};

export type PauseDict = typeof en;

const ar: PauseDict = {
  bannerTitle: "انتهت تجربتك المجانية في {d}. المزامنة مع منصات الحجز متوقفة.",
  bannerBody:
    "الأسعار والتواريخ لم تعد تتحدّث على Airbnb وBooking.com، لذلك الحجز على منصة لن يغلق التواريخ على المنصات الأخرى. بياناتك محفوظة هنا للعرض فقط لمدة {n}.",
  choosePlan: "اختر باقة",
  whatsapp: "راسلنا على واتساب",
  paidTitle: "استلمنا الدفعة. المزامنة تعمل من جديد.",
  paidBody: "باقة {p} مفعّلة حتى {d}. نرسل الآن أحدث أسعارك وتواريخك لكل المنصات، وكل الصفحات قابلة للتعديل.",
  dismiss: "إخفاء",
  syncPaused: "المزامنة متوقفة",
  cardTitle: "حسابك للعرض فقط حتى تختار باقة",
  pausedNow: "متوقف الآن",
  pausedList: ["إرسال الأسعار والتواريخ لـ Airbnb وBooking.com", "غلق التواريخ تلقائياً بعد كل حجز", "أي تعديل أو حجز مباشر جديد في Omnirent"],
  stillWorks: "ما زال يعمل",
  stillList: ["عرض الحجوزات والضيوف والتقويم", "الباقة والفواتير، وملفك الشخصي", "الحجوزات تصل على المنصات كالمعتاد"],
  cardPay: "ادفع بالتحويل البنكي أو InstaPay أو فودافون كاش أو نقداً. تعود المزامنة والتعديل خلال دقائق من تسجيل فريقنا للدفعة، ونرسل كل أسعارك وتواريخك من جديد.",
  lockedTitle: "حسابك للعرض فقط",
  lockedBody: "انتهت تجربتك المجانية، لذلك التعديل متوقف. اختر باقة ونعيد التعديل والمزامنة فور تسجيل دفعتك.",
  close: "إغلاق",
  planTitle: "اختر باقتك",
  trialPlan: "باقة التجربة:",
  trialEnded: "انتهت التجربة في {d}",
  waysToPay: "طرق الدفع",
  methods: "تحويل بنكي · InstaPay · فودافون كاش · نقداً",
  payNote: "راسلنا لنرسل لك المبلغ وتفاصيل الدفع. تعود المزامنة فور تسجيل الدفعة.",
  callBack: "اتصلوا بي",
  calledBack: "وصلنا طلبك. سيتصل بك فريقنا اليوم.",
  failed: "حدث خطأ. حاول مرة أخرى.",
  guestNote: "التواصل مع الضيف مسموح دائماً. التعديل والإلغاء والتسجيل تتوقف حتى الدفع.",
  calHint: "اضغط أي يوم لترى السعر. التعديل متوقف حتى الدفع.",
  paused: "متوقفة",
  whatsappMessage: "مرحباً Omnirent، انتهت تجربتي المجانية وأريد اختيار باقة.",
};

export const PAUSE_DICTS: Record<PauseLang, PauseDict> = { en, ar };
