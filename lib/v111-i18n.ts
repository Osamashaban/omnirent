// Words for Claude Design v111 (page Channels_Enhancements_v111): calendar
// links, "Check and connect", "Price on this platform" and closing nights on
// one platform. Word for word from the design, Arabic and English.

import type { Lang } from "./i18n.ts";
import type { CheckFailure, CheckKind, CheckState } from "./connect-check-rules.ts";

type Fn<A extends unknown[] = [string]> = (...a: A) => string;

export type V111Dict = {
  // Calendar links
  icalIntro: string;
  icalTitle: string;
  icalSub: string;
  icalAdd: string;
  icalWarn: string;
  loading: string;
  icalEmptyT: string;
  icalEmpty: string;
  icalIn: string;
  icalOut: string;
  icalOutLabel: string;
  copy: string;
  removeLink: string;
  icalAddTitle: string;
  platformName: string;
  platformPh: string;
  platformNameErr: string;
  aptsOnPlatform: string;
  aptsErr: string;
  cancel: string;
  createLinks: string;
  icalChecked: Fn<[number, number]>;
  icalBad: string;
  icalNone: string;
  icalCopied: string;
  icalRemoved: Fn;
  icalCreated: string;
  icalSaved: string;
  icalBadUrl: string;
  blockedBy: Fn;
  blockedNote: string;
  // Check and connect
  checkTitle: Fn;
  checking: Fn;
  checkItem: Record<CheckKind, string>;
  chip: Record<`${"req" | "opt"}-${"on" | "off"}` | "unused", string>;
  checkFix: Partial<Record<CheckKind, string>>;
  allOn: string;
  missingN: Fn<[number]>;
  okFound: Fn;
  okContracts: string;
  curLabel: string;
  curNote: Fn<[string, string]>;
  contractsT: string;
  contractsSub: string;
  contractsErr: string;
  checkAgain: string;
  connect: string;
  connectContracts: string;
  fixFirst: string;
  connectedNext: string;
  failT: Record<CheckFailure, Fn>;
  failSays: Fn<[string, string]>;
  failSteps: Record<CheckFailure, Fn>;
  stateLabel: Record<CheckState, string>;
  // Inntopia
  inntopiaErr: string;
  inntopiaChecking: string;
  inntopiaOk: Fn<[number]>;
  inntopiaWrong: string;
  inntopiaNoCodes: string;
  // Price on this platform
  priceTitle: Fn;
  priceIntro: string;
  samePrice: string;
  percent: string;
  fixed: string;
  direction: string;
  higher: string;
  lower: string;
  pctLabel: string;
  amountLabel: Fn;
  pctErr: string;
  amountErr: Fn;
  typesT: string;
  typesSub: string;
  yourPrice: Fn<[string, string]>;
  onPlatform: Fn<[string, string, string]>;
  minStayT: Fn;
  nights: string;
  minStayHelp: Fn<[number]>;
  minStayErr: Fn<[number]>;
  example: Fn<[string, string, string, string, string]>;
  exampleLabel: string;
  save: string;
  fixRed: string;
  priceSaved: Fn;
  priceFixed: Fn<[string, number]>;
  priceFixedDown: Fn<[string, number]>;
  // Close on one platform (Calendar)
  closeOnly: Fn;
  closeBtn: string;
  closeTxt: Fn<[string, string]>;
  willClose: string;
  staysOpen: string;
  closeErr: string;
  closeAll: string;
  closeChosen: string;
  platformsLabel: string;
  closedDone: Fn;
  closedMark: Fn;
  openAgain: string;
  reopened: string;
};

const en: V111Dict = {
  icalIntro: "For platforms we don’t connect directly, use a calendar link.",
  icalTitle: "Calendar links",
  icalSub: "For a platform that isn’t in our list, like Gathern.",
  icalAdd: "Connect with a calendar link",
  icalWarn:
    "Calendar links only share booked dates, not prices or bookings, and can be up to a few hours late. So a double booking is still possible. Use a direct connection whenever you can.",
  loading: "Loading…",
  icalEmptyT: "No calendar links yet",
  icalEmpty: "Add one for each platform we don’t connect directly, so you don’t update its calendar by hand.",
  icalIn: "Paste the platform’s calendar link here",
  icalOut: "Copy your Omnirent calendar link and paste it on the platform",
  icalOutLabel: "Omnirent calendar link",
  copy: "Copy",
  removeLink: "Remove link",
  icalAddTitle: "Connect with a calendar link",
  platformName: "Platform name",
  platformPh: "For example: Gathern",
  platformNameErr: "Enter the platform’s name.",
  aptsOnPlatform: "Apartments on this platform",
  aptsErr: "Pick at least one apartment.",
  cancel: "Cancel",
  createLinks: "Create links",
  icalChecked: (min, n) => `Last checked ${min < 1 ? "just now" : min === 1 ? "1 minute ago" : min < 60 ? `${min} minutes ago` : `${Math.round(min / 60)} hours ago`} · ${n === 1 ? "1 booked date" : `${n} booked dates`}`,
  icalBad: "Couldn’t read the link. Make sure it’s the export link (it usually ends in .ics) and try again.",
  icalNone: "No link added yet",
  icalCopied: "Link copied. Paste it in the platform’s calendar settings.",
  icalRemoved: (a) => `Removed the link for ${a}. We won’t block its dates anymore.`,
  icalCreated: "Links created. Copy the Omnirent link to the platform, and paste the platform’s link here.",
  icalSaved: "Saved. We read the link every 15 minutes.",
  icalBadUrl: "Enter a web link that starts with https://.",
  blockedBy: (p) => `Blocked by ${p}`,
  blockedNote: "Dates from a calendar link show as a grey “Blocked by …” bar, not a booking: no guest and no amount. We close them on every other platform.",
  checkTitle: (p) => `Check and connect · ${p}`,
  checking: (p) => `Checking with ${p} which connections are on…`,
  checkItem: {
    bookings: "Bookings",
    rates: "Rates and availability",
    reviews: "Guest reviews",
    reports: "Reports (no-shows and card changes)",
    content: "Content (photos and description)",
  },
  chip: { "req-on": "Required · on", "req-off": "Required · off", "opt-on": "Optional · on", "opt-off": "Optional · off", unused: "Not used by us" },
  checkFix: {
    bookings: "On Booking.com open Account › Connectivity provider, pick Channex.io (our connection partner) and switch on “Reservations”, then press Check again.",
    rates: "On Booking.com open Account › Connectivity provider, pick Channex.io (our connection partner) and switch on “Rates and availability”, then press Check again.",
    reviews: "Without it, reviews don’t show in Omnirent. Switch it on from the same Connectivity provider page if your plan includes Reviews.",
    reports: "Without it, no-shows and card changes aren’t reported to Omnirent. Switch it on from the same Connectivity provider page.",
    content: "You edit photos and the description on Booking.com directly. It can stay off.",
  },
  allOn: "All required connections are on. You can connect now.",
  missingN: (n) => (n === 1 ? "One required connection is missing. Fix it, then check again." : `${n} required connections are missing. Fix them, then check again.`),
  okFound: (p) => `We found the property on ${p} and everything is ready.`,
  okContracts: "We found the hotel on Hotelbeds. Pick the contracts to connect.",
  curLabel: "The property’s currency on the platform",
  curNote: (p, c) => `${p} told us the property’s currency is ${c}. The rate plan currency must match the platform’s, or prices won’t send.`,
  contractsT: "Pick the contracts to connect",
  contractsSub: "Each contract connects on its own and shows as its own rate plan.",
  contractsErr: "Pick at least one contract.",
  checkAgain: "Check again",
  connect: "Connect",
  connectContracts: "Connect the chosen contracts",
  fixFirst: "Fix the items marked ✕ first, then check again.",
  connectedNext: "Connected. Next: link each apartment to its listing.",
  failT: {
    id: (p) => `${p} found no property with this ID.`,
    partner: (p) => `${p} hasn’t found our connection partner yet.`,
    cm: (p) => `The property is still connected to another channel manager on ${p}.`,
    currency: (p) => `The property’s currency on ${p} is different.`,
    reach: (p) => `We couldn’t reach ${p} right now.`,
  },
  failSays: (p, w) => `${p} says: “${w}”.`,
  failSteps: {
    id: (p) => `Copy the property ID from your ${p} account and try again.`,
    partner: (p) => `On ${p}, pick Channex.io (our connection partner) and save, then press Check again. If the property is connected to another channel manager, disconnect it first.`,
    cm: (p) => `Disconnect the other channel manager on ${p}, then pick Channex.io (our connection partner) and press Check again.`,
    currency: (p) => `Pick the currency ${p} uses below, or ask ${p} to change the property’s currency, then press Check again.`,
    reach: () => "Wait a few minutes and press Check again.",
  },
  stateLabel: { ok: "On", no: "Off", warn: "Off", na: "Not used" },
  inntopiaErr: "Enter the property ID (numbers only).",
  inntopiaChecking: "Checking with Inntopia…",
  inntopiaOk: (n) => `We found the property and ${n === 1 ? "1 product" : `${n} products`} linked to Channex.io. Next: link each apartment to its product.`,
  inntopiaWrong: "Inntopia found no property with this ID. Copy the ID from the property page in Inntopia and try again.",
  inntopiaNoCodes: "We found the property, but no product is linked to Channex.io. Finish steps 3 and 4 for each product, then press Check and connect.",
  priceTitle: (p) => `Price on this platform · ${p}`,
  priceIntro: "Cover the platform’s commission without editing your prices twice. Applies to every apartment linked to this platform unless you change it for a unit type.",
  samePrice: "Same price",
  percent: "Percent %",
  fixed: "Fixed amount",
  direction: "Direction",
  higher: "Higher",
  lower: "Lower",
  pctLabel: "Percent (%)",
  amountLabel: (c) => `Amount per night (${c})`,
  pctErr: "Enter a percentage between 1 and 50.",
  amountErr: (c) => `Enter an amount between ${c} 1 and 5,000.`,
  typesT: "A different adjustment for a unit type",
  typesSub: "Leave it empty to use the platform setting.",
  yourPrice: (c, p) => `Your price: ${c} ${p}`,
  onPlatform: (pl, c, p) => `On ${pl}: ${c} ${p}`,
  minStayT: (p) => `Min stay on ${p} only`,
  nights: "nights",
  minStayHelp: (g) => `Your general min stay is ${g === 1 ? "1 night" : `${g} nights`}. Here you ask for a longer one on this platform only.`,
  minStayErr: (g) => `It must be longer than your general min stay (${g === 1 ? "1 night" : `${g} nights`}), up to 30 nights.`,
  example: (t, c, b, g, p) => `A ${t} at ${c} ${b} a night: the guest sees ${c} ${g} on ${p} (before the platform’s taxes and fees).`,
  exampleLabel: "Example:",
  save: "Save",
  fixRed: "Fix the fields marked in red first.",
  priceSaved: (p) => `Saved price and rules for ${p}. We’re sending them now.`,
  priceFixed: (c, n) => `+ ${c} ${n.toLocaleString("en-US")} per night`,
  priceFixedDown: (c, n) => `− ${c} ${n.toLocaleString("en-US")} per night`,
  closeOnly: (p) => `Close on ${p} only`,
  closeBtn: "Close on some platforms",
  closeTxt: (d, u) => `${d} · ${u}. The dates stay open on the platforms you don’t pick.`,
  willClose: "Will close",
  staysOpen: "Stays open",
  closeErr: "Pick at least one platform to close. To close all, use “Close dates”.",
  closeAll: "You picked every platform. Use “Close dates” instead.",
  closeChosen: "Close on chosen",
  platformsLabel: "Platforms",
  closedDone: (d) => `Closed ${d} on the chosen platforms only. In the Calendar these days show a small mark.`,
  closedMark: (p) => `Closed on ${p} only`,
  openAgain: "Open again on every platform",
  reopened: "Opened again on every platform.",
};

const ar: V111Dict = {
  icalIntro: "للمنصات التي لا نربطها مباشرة، استخدم رابط تقويم.",
  icalTitle: "روابط التقويم",
  icalSub: "لمنصة ليست ضمن قائمتنا، مثل جاذر إن.",
  icalAdd: "اربط برابط تقويم",
  icalWarn:
    "روابط التقويم تشارك الأيام المحجوزة فقط، وليس الأسعار أو الحجوزات، وقد تتأخر حتى بضع ساعات. لذلك يبقى الحجز المزدوج ممكناً. استخدم الربط المباشر كلما أمكن.",
  loading: "جارٍ التحميل…",
  icalEmptyT: "لا توجد روابط تقويم بعد",
  icalEmpty: "أضف رابطاً لكل منصة لا نربطها مباشرة، حتى لا تحدّث تقويمها بنفسك.",
  icalIn: "الصق رابط تقويم المنصة هنا",
  icalOut: "انسخ رابط تقويم Omnirent والصقه في المنصة",
  icalOutLabel: "رابط تقويم Omnirent",
  copy: "نسخ",
  removeLink: "إزالة الرابط",
  icalAddTitle: "اربط برابط تقويم",
  platformName: "اسم المنصة",
  platformPh: "مثال: جاذر إن",
  platformNameErr: "اكتب اسم المنصة.",
  aptsOnPlatform: "الشقق على هذه المنصة",
  aptsErr: "اختر شقة واحدة على الأقل.",
  cancel: "إلغاء",
  createLinks: "أنشئ الروابط",
  icalChecked: (min, n) => `آخر فحص ${min < 1 ? "الآن" : min < 60 ? `قبل ${min} دقيقة` : `قبل ${Math.round(min / 60)} ساعة`} · ${n === 1 ? "يوم محجوز واحد" : `${n} أيام محجوزة`}`,
  icalBad: "تعذّرت قراءة الرابط. تأكد أنه رابط التصدير (ينتهي غالباً بـ ics.) وحاول مرة أخرى.",
  icalNone: "لم تُضف رابطاً بعد",
  icalCopied: "نسخنا الرابط. الصقه في إعدادات التقويم على المنصة.",
  icalRemoved: (a) => `أزلنا رابط ${a}. لن نغلق أيامه بعد الآن.`,
  icalCreated: "أنشأنا الروابط. انسخ رابط Omnirent إلى المنصة، والصق رابط المنصة هنا.",
  icalSaved: "حفظنا الرابط. نقرؤه كل 15 دقيقة.",
  icalBadUrl: "أدخل رابطاً يبدأ بـ https://.",
  blockedBy: (p) => `محجوز من ${p}`,
  blockedNote: "الأيام المحجوزة من رابط تقويم تظهر كشريط رمادي «محجوز من …»، وليست حجزاً: لا ضيف ولا مبلغ. نغلقها على كل المنصات الأخرى.",
  checkTitle: (p) => `تحقق واربط · ${p}`,
  checking: (p) => `نتحقق مع ${p} من الاتصالات المفعّلة…`,
  checkItem: {
    bookings: "الحجوزات",
    rates: "الأسعار والإتاحة",
    reviews: "تقييمات الضيوف",
    reports: "التقارير (عدم الحضور وتغيير البطاقة)",
    content: "المحتوى (الصور والوصف)",
  },
  chip: { "req-on": "مطلوب · يعمل", "req-off": "مطلوب · متوقف", "opt-on": "اختياري · يعمل", "opt-off": "اختياري · متوقف", unused: "لا نستخدمه" },
  checkFix: {
    bookings: "على Booking.com افتح الحساب ← مزوّد الاتصال، اختر Channex.io (شريك الربط الخاص بنا) وفعّل «الحجوزات»، ثم اضغط «تحقق مرة أخرى».",
    rates: "على Booking.com افتح الحساب ← مزوّد الاتصال، اختر Channex.io (شريك الربط الخاص بنا) وفعّل «الأسعار والإتاحة»، ثم اضغط «تحقق مرة أخرى».",
    reviews: "بدونه لا تظهر التقييمات في Omnirent. فعّله من نفس صفحة مزوّد الاتصال إذا كانت باقتك تشمل التقييمات.",
    reports: "بدونه لا تصل حالات عدم الحضور وتغيير البطاقة إلى Omnirent. فعّله من نفس صفحة مزوّد الاتصال.",
    content: "تعدّل الصور والوصف على Booking.com مباشرة. يمكن تركه متوقفاً.",
  },
  allOn: "كل الاتصالات المطلوبة تعمل. يمكنك الربط الآن.",
  missingN: (n) => (n === 1 ? "ينقص اتصال مطلوب واحد. أصلحه ثم تحقق مرة أخرى." : `ينقص ${n} اتصالات مطلوبة. أصلحها ثم تحقق مرة أخرى.`),
  okFound: (p) => `وجدنا العقار على ${p} وكل شيء جاهز.`,
  okContracts: "وجدنا الفندق على Hotelbeds. اختر العقود التي تريد ربطها.",
  curLabel: "عملة العقار على المنصة",
  curNote: (p, c) => `${p} أخبرتنا أن عملة العقار ${c}. يجب أن تطابق عملة خطة الأسعار عملة المنصة، وإلا لن تُرسل الأسعار.`,
  contractsT: "اختر العقود التي تريد ربطها",
  contractsSub: "كل عقد يُربط وحده ويظهر كخطة أسعار مستقلة.",
  contractsErr: "اختر عقداً واحداً على الأقل.",
  checkAgain: "تحقق مرة أخرى",
  connect: "اربط",
  connectContracts: "اربط العقود المختارة",
  fixFirst: "أصلح ما عليه علامة ✕ أولاً، ثم تحقق مرة أخرى.",
  connectedNext: "تم الربط. الخطوة التالية: اربط كل شقة بإعلانها.",
  failT: {
    id: (p) => `${p} لم تجد عقاراً بهذا الرقم.`,
    partner: (p) => `لم تختر ${p} شريك الربط بعد.`,
    cm: (p) => `العقار ما زال مربوطاً بمدير قنوات آخر على ${p}.`,
    currency: (p) => `عملة العقار على ${p} مختلفة.`,
    reach: (p) => `تعذّر الوصول إلى ${p} الآن.`,
  },
  failSays: (p, w) => `رسالة ${p}: «${w}».`,
  failSteps: {
    id: (p) => `انسخ رقم العقار من حسابك على ${p} وحاول مرة أخرى.`,
    partner: (p) => `على ${p} اختر Channex.io (شريك الربط الخاص بنا) واحفظ، ثم اضغط «تحقق مرة أخرى». إذا كان العقار مربوطاً بمدير قنوات آخر، افصله أولاً.`,
    cm: (p) => `افصل مدير القنوات الآخر على ${p}، ثم اختر Channex.io (شريك الربط الخاص بنا) واضغط «تحقق مرة أخرى».`,
    currency: (p) => `اختر العملة التي تستخدمها ${p} أدناه، أو اطلب من ${p} تغيير عملة العقار، ثم اضغط «تحقق مرة أخرى».`,
    reach: () => "انتظر بضع دقائق واضغط «تحقق مرة أخرى».",
  },
  stateLabel: { ok: "يعمل", no: "متوقف", warn: "متوقف", na: "لا نستخدمه" },
  inntopiaErr: "أدخل رقم العقار (أرقام فقط).",
  inntopiaChecking: "نتحقق مع Inntopia…",
  inntopiaOk: (n) => `وجدنا العقار و${n === 1 ? "منتجاً واحداً مربوطاً" : `${n} منتجات مربوطة`} بـ Channex.io. الخطوة التالية: اربط كل شقة بمنتجها.`,
  inntopiaWrong: "Inntopia لم تجد عقاراً بهذا الرقم. انسخ الرقم من صفحة العقار في Inntopia وحاول مرة أخرى.",
  inntopiaNoCodes: "وجدنا العقار، لكن لا يوجد منتج مربوط بـ Channex.io. أكمل الخطوتين 3 و4 لكل منتج، ثم اضغط «تحقق واربط».",
  priceTitle: (p) => `السعر على هذه المنصة · ${p}`,
  priceIntro: "غطِّ عمولة المنصة دون تعديل أسعارك مرتين. ينطبق على كل الشقق المربوطة بهذه المنصة ما لم تغيّره لنوع وحدة.",
  samePrice: "السعر نفسه",
  percent: "نسبة %",
  fixed: "مبلغ ثابت",
  direction: "الاتجاه",
  higher: "أعلى",
  lower: "أقل",
  pctLabel: "النسبة (%)",
  amountLabel: (c) => `المبلغ لكل ليلة (${c})`,
  pctErr: "أدخل نسبة بين 1 و50.",
  amountErr: (c) => `أدخل مبلغاً بين 1 و5,000 ${c}.`,
  typesT: "تعديل مختلف لنوع وحدة",
  typesSub: "اتركه فارغاً لاستخدام إعداد المنصة.",
  yourPrice: (c, p) => `سعرك: ${c} ${p}`,
  onPlatform: (pl, c, p) => `على ${pl}: ${c} ${p}`,
  minStayT: (p) => `أقل مدة إقامة على ${p} فقط`,
  nights: "ليالٍ",
  minStayHelp: (g) => `أقل مدتك العامة ${g === 1 ? "ليلة واحدة" : `${g} ليالٍ`}. هنا تطلب مدة أطول على هذه المنصة فقط.`,
  minStayErr: (g) => `يجب أن تكون أطول من أقل مدة عامة (${g === 1 ? "ليلة واحدة" : `${g} ليالٍ`}) وحتى 30 ليلة.`,
  example: (t, c, b, g, p) => `${t} بسعر ${c} ${b} لليلة: الضيف يرى ${c} ${g} على ${p} (قبل ضرائب المنصة ورسومها).`,
  exampleLabel: "مثال:",
  save: "حفظ",
  fixRed: "أصلح الحقول المعلّمة بالأحمر أولاً.",
  priceSaved: (p) => `حفظنا السعر والقواعد لـ ${p}. نرسلها الآن.`,
  priceFixed: (c, n) => `+ ${c} ${n.toLocaleString("en-US")} لليلة`,
  priceFixedDown: (c, n) => `− ${c} ${n.toLocaleString("en-US")} لليلة`,
  closeOnly: (p) => `أغلق على ${p} فقط`,
  closeBtn: "أغلق على بعض المنصات",
  closeTxt: (d, u) => `${d} · ${u}. تبقى الأيام مفتوحة على المنصات التي لا تختارها.`,
  willClose: "سيُغلق",
  staysOpen: "يبقى مفتوحاً",
  closeErr: "اختر منصة واحدة على الأقل للإغلاق. لإغلاق الكل استخدم «أغلق الأيام».",
  closeAll: "اخترت كل المنصات. استخدم «أغلق الأيام» بدلاً من ذلك.",
  closeChosen: "أغلق على المختار",
  platformsLabel: "المنصات",
  closedDone: (d) => `أغلقنا ${d} على المنصات المختارة فقط. في التقويم تظهر علامة صغيرة على هذه الأيام.`,
  closedMark: (p) => `مغلق على ${p} فقط`,
  openAgain: "افتح مرة أخرى على كل المنصات",
  reopened: "فتحنا الأيام مرة أخرى على كل المنصات.",
};

export const V111_DICTS: Record<Lang, V111Dict> = { en, ar };

// The price note on a platform card: "+15%" style for a percent, or the
// fixed amount per night.
export function priceNote(
  acc: { priceMode: string; priceKind: string; pricePct: number; priceAmount: number } | undefined,
  currency: string,
  lang: Lang,
  pctText: { up: (n: number) => string; down: (n: number) => string },
): string | null {
  if (!acc || acc.priceMode === "same") return null;
  const v = V111_DICTS[lang];
  if (acc.priceKind === "fixed") return acc.priceAmount ? (acc.priceMode === "up" ? v.priceFixed(currency, acc.priceAmount) : v.priceFixedDown(currency, acc.priceAmount)) : null;
  return acc.pricePct ? (acc.priceMode === "up" ? pctText.up(acc.pricePct) : pctText.down(acc.pricePct)) : null;
}
