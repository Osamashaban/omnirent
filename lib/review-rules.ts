// The rules behind the broker Reviews page (Claude Design App_Reviews, v105):
// reading a review from our connection partner, each platform's scale and
// reply rules, the page's filters and score cards, "Review your guests",
// the CSV export and the alerts a review raises. Pure functions only, so they
// can be tested without a database.
//
// The partner gives every score out of 10. Airbnb and Expedia show theirs out
// of 5, so we halve those; Booking.com stays out of 10.

import { REVIEW_DICTS, type ReviewDict, type ReviewLang } from "./review-i18n.ts";

export type Ota = "abb" | "bdc" | "exp";
export const OTAS: Ota[] = ["abb", "bdc", "exp"];

export const PLATFORM: Record<Ota, { name: string; color: string; ini: string; outOf: number; low: number }> = {
  abb: { name: "Airbnb", color: "#FF385C", ini: "A", outOf: 5, low: 3 },
  bdc: { name: "Booking.com", color: "#003580", ini: "B", outOf: 10, low: 6 },
  exp: { name: "Expedia", color: "#1F2B6C", ini: "E", outOf: 5, low: 3 },
};

export const REPLY_MAX = 2000;
export const GUEST_REVIEW_MAX = 1000;
// Airbnb: reply within 30 days; review your guest within 14 days of checkout.
export const AIRBNB_REPLY_DAYS = 30;
export const GUEST_REVIEW_DAYS = 14;
const DAY_MS = 86_400_000;

// The partner's platform names ("AirBNB", "BookingCom", "Expedia").
export function otaKey(raw: unknown): string {
  const s = typeof raw === "string" ? raw.toLowerCase().replace(/[^a-z]/g, "") : "";
  if (s.startsWith("airbnb")) return "abb";
  if (s.startsWith("booking")) return "bdc";
  if (s.startsWith("expedia")) return "exp";
  return s.slice(0, 30);
}

export function isOta(k: string): k is Ota {
  return k === "abb" || k === "bdc" || k === "exp";
}

// A score out of 10 on the platform's own scale.
export function nativeScore(ota: string, outOf10: number): number {
  const v = Number.isFinite(outOf10) ? Math.max(0, Math.min(10, outOf10)) : 0;
  const scaled = isOta(ota) && PLATFORM[ota].outOf === 5 ? v / 2 : v;
  return Math.round(scaled * 100) / 100;
}

export type ReviewInput = {
  channexId: string;
  channexPropertyId: string;
  ota: string;
  otaReservationId: string;
  guestName: string;
  content: string;
  score: number;
  scores: { c: string; s: number }[];
  reply: string;
  isReplied: boolean;
  isHidden: boolean;
  expiresAt: Date | null;
  receivedAt: Date;
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 5000) => (typeof v === "string" ? v.slice(0, max) : "");
const date = (v: unknown): Date | null => {
  if (typeof v !== "string" || !v) return null;
  // The partner leaves off the time zone; its times are UTC.
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(v) ? v : v + "Z");
  return Number.isNaN(d.getTime()) ? null : d;
};

// A review from the partner: the list's { id, attributes, relationships }
// or the webhook's flat payload. null when it isn't one we can use.
export function readReview(raw: unknown): ReviewInput | null {
  if (!isObj(raw)) return null;
  const a = isObj(raw.attributes) ? { ...raw.attributes, id: raw.attributes.id ?? raw.id } : raw;
  const rel = isObj(raw.relationships) ? raw.relationships : {};
  const relId = (k: string) => {
    const r = rel[k];
    return isObj(r) && isObj(r.data) && typeof r.data.id === "string" ? r.data.id : "";
  };
  const id = str(a.id, 60);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const ota = otaKey(a.ota);
  const overall = typeof a.overall_score === "number" ? a.overall_score : NaN;
  if (!Number.isFinite(overall)) return null;
  const scores = Array.isArray(a.scores)
    ? a.scores
        .filter(isObj)
        .filter((x) => typeof x.category === "string" && typeof x.score === "number")
        .map((x) => ({ c: (x.category as string).slice(0, 30), s: nativeScore(ota, x.score as number) }))
    : [];
  const receivedAt = date(a.received_at) ?? date(a.inserted_at) ?? new Date(0);
  return {
    channexId: id,
    channexPropertyId: str(a.property_id, 60) || relId("property"),
    ota,
    otaReservationId: str(a.ota_reservation_id, 60),
    guestName: str(a.guest_name, 200) || str(a.reviewer_name, 200),
    content: str(a.content).trim(),
    score: nativeScore(ota, overall),
    scores,
    reply: str(a.reply).trim(),
    isReplied: a.is_replied === true,
    isHidden: a.is_hidden === true,
    expiresAt: date(a.expired_at),
    receivedAt,
  };
}

export function isLow(ota: string, score: number): boolean {
  return isOta(ota) && score <= PLATFORM[ota].low;
}

export type ReviewRow = {
  id: string;
  ota: string;
  propertyId: string | null;
  guestName: string;
  content: string;
  score: number;
  scores: { c: string; s: number }[];
  reply: string;
  replyPending: boolean;
  expiresAt: Date | null;
  receivedAt: Date;
  checkoutOn: Date | null;
  guestReviewSentAt: Date | null;
};

export type ReplyState = "need" | "done" | "pending" | "cant" | "late";

// Airbnb's 30 days, or the platform's own deadline when the partner sends one.
export function replyDeadline(r: Pick<ReviewRow, "ota" | "expiresAt" | "receivedAt">): Date | null {
  if (r.expiresAt) return r.expiresAt;
  if (r.ota === "abb") return new Date(r.receivedAt.getTime() + AIRBNB_REPLY_DAYS * DAY_MS);
  return null;
}

export function replyState(r: Pick<ReviewRow, "ota" | "content" | "reply" | "replyPending" | "expiresAt" | "receivedAt">, now: Date): ReplyState {
  if (r.replyPending) return "pending";
  if (r.reply) return "done";
  // Booking.com doesn't take a reply to a score without text.
  if (r.ota === "bdc" && !r.content) return "cant";
  const end = replyDeadline(r);
  if (end && end.getTime() <= now.getTime()) return "late";
  return "need";
}

// Whole days left before the deadline (rounded up), or null.
export function daysLeft(end: Date | null, now: Date): number | null {
  if (!end) return null;
  return Math.max(0, Math.ceil((end.getTime() - now.getTime()) / DAY_MS));
}

// Can this reply be sent now? Booking.com: once only. Airbnb: may be edited.
export function canReply(r: Pick<ReviewRow, "ota" | "content" | "reply" | "replyPending" | "expiresAt" | "receivedAt">, now: Date): boolean {
  const s = replyState(r, now);
  if (s === "need") return true;
  if (s === "done" && r.ota === "abb") {
    const end = replyDeadline(r);
    return !end || end.getTime() > now.getTime();
  }
  return false;
}

export function checkReply(text: unknown, t: ReviewDict): { text: string } | { error: string } {
  const v = typeof text === "string" ? text.trim() : "";
  if (!v) return { error: t.eReply };
  if (v.length > REPLY_MAX) return { error: t.eReplyLong.replace("{n}", String(REPLY_MAX)) };
  return { text: v };
}

// ---------------------------------------------------------------------------
// Review your guests (Airbnb only)

// The last day to review an Airbnb guest: 14 days after checkout (or after
// the review arrived, when we don't have the booking).
export function guestReviewEnd(r: Pick<ReviewRow, "checkoutOn" | "receivedAt">): Date {
  const from = r.checkoutOn ?? r.receivedAt;
  return new Date(from.getTime() + GUEST_REVIEW_DAYS * DAY_MS);
}

export function guestReviewOpen(r: Pick<ReviewRow, "ota" | "guestReviewSentAt" | "checkoutOn" | "receivedAt">, now: Date): boolean {
  return r.ota === "abb" && !r.guestReviewSentAt && guestReviewEnd(r).getTime() > now.getTime();
}

export type GuestReviewForm = { stars: { clean: number; comm: number; rules: number }; text: string; again: "yes" | "no" | "" };

export function checkGuestReview(v: unknown, t: ReviewDict): { ok: true; form: GuestReviewForm } | { ok: false; errors: Partial<Record<"stars" | "gtext" | "again", string>> } {
  const f = isObj(v) ? v : {};
  const st = isObj(f.stars) ? f.stars : {};
  const star = (x: unknown) => (typeof x === "number" && Number.isInteger(x) && x >= 1 && x <= 5 ? x : 0);
  const stars = { clean: star(st.clean), comm: star(st.comm), rules: star(st.rules) };
  const text = typeof f.text === "string" ? f.text.trim() : "";
  const again = f.again === "yes" || f.again === "no" ? f.again : "";
  const errors: Partial<Record<"stars" | "gtext" | "again", string>> = {};
  if (!stars.clean || !stars.comm || !stars.rules) errors.stars = t.eStars;
  if (!text) errors.gtext = t.eGText;
  else if (text.length > GUEST_REVIEW_MAX) errors.gtext = t.eReplyLong.replace("{n}", String(GUEST_REVIEW_MAX));
  if (!again) errors.again = t.eAgain;
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, form: { stars, text, again } };
}

// What the partner's guest review call takes.
export function guestReviewBody(f: GuestReviewForm) {
  return {
    review: {
      scores: [
        { category: "cleanliness", rating: f.stars.clean },
        { category: "communication", rating: f.stars.comm },
        { category: "respect_house_rules", rating: f.stars.rules },
      ],
      public_review: f.text,
      private_review: "",
      is_reviewee_recommended: f.again === "yes",
      tags: [],
    },
  };
}

// ---------------------------------------------------------------------------
// Score cards

export type ScoreCard = { ota: Ota; avg: number; n: number; cats: { c: string; v: number }[] };

export function scoreCards(rows: Pick<ReviewRow, "ota" | "score" | "scores">[]): ScoreCard[] {
  const out: ScoreCard[] = [];
  for (const ota of OTAS) {
    const list = rows.filter((r) => r.ota === ota);
    if (!list.length) continue;
    const avg = list.reduce((s, r) => s + r.score, 0) / list.length;
    const byCat = new Map<string, number[]>();
    for (const r of list) for (const x of r.scores) byCat.set(x.c, [...(byCat.get(x.c) ?? []), x.s]);
    const cats = [...byCat.entries()].map(([c, v]) => ({ c, v: v.reduce((a, b) => a + b, 0) / v.length }));
    out.push({ ota, avg, n: list.length, cats });
  }
  return out;
}

export function scoreText(ota: string, v: number, lang: ReviewLang, digits = 1): string {
  const n = new Intl.NumberFormat("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
  void lang;
  return isOta(ota) ? `${n} / ${PLATFORM[ota].outOf}` : n;
}

// A review's own score: Airbnb and Expedia in whole stars, Booking.com with
// one decimal (9.6 / 10).
export function reviewScoreText(ota: string, v: number, lang: ReviewLang): string {
  return scoreText(ota, v, lang, ota === "bdc" ? 1 : Number.isInteger(v) ? 0 : 1);
}

// ---------------------------------------------------------------------------
// Filters

export type Filters = { plat: "all" | Ota; st: "all" | "need" | "done" | "cant"; prop: string; low: boolean };

export function matches(r: Pick<ReviewRow, "ota" | "propertyId" | "score" | "content" | "reply" | "replyPending" | "expiresAt" | "receivedAt">, f: Filters, now: Date): boolean {
  if (f.plat !== "all" && r.ota !== f.plat) return false;
  if (f.prop !== "all" && r.propertyId !== f.prop) return false;
  if (f.low && !isLow(r.ota, r.score)) return false;
  if (f.st === "all") return true;
  const s = replyState(r, now);
  if (f.st === "done") return s === "done" || s === "pending";
  if (f.st === "cant") return s === "cant" || s === "late";
  return s === f.st;
}

// ---------------------------------------------------------------------------
// CSV

function cell(v: string): string {
  // Spreadsheet apps run cells starting with = + - @ as formulas.
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function reviewsCsv(
  rows: (Pick<ReviewRow, "ota" | "score" | "content" | "reply" | "replyPending" | "expiresAt" | "receivedAt" | "guestName"> & { property: string })[],
  lang: ReviewLang,
  now: Date,
): string {
  const t = REVIEW_DICTS[lang];
  const st: Record<ReplyState, string> = { need: t.stNeed, done: t.stDone, pending: t.stPending, cant: t.cantReply, late: t.stLate };
  const lines = [t.csvHead.map(cell).join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.receivedAt.toISOString().slice(0, 10),
        isOta(r.ota) ? PLATFORM[r.ota].name : r.ota,
        r.property,
        r.guestName || t.unknownGuest,
        String(r.score),
        isOta(r.ota) ? String(PLATFORM[r.ota].outOf) : "10",
        r.content,
        r.reply,
        st[replyState(r, now)],
      ]
        .map(cell)
        .join(","),
    );
  }
  // A byte order mark so Excel opens Arabic text correctly.
  return "﻿" + lines.join("\r\n") + "\r\n";
}

// ---------------------------------------------------------------------------
// Alerts (design v105 with v104's Alerts): a new review is Info, a low score
// Important, and an Airbnb guest still to review with 2 days left Important.

export function reviewAlertLevel(ota: string, score: number): "important" | "info" {
  return isLow(ota, score) ? "important" : "info";
}

export const GUEST_REVIEW_WARN_DAYS = 2;

export function guestReviewDue(r: Pick<ReviewRow, "ota" | "guestReviewSentAt" | "checkoutOn" | "receivedAt">, now: Date): boolean {
  if (!guestReviewOpen(r, now)) return false;
  const left = daysLeft(guestReviewEnd(r), now) ?? 99;
  return left <= GUEST_REVIEW_WARN_DAYS;
}
