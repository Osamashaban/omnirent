// Ops › Listing cost (Claude Design CostList, CostEmpty, CostError,
// CostNoAccess, CostPhone; v106), in both languages. Words are the design's
// own; {x} marks a value filled in.

const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

// Arabic counted nouns: 1 سعر واحد, 2 سعران, 3-10 أسعار, 11+ سعراً.
function arRates(n: number): string {
  if (n === 1) return "سعر واحد";
  if (n === 2) return "سعران";
  if (n >= 3 && n <= 10) return `${n} أسعار`;
  return `${n} سعراً`;
}
function arRooms(n: number): string {
  if (n === 1) return "غرفة واحدة";
  if (n === 2) return "غرفتان";
  if (n >= 3 && n <= 10) return `${n} غرف`;
  return `${n} غرفة`;
}
function arUnits(n: number): string {
  if (n === 1) return "وحدة واحدة";
  if (n === 2) return "وحدتان";
  if (n >= 3 && n <= 10) return `${n} وحدات`;
  return `${n} وحدة`;
}
function arTypes(n: number): string {
  if (n === 1) return "نوع واحد";
  if (n === 2) return "نوعان";
  if (n >= 3 && n <= 10) return `${n} أنواع`;
  return `${n} نوعاً`;
}

const en = {
  title: "Listing cost",
  lead: "Monthly Channex cost per listing. Only properties with at least one connected channel are billed.",
  monthLabel: "Month",
  month: (key: string) => {
    const [y, m] = key.split("-").map(Number);
    return `${MONTHS_EN[m - 1]} ${y}`;
  },
  exportCsv: "Export CSV",
  kTotal: "Total this month",
  kTotalSub: "Listings + platform fee",
  kListings: "Listings",
  kListingsSub: (b: number, n: number) => `${b} billed · ${n} not billed`,
  kFee: "Channex platform fee",
  kFeeSub: "Fixed monthly for all of Omnirent",
  kUnits: "Billed units",
  kUnitsSub: "Rental units",
  kUnitsSubBoth: "Rental units + hotel-type properties",
  colProperty: "Property",
  colType: "Type",
  colBilling: "Billing",
  colSetup: "Setup",
  colUnits: "Units / room types",
  colRates: "Rates",
  colMonthly: "Monthly",
  colStatus: "Status",
  perUnit: "Per unit",
  perProperty: "Per property",
  billed: "Billed",
  notBilled: "Not billed",
  draft: "Draft",
  noType: "No type yet",
  rates: (n: number) => (n === 1 ? "1 rate" : `${n} rates`),
  roomTypes: (n: number) => (n === 1 ? "1 room type" : `${n} room types`),
  wholeUnit: "Whole unit",
  wholeAndRooms: (r: number) => `Whole + ${r === 1 ? "1 room" : `${r} rooms`}`,
  roomsOnly: (r: number) => (r === 1 ? "1 room" : `${r} rooms`),
  typesAndUnits: (t: number, u: number) => `${t === 1 ? "1 type" : `${t} types`} · ${u === 1 ? "1 unit" : `${u} units`}`,
  overRates: (cost: string, n: number, over: number) => `+${cost} for ${n === 1 ? "1 rate" : `${n} rates`} over ${over}`,
  startsAt: (cost: string) => `Starts when the first channel connects (${cost})`,
  listingsTotal: "Listings total",
  footnote: "$0.50 per rental unit (10 rates per unit), $7 per hotel or hostel (20 room types, 200 rates), extras up to $21. The final invoice comes from Channex, excluding VAT.",
  emptyTitle: "No billed listings yet",
  emptyBody: "Cost starts when a property connects its first channel. The fixed Channex platform fee ($130) shows here too.",
  errorTitle: "Couldn’t calculate the cost",
  errorBody: "Check your connection and try again.",
  tryAgain: "Try again",
  noAccessTitle: "You don’t have access to this page",
  noAccessBody: "Listing cost is available to roles that have this module. Ask your admin for access.",
  phoneTotal: (month: string) => `Total · ${month}`,
  phoneTotalSub: (listings: string, fee: string) => `Listings ${listings} + platform ${fee}`,
  csvChannex: "Channex type",
  csvMonth: "Month",
};

type Dict = typeof en;

const ar: Dict = {
  title: "تكلفة الإعلانات",
  lead: "تكلفة Channex الشهرية لكل إعلان. تُحتسب العقارات المربوطة بقناة واحدة على الأقل فقط.",
  monthLabel: "الشهر",
  month: (key: string) => {
    const [y, m] = key.split("-").map(Number);
    return `${MONTHS_AR[m - 1]} ${y}`;
  },
  exportCsv: "تصدير جدول بيانات",
  kTotal: "الإجمالي هذا الشهر",
  kTotalSub: "الإعلانات + رسوم المنصة",
  kListings: "الإعلانات",
  kListingsSub: (b: number, n: number) => `${b} مُحتسبة · ${n} غير مُحتسبة`,
  kFee: "رسوم منصة Channex",
  kFeeSub: "ثابتة شهرياً لكل Omnirent",
  kUnits: "الوحدات المُحتسبة",
  kUnitsSub: "وحدات إيجار",
  kUnitsSubBoth: "وحدات إيجار + عقارات فندقية",
  colProperty: "العقار",
  colType: "النوع",
  colBilling: "الاحتساب",
  colSetup: "طريقة التأجير",
  colUnits: "وحدات / أنواع غرف",
  colRates: "الأسعار",
  colMonthly: "شهرياً",
  colStatus: "الحالة",
  perUnit: "لكل وحدة",
  perProperty: "لكل عقار",
  billed: "مُحتسب",
  notBilled: "غير مُحتسب",
  draft: "مسودة",
  noType: "بدون نوع بعد",
  rates: arRates,
  roomTypes: (n: number) => (n === 1 ? "نوع غرفة واحد" : n === 2 ? "نوعا غرف" : n <= 10 ? `${n} أنواع غرف` : `${n} نوع غرفة`),
  wholeUnit: "وحدة كاملة",
  wholeAndRooms: (r: number) => `كاملة + ${arRooms(r)}`,
  roomsOnly: arRooms,
  typesAndUnits: (t: number, u: number) => `${arTypes(t)} · ${arUnits(u)}`,
  overRates: (cost: string, n: number, over: number) => `+${cost.replace(/^\$(.*)$/, "$1$")} ${n === 1 ? "لسعر واحد" : n === 2 ? "لسعرين" : `لـ${arRates(n)}`} فوق ${over}`,
  startsAt: (cost: string) => `يبدأ عند ربط أول قناة (${cost.replace(/^\$(.*)$/, "$1$")})`,
  listingsTotal: "مجموع الإعلانات",
  footnote: "0.50$ لكل وحدة إيجار (10 أسعار لكل وحدة)، 7$ لكل فندق أو هوستل (20 نوع غرفة، 200 سعر)، والزيادات حتى 21$. الفاتورة النهائية من Channex بدون ضريبة.",
  emptyTitle: "لا توجد إعلانات مُحتسبة بعد",
  emptyBody: "تبدأ التكلفة عند ربط أول قناة بعقار. رسوم المنصة الثابتة (130$) تظهر هنا أيضاً.",
  errorTitle: "تعذّر حساب التكلفة",
  errorBody: "تحقق من اتصالك ثم حاول مرة أخرى.",
  tryAgain: "إعادة المحاولة",
  noAccessTitle: "ليست لديك صلاحية لهذه الصفحة",
  noAccessBody: "تكلفة الإعلانات متاحة للأدوار التي تملك هذه الوحدة. اطلبها من مسؤول النظام.",
  phoneTotal: (month: string) => `الإجمالي · ${month}`,
  phoneTotalSub: (listings: string, fee: string) => `الإعلانات ${listings} + المنصة ${fee}`,
  csvChannex: "نوع Channex",
  csvMonth: "الشهر",
};

export const LISTING_COST_DICTS = { en, ar };
export type ListingCostLang = keyof typeof LISTING_COST_DICTS;
export type ListingCostDict = Dict;
