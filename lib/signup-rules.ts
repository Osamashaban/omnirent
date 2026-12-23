// ---------------------------------------------------------------------------
// Owner self sign-up and the "Talk to us" form on the landing page
// (design "Landing page and sign-up v1", handoff sections 1, 2 and 4).
//
// Pure rules only, so they can be tested without a database: the code
// limits, the answer lists the page offers, and the checks the server runs
// on what the page sends. The page checks the same things, but anyone can
// call the API directly, so the server never trusts the page.
// ---------------------------------------------------------------------------

const MIN = 60 * 1000;

export const CODE_TTL_MS = 10 * MIN; // a code works for 10 minutes
export const CODE_MAX_WRONG = 5; // 5 wrong codes lock the number...
export const CODE_LOCK_MS = 15 * MIN; // ...for 15 minutes
export const CODE_MAX_SENDS = 5; // at most 5 codes per number...
export const CODE_SEND_WINDOW_MS = 15 * MIN; // ...in 15 minutes
export const CODE_MIN_GAP_MS = 60 * 1000; // and 60 seconds between two codes
export const CODE_MAX_SENDS_PER_IP = 20; // per hour, against someone spraying numbers
export const SIGNUP_SESSION_MS = 30 * MIN; // after the code, 30 minutes to finish
export const SETUP_LINK_TTL_MS = 24 * 60 * MIN; // "set your password" email link
export const WELCOME_TTL_MS = 5 * MIN; // "Open my dashboard" one-time sign-in
export const PASSWORD_LINKS_PER_HOUR = 5;
export const LEADS_PER_IP_PER_HOUR = 10;

export const SIGNUP_COOKIE = "omni_signup";

// The answers the sign-up page offers, in English (the page sends English
// labels whatever the language). Same order as the design.
export const TYPES = ["Apartments or chalets", "Hostel"] as const;
export const UNITS = ["1", "2 to 5", "6 to 30", "More than 30"] as const;
export const UNITS_BEDS = ["Up to 20", "21 to 50", "51 to 100", "More than 100"] as const;
export const CITIES = [
  "Cairo and Giza",
  "North Coast (Sahel)",
  "Alexandria",
  "Red Sea (Hurghada, El Gouna)",
  "South Sinai (Sharm, Dahab)",
  "Ain Sokhna",
  "Luxor and Aswan",
  "Another city",
] as const;
export const PLATFORMS = [
  "Airbnb",
  "Booking.com",
  "Agoda",
  "Expedia",
  "Vrbo",
  "Trip.com",
  "Hostelworld",
  "Other",
  "Not listed yet",
] as const;
export const COUNTRY_CODES = ["+20", "+966", "+971", "+965"] as const;

// "Talk to us" form lists (landing page).
export const LEAD_UNITS = [...UNITS, ...UNITS_BEDS] as const;

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;

// The page sends "+20" + the national number. Egypt: a mobile starting 10,
// 11, 12 or 15 with 10 digits after +20. Other listed countries: 8 to 10
// digits. Returns the E.164 number, or null.
export function signupPhone(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const value = input.trim().replace(/[\s\-().]/g, "");
  const cc = COUNTRY_CODES.find((c) => value.startsWith(c));
  if (!cc) return null;
  let rest = value.slice(cc.length);
  if (cc === "+20") rest = rest.replace(/^0/, "");
  if (!/^\d+$/.test(rest)) return null;
  if (cc === "+20" ? !/^1[0125]\d{8}$/.test(rest) : rest.length < 8 || rest.length > 10) return null;
  return cc + rest;
}

// The "Talk to us" form accepts any country code, like the page: Egyptian
// numbers must be mobiles, others 8 to 10 digits.
export function leadPhone(input: unknown): string | null {
  if (typeof input !== "string") return null;
  let value = input.trim().replace(/[\s\-().]/g, "");
  // The page puts the country code in front of what was typed, so "+20" and
  // "020..." typed in the box arrive as "+2020..." or "+200...".
  if (/^\+20(20|0)1[0125]\d{8}$/.test(value)) value = "+20" + value.slice(-10);
  const eg = /^\+20(1[0125]\d{8})$/.exec(value);
  if (eg) return value;
  if (value.startsWith("+20")) return null;
  return /^\+[1-9]\d{8,13}$/.test(value) ? value : null;
}

export function cleanEmail(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const value = input.trim().toLowerCase();
  if (value.length > 120 || !EMAIL_RE.test(value)) return null;
  return value;
}

export function cleanName(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const value = input.trim().replace(/\s+/g, " ");
  if (value.length < 3 || value.length > 80 || !value.includes(" ")) return null;
  return value;
}

export function newCode(random: () => number = Math.random): string {
  return String(Math.floor(100000 + 900000 * random()));
}

type Send = { createdAt: Date };

// May a new code go to this number now? `sends` are the codes sent to it in
// the last 15 minutes; `lockedUntil` the latest lock from wrong codes.
export function sendDecision(
  sends: readonly Send[],
  lockedUntil: Date | null,
  now: Date,
): { ok: true } | { ok: false; retryIn: number } {
  const t = now.getTime();
  const secs = (ms: number) => Math.max(1, Math.ceil(ms / 1000));
  if (lockedUntil && lockedUntil.getTime() > t) return { ok: false, retryIn: secs(lockedUntil.getTime() - t) };
  const recent = sends.filter((s) => t - s.createdAt.getTime() < CODE_SEND_WINDOW_MS);
  if (recent.length >= CODE_MAX_SENDS) {
    const oldest = Math.min(...recent.map((s) => s.createdAt.getTime()));
    return { ok: false, retryIn: secs(oldest + CODE_SEND_WINDOW_MS - t) };
  }
  const latest = Math.max(0, ...recent.map((s) => s.createdAt.getTime()));
  if (latest && t - latest < CODE_MIN_GAP_MS) return { ok: false, retryIn: secs(latest + CODE_MIN_GAP_MS - t) };
  return { ok: true };
}

export type SignupInput = {
  name: string;
  email: string;
  kind: "apartment" | "hostel";
  units: string;
  city: string;
  platforms: string[];
  lang: "ar" | "en";
  plan: string | null;
};

type Plan = { id: string; unit?: string };

// Checks the /signup body. Returns the cleaned answers, or the name of the
// first field that is wrong.
export function parseSignup(
  body: Record<string, unknown>,
  settings: { plans: readonly Plan[]; trialPlan: string; hostelTrialPlan?: string },
): { ok: true; value: SignupInput } | { ok: false; field: string } {
  const name = cleanName(body.name);
  if (!name) return { ok: false, field: "name" };
  const email = cleanEmail(body.email);
  if (!email) return { ok: false, field: "email" };
  const typeIndex = TYPES.indexOf(body.type as (typeof TYPES)[number]);
  if (typeIndex < 0) return { ok: false, field: "type" };
  const kind = typeIndex === 1 ? "hostel" : "apartment";
  const unitList: readonly string[] = kind === "hostel" ? UNITS_BEDS : UNITS;
  if (typeof body.units !== "string" || !unitList.includes(body.units)) return { ok: false, field: "units" };
  if (typeof body.city !== "string" || !(CITIES as readonly string[]).includes(body.city)) return { ok: false, field: "city" };
  const platforms = Array.isArray(body.platforms) ? body.platforms : [];
  if (platforms.length > PLATFORMS.length || platforms.some((p) => !(PLATFORMS as readonly string[]).includes(p as string)))
    return { ok: false, field: "platforms" };
  const lang = body.lang === "en" ? "en" : "ar";
  return {
    ok: true,
    value: {
      name,
      email,
      kind,
      units: body.units,
      city: body.city,
      platforms: [...new Set(platforms as string[])],
      lang,
      plan: trialPlanFor(typeof body.plan === "string" ? body.plan : null, kind, settings),
    },
  };
}

// The plan in the pricing link is kept only when it fits the property type;
// otherwise the trial plan for that type is used (handoff section 2).
export function trialPlanFor(
  requested: string | null,
  kind: "apartment" | "hostel",
  settings: { plans: readonly Plan[]; trialPlan: string; hostelTrialPlan?: string },
): string {
  const plan = settings.plans.find((p) => p.id === requested);
  const isBed = kind === "hostel";
  if (plan && (plan.unit === "bed") === isBed) return plan.id;
  return isBed && settings.hostelTrialPlan ? settings.hostelTrialPlan : settings.trialPlan;
}

export function trialEndsAt(now: Date, trialDays: number): Date {
  const days = trialDays > 0 ? trialDays : 14;
  return new Date(now.getTime() + days * 24 * 60 * MIN);
}

export type LeadInput = {
  name: string;
  mobile: string;
  type: string;
  city: string;
  units: string;
  platforms: string[];
  message: string | null;
  lang: "ar" | "en";
};

// The "Talk to us" form. City and platform lists differ slightly from the
// sign-up's, so they are only length-checked here.
export function parseLead(body: Record<string, unknown>): { ok: true; value: LeadInput } | { ok: false; field: string } {
  const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() && v.trim().length <= max ? v.trim() : null);
  const name = str(body.name, 80);
  if (!name || name.length < 2) return { ok: false, field: "name" };
  const mobile = leadPhone(body.mobile);
  if (!mobile) return { ok: false, field: "mobile" };
  const type = str(body.type, 60);
  if (!type || !(TYPES as readonly string[]).includes(type)) return { ok: false, field: "type" };
  const city = str(body.city, 80);
  if (!city) return { ok: false, field: "city" };
  const units = str(body.units, 40);
  if (!units) return { ok: false, field: "units" };
  const platforms = Array.isArray(body.platforms) ? body.platforms : [];
  if (platforms.length > 20 || platforms.some((p) => typeof p !== "string" || p.length > 60)) return { ok: false, field: "platforms" };
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 2000) || null : null;
  return {
    ok: true,
    value: { name, mobile, type, city, units, platforms: platforms as string[], message, lang: body.lang === "en" ? "en" : "ar" },
  };
}
