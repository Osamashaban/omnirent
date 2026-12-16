"use server";

// Changes made from Reviews (Claude Design App_Reviews, v105). Each action
// looks up the signed-in person again and checks their role and plan (a
// hidden button is never the only guard). Each answer carries the page's
// fresh data.

import { getCurrentBroker } from "@/lib/broker-auth";
import { getLang } from "@/lib/lang";
import { REVIEW_DICTS } from "@/lib/review-i18n";
import { OTAS, matches, reviewsCsv, type Filters } from "@/lib/review-rules";
import { loadReviews, replyToReview, reviewGuest, reviewsForExport, type ReviewsData } from "@/lib/review-data";

type Fail = { ok: false; error: string; field?: string; errors?: Record<string, string>; data?: ReviewsData };
type Done = { ok: true; toast: string; data: ReviewsData };
const signedOut: Fail = { ok: false, error: "signedOut" };

// Reviews opens with the Guests area; a role without it gets nothing back.
async function reader() {
  const current = await getCurrentBroker();
  if (!current || current.access.areas.guests === "none") return null;
  return current;
}

export async function reloadReviews(): Promise<{ ok: true; data: ReviewsData } | Fail> {
  const current = await reader();
  if (!current) return signedOut;
  return { ok: true, data: await loadReviews(current, await getLang()) };
}

export async function sendReviewReply(id: unknown, text: unknown): Promise<Done | Fail> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  const lang = await getLang();
  if (current.access.areas.guests === "none") return { ok: false, error: "failed" };
  const r = await replyToReview(current, id, text, lang);
  const data = await loadReviews(current, lang);
  return r.ok ? { ...r, data } : { ...r, data };
}

export async function sendGuestReview(id: unknown, form: unknown): Promise<Done | Fail> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  const lang = await getLang();
  if (current.access.areas.guests === "none") return { ok: false, error: "failed" };
  const r = await reviewGuest(current, id, form, lang);
  if (!r.ok && "errors" in r) return { ok: false, error: "", errors: r.errors };
  const data = await loadReviews(current, lang);
  return r.ok ? { ...r, data } : { ...r, data };
}

// Export CSV: the reviews this person can see that match the page's filters.
export async function exportReviews(filters: unknown): Promise<{ ok: true; csv: string; n: number; toast: string } | Fail> {
  const current = await reader();
  if (!current) return signedOut;
  const lang = await getLang();
  const f = readFilters(filters);
  const rows = await reviewsForExport(current, lang);
  if (!rows) return { ok: false, error: REVIEW_DICTS[lang].eLocked };
  const now = new Date();
  const shown = rows.filter((r) => matches(r, f, now));
  return { ok: true, csv: reviewsCsv(shown, lang, now), n: shown.length, toast: REVIEW_DICTS[lang].tCsv.replace("{n}", String(shown.length)) };
}

function readFilters(v: unknown): Filters {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const plat = typeof o.plat === "string" && (OTAS as string[]).includes(o.plat) ? (o.plat as Filters["plat"]) : "all";
  const st = o.st === "need" || o.st === "done" || o.st === "cant" ? o.st : "all";
  const prop = typeof o.prop === "string" && o.prop.length <= 40 ? o.prop : "all";
  return { plat, st, prop, low: o.low === true };
}
