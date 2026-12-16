// Reviews (Claude Design App_Reviews, v105), server side: reading reviews
// from our connection partner (its "Messages & Reviews" app on each
// property), replying, reviewing Airbnb guests, the page's data, the Home
// card and the review alerts. The rules live in lib/review-rules.ts.
//
// Reviews is a plan module (lib/plan-modules.ts): accounts without it get the
// locked page, nothing is read from the partner for them, and the actions
// refuse. Their reviews already saved are kept.

import { prisma } from "./db";
import { ChannexError, channex, channexConfigured } from "./channex";
import { getSiteSettings } from "./site-settings";
import { accountModules } from "./plan-modules";
import { whatsappDisplay, whatsappLinkFor } from "./trial-plans-rules";
import { closeReviewAlerts, raiseAlert } from "./alert-data";
import { REVIEW_DICTS, type ReviewLang } from "./review-i18n";
import {
  OTAS,
  PLATFORM,
  canReply,
  checkGuestReview,
  checkReply,
  daysLeft,
  guestReviewBody,
  guestReviewDue,
  guestReviewEnd,
  guestReviewOpen,
  isLow,
  isOta,
  readReview,
  replyDeadline,
  replyState,
  reviewScoreText,
  scoreCards,
  type ReplyState,
  type ReviewInput,
  type ReviewRow,
} from "./review-rules";
import type { TeamAccess } from "./team-rules";

type Who = { user: { id: string; name: string }; broker: { id: string; planId: string | null; propertyKind: string | null }; access: TeamAccess };

// Reviews older than this when we first see them don't raise an alert, so
// turning Reviews on doesn't send a pile of old news.
const ALERT_RECENT_MS = 14 * 86_400_000;
const SYNC_EVERY_MS = 10 * 60_000;
const lastSync = new Map<string, number>();

export async function reviewsOn(broker: Who["broker"], now = new Date()) {
  const settings = await getSiteSettings();
  return { settings, mods: accountModules(settings, broker, now) };
}

// ---------------------------------------------------------------------------
// From the partner

async function brokerForProperty(channexPropertyId: string) {
  if (!channexPropertyId) return null;
  return prisma.property.findFirst({
    where: { channexId: channexPropertyId },
    select: { id: true, brokerId: true, broker: { select: { id: true, planId: true, propertyKind: true } } },
  });
}

// Saves one review. New ones raise an alert: Info, or Important for a low
// score.
export async function saveReview(r: ReviewInput, now = new Date()): Promise<"new" | "updated" | "skipped"> {
  const prop = await brokerForProperty(r.channexPropertyId);
  const existing = await prisma.review.findUnique({ where: { channexId: r.channexId } });
  const brokerId = prop?.brokerId ?? existing?.brokerId;
  if (!brokerId) return "skipped";
  const booking = r.otaReservationId
    ? await prisma.channelBooking.findFirst({ where: { brokerId, code: r.otaReservationId }, select: { id: true, departure: true }, orderBy: { createdAt: "desc" } })
    : null;
  const fromPartner = {
    propertyId: prop?.id ?? existing?.propertyId ?? null,
    channexPropertyId: r.channexPropertyId || existing?.channexPropertyId || "",
    ota: r.ota,
    otaReservationId: r.otaReservationId,
    bookingId: booking?.id ?? existing?.bookingId ?? null,
    checkoutOn: booking?.departure ?? existing?.checkoutOn ?? null,
    guestName: r.guestName,
    content: r.content,
    score: r.score,
    scores: r.scores,
    isHidden: r.isHidden,
    expiresAt: r.expiresAt,
    receivedAt: r.receivedAt,
  };
  if (existing) {
    // The platform published our reply (Booking.com), or it was changed
    // on the platform itself.
    const reply = r.isReplied && r.reply ? { reply: r.reply, replyPending: false } : {};
    await prisma.review.update({ where: { id: existing.id }, data: { ...fromPartner, ...reply } });
    return "updated";
  }
  const created = await prisma.review.create({
    data: { brokerId, channexId: r.channexId, ...fromPartner, reply: r.isReplied ? r.reply : "", repliedAt: r.isReplied ? r.receivedAt : null },
  });
  if (now.getTime() - r.receivedAt.getTime() <= ALERT_RECENT_MS) {
    await raiseAlert(
      {
        brokerId,
        event: isLow(r.ota, r.score) ? "review_low" : "review_new",
        platform: r.ota,
        propertyId: created.propertyId,
        ref: created.id,
        params: { guest: r.guestName, score: reviewScoreText(r.ota, r.score, "en"), msg: r.content.slice(0, 160) },
      },
      now,
    ).catch((e) => console.error("[reviews] alert failed", e));
  }
  return "new";
}

// The partner's "review" and "updated_review" events.
// Like bookings, the review itself is read from the partner, not taken from
// the event's body.
export async function reviewFromWebhook(payload: Record<string, unknown>, channexPropertyId: string | null): Promise<void> {
  const id = typeof payload.id === "string" && /^[0-9a-f-]{36}$/i.test(payload.id) ? payload.id : null;
  if (!id) return;
  let data: unknown;
  try {
    data = ((await channex("GET", `/reviews/${id}`)).body as { data?: unknown } | null)?.data;
  } catch (e) {
    // Gone, or the property's reviews app was removed: nothing to save.
    if (e instanceof ChannexError && (e.status === 403 || e.status === 404)) return;
    throw e;
  }
  const fresh = readReview(data);
  if (!fresh) return;
  const r = { ...fresh, channexPropertyId: fresh.channexPropertyId || channexPropertyId || "" };
  const prop = await brokerForProperty(r.channexPropertyId);
  if (prop) {
    const { mods } = await reviewsOn(prop.broker);
    if (!mods.reviews) return;
  }
  await saveReview(r);
}

// Reads every property's reviews again, at most every 10 minutes per
// account. Properties without the partner's reviews app answer 403 and are
// skipped.
export async function syncReviews(brokerId: string, now = new Date(), force = false): Promise<void> {
  if (!channexConfigured()) return;
  if (!force && now.getTime() - (lastSync.get(brokerId) ?? 0) < SYNC_EVERY_MS) return;
  lastSync.set(brokerId, now.getTime());
  const props = await prisma.property.findMany({ where: { brokerId, channexId: { not: null }, archivedAt: null }, select: { channexId: true } });
  for (const p of props) {
    for (let page = 1; page <= 5; page++) {
      let body: unknown;
      try {
        const q = `filter[property_id]=${encodeURIComponent(p.channexId!)}&pagination[page]=${page}&pagination[limit]=100&order[received_at]=desc`;
        body = (await channex("GET", `/reviews?${q}`)).body;
      } catch (e) {
        if (e instanceof ChannexError && (e.status === 403 || e.status === 404)) break;
        throw e;
      }
      const list = (body as { data?: unknown[] } | null)?.data ?? [];
      for (const raw of list) {
        const r = readReview(raw);
        // Only this property's: the partner's filter is trusted, but checked.
        if (r && (!r.channexPropertyId || r.channexPropertyId === p.channexId)) await saveReview({ ...r, channexPropertyId: p.channexId! }, now);
      }
      if (list.length < 100) break;
    }
  }
  await guestReviewAlerts(brokerId, now);
}

// Airbnb guests still to review with 2 days or less left: Important.
export async function guestReviewAlerts(brokerId: string, now = new Date()): Promise<void> {
  const open = await prisma.review.findMany({
    where: { brokerId, ota: "abb", guestReviewSentAt: null, receivedAt: { gte: new Date(now.getTime() - 60 * 86_400_000) } },
    select: { id: true, ota: true, guestName: true, propertyId: true, checkoutOn: true, receivedAt: true, guestReviewSentAt: true },
  });
  for (const r of open) {
    if (!guestReviewDue(r, now)) continue;
    await raiseAlert({
      brokerId,
      event: "guest_review_due",
      platform: "abb",
      propertyId: r.propertyId,
      ref: r.id,
      params: { guest: r.guestName, n: daysLeft(guestReviewEnd(r), now) ?? 0 },
    }).catch((e) => console.error("[reviews] guest review alert failed", e));
  }
}

// ---------------------------------------------------------------------------
// The page

export type ReviewView = {
  id: string;
  ota: string;
  plat: string;
  ini: string;
  color: string;
  guest: string;
  propertyId: string | null;
  prop: string;
  date: string;
  score: number;
  scoreText: string;
  low: boolean;
  text: string;
  reply: string;
  state: ReplyState;
  left: number | null;
  canReply: boolean;
};

export type GuestView = { id: string; guest: string; prop: string; out: string; left: number };

export type ReviewsData =
  | { state: "locked"; plan: string; upPlan: string; whatsapp: string }
  | {
      state: "ready";
      extraUntil: string | null;
      upPlan: string;
      canEdit: boolean;
      reviews: ReviewView[];
      guests: GuestView[];
      cards: { ota: string; plat: string; ini: string; color: string; avg: string; n: number; cats: { c: string; v: number; w: number }[] }[];
      props: { id: string; name: string }[];
    };

function dayLabel(d: Date, lang: ReviewLang): string {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-US", { timeZone: "Africa/Cairo", month: "short", day: "numeric", numberingSystem: "latn" }).format(d);
}

// "Mar 16, 2027" / "16 مارس 2027" for an extra's last day (YYYY-MM-DD).
function longDay(day: string, lang: ReviewLang): string {
  const d = new Date(day + "T12:00:00Z");
  if (Number.isNaN(d.getTime())) return day;
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-US", { timeZone: "UTC", year: "numeric", month: "short", day: "numeric", numberingSystem: "latn" }).format(d);
}

// The cheapest live plan with Reviews, for the locked page and the extra
// banner ("It's part of the Business plan").
function upgradePlan(settings: Awaited<ReturnType<typeof getSiteSettings>>, lang: ReviewLang): string {
  const p = settings.plans.find((x) => !x.hidden && x.modules.reviews) ?? settings.plans.find((x) => x.modules.reviews);
  return p ? p[lang] : "";
}

function scoped<T extends { propertyId: string | null }>(rows: T[], access: TeamAccess): T[] {
  const ids = access.propertyIds;
  return ids === null ? rows : rows.filter((r) => r.propertyId && ids.includes(r.propertyId));
}

export async function loadReviews(current: Who, lang: ReviewLang, now = new Date()): Promise<ReviewsData> {
  const t = REVIEW_DICTS[lang];
  const { settings, mods } = await reviewsOn(current.broker, now);
  const upPlan = upgradePlan(settings, lang);
  if (!mods.reviews) {
    const plan = settings.plans.find((p) => p.id === mods.planId);
    const wa = whatsappDisplay(settings) ? whatsappLinkFor(settings.whatsappCountry || "+20", settings.whatsappNumber) : "";
    return { state: "locked", plan: plan ? plan[lang] : "", upPlan, whatsapp: wa };
  }
  await syncReviews(current.broker.id, now).catch((e) => console.error("[reviews] sync failed", e));
  const [rows, props] = await Promise.all([
    prisma.review.findMany({ where: { brokerId: current.broker.id }, orderBy: { receivedAt: "desc" }, take: 1000 }),
    prisma.property.findMany({ where: { brokerId: current.broker.id, archivedAt: null }, select: { id: true, nickname: true }, orderBy: { createdAt: "asc" } }),
  ]);
  const names = new Map(props.map((p) => [p.id, p.nickname]));
  const mine = scoped(rows.map(toRow), current.access).filter((r) => isOta(r.ota));
  const reviews: ReviewView[] = mine.map((r) => {
    const state = replyState(r, now);
    const o = PLATFORM[r.ota as keyof typeof PLATFORM];
    return {
      id: r.id,
      ota: r.ota,
      plat: o.name,
      ini: o.ini,
      color: o.color,
      guest: r.guestName || t.unknownGuest,
      propertyId: r.propertyId,
      prop: (r.propertyId && names.get(r.propertyId)) || "",
      date: dayLabel(r.receivedAt, lang),
      score: r.score,
      scoreText: reviewScoreText(r.ota, r.score, lang),
      low: isLow(r.ota, r.score),
      text: r.content,
      reply: r.reply,
      state,
      left: r.ota === "abb" && state === "need" ? daysLeft(replyDeadline(r), now) : null,
      canReply: canReply(r, now),
    };
  });
  const guests: GuestView[] = mine
    .filter((r) => guestReviewOpen(r, now))
    .map((r) => ({
      id: r.id,
      guest: r.guestName || t.unknownGuest,
      prop: (r.propertyId && names.get(r.propertyId)) || "",
      out: r.checkoutOn ? t.checkedOut.replace("{d}", dayLabel(r.checkoutOn, lang)) : "",
      left: daysLeft(guestReviewEnd(r), now) ?? 0,
    }))
    .sort((a, b) => a.left - b.left);
  const cards = scoreCards(mine).map((c) => ({
    ota: c.ota,
    plat: PLATFORM[c.ota].name,
    ini: PLATFORM[c.ota].ini,
    color: PLATFORM[c.ota].color,
    avg: `${c.avg.toFixed(1)} / ${PLATFORM[c.ota].outOf}`,
    n: c.n,
    cats: c.cats.map((x) => ({ c: x.c, v: x.v, w: Math.round((x.v / PLATFORM[c.ota].outOf) * 100) })),
  }));
  const extraUntil = mods.fromExtra.reviews;
  return {
    state: "ready",
    extraUntil: extraUntil === undefined ? null : extraUntil ? longDay(extraUntil, lang) : "",
    upPlan,
    canEdit: current.access.areas.guests === "edit",
    reviews,
    guests,
    cards,
    props: scoped(props.map((p) => ({ id: p.id, name: p.nickname, propertyId: p.id })), current.access).map((p) => ({ id: p.id, name: p.name })),
  };
}

function toRow(r: Awaited<ReturnType<typeof prisma.review.findMany>>[number]): ReviewRow {
  return {
    id: r.id,
    ota: r.ota,
    propertyId: r.propertyId,
    guestName: r.guestName,
    content: r.content,
    score: r.score,
    scores: Array.isArray(r.scores) ? (r.scores as { c: string; s: number }[]).filter((x) => x && typeof x.c === "string" && typeof x.s === "number") : [],
    reply: r.reply,
    replyPending: r.replyPending,
    expiresAt: r.expiresAt,
    receivedAt: r.receivedAt,
    checkoutOn: r.checkoutOn,
    guestReviewSentAt: r.guestReviewSentAt,
  };
}

// What the CSV export reads: the same rows the page shows this person.
export async function reviewsForExport(current: Who, lang: ReviewLang) {
  const { mods } = await reviewsOn(current.broker);
  if (!mods.reviews) return null;
  const [rows, props] = await Promise.all([
    prisma.review.findMany({ where: { brokerId: current.broker.id }, orderBy: { receivedAt: "desc" }, take: 5000 }),
    prisma.property.findMany({ where: { brokerId: current.broker.id }, select: { id: true, nickname: true } }),
  ]);
  const names = new Map(props.map((p) => [p.id, p.nickname]));
  void lang;
  return scoped(rows.map(toRow), current.access)
    .filter((r) => isOta(r.ota))
    .map((r) => ({ ...r, property: (r.propertyId && names.get(r.propertyId)) || "" }));
}

// ---------------------------------------------------------------------------
// Actions

export type ReviewResult = { ok: true; toast: string } | { ok: false; error: string; field?: string };

async function ownReview(current: Who, id: unknown) {
  if (typeof id !== "string" || id.length > 40) return null;
  const r = await prisma.review.findFirst({ where: { id, brokerId: current.broker.id } });
  if (!r) return null;
  const ids = current.access.propertyIds;
  if (ids !== null && !(r.propertyId && ids.includes(r.propertyId))) return null;
  return r;
}

async function gate(current: Who, lang: ReviewLang): Promise<string | null> {
  const t = REVIEW_DICTS[lang];
  if (current.access.areas.guests !== "edit") return t.eNoRole;
  const { mods } = await reviewsOn(current.broker);
  if (!mods.reviews) return t.eLocked;
  return null;
}

export async function replyToReview(current: Who, id: unknown, text: unknown, lang: ReviewLang, now = new Date()): Promise<ReviewResult> {
  const t = REVIEW_DICTS[lang];
  const blocked = await gate(current, lang);
  if (blocked) return { ok: false, error: blocked };
  const r = await ownReview(current, id);
  if (!r) return { ok: false, error: t.eGone };
  const checked = checkReply(text, t);
  if ("error" in checked) return { ok: false, error: checked.error, field: "text" };
  const plat = isOta(r.ota) ? PLATFORM[r.ota].name : r.ota;
  if (!canReply(toRow(r), now)) return { ok: false, error: t.eGone };
  // Booking.com takes one reply only: claim it first so two clicks can't
  // send two.
  if (r.ota === "bdc") {
    const claimed = await prisma.review.updateMany({ where: { id: r.id, reply: "", replyPending: false }, data: { replyPending: true } });
    if (!claimed.count) return { ok: false, error: t.eGone };
  }
  try {
    await channex("POST", `/reviews/${encodeURIComponent(r.channexId)}/reply`, { reply: { reply: checked.text } });
  } catch (e) {
    console.error("[reviews] reply failed", e instanceof ChannexError ? e.status : e);
    if (r.ota === "bdc") await prisma.review.update({ where: { id: r.id }, data: { replyPending: false } });
    return { ok: false, error: t.eFailed.replace("{p}", plat) };
  }
  await prisma.review.update({
    where: { id: r.id },
    data: { reply: checked.text, repliedAt: now, repliedBy: current.user.name, replyPending: r.ota === "bdc" },
  });
  await closeReviewAlerts(current.broker.id, "review", r.id, current.user.name, "sent", now).catch(() => undefined);
  return { ok: true, toast: r.ota === "bdc" ? t.tBdcSent : t.tLive.replace("{p}", plat) };
}

export async function reviewGuest(
  current: Who,
  id: unknown,
  form: unknown,
  lang: ReviewLang,
  now = new Date(),
): Promise<ReviewResult | { ok: false; errors: Record<string, string> }> {
  const t = REVIEW_DICTS[lang];
  const blocked = await gate(current, lang);
  if (blocked) return { ok: false, error: blocked };
  const r = await ownReview(current, id);
  if (!r || !guestReviewOpen(toRow(r), now)) return { ok: false, error: t.eGone };
  const checked = checkGuestReview(form, t);
  if (!checked.ok) return { ok: false, errors: checked.errors };
  // Once only: claim it before calling the partner.
  const claimed = await prisma.review.updateMany({ where: { id: r.id, guestReviewSentAt: null }, data: { guestReviewSentAt: now, guestReviewBy: current.user.name } });
  if (!claimed.count) return { ok: false, error: t.eGone };
  try {
    await channex("POST", `/reviews/${encodeURIComponent(r.channexId)}/guest_review`, guestReviewBody(checked.form));
  } catch (e) {
    console.error("[reviews] guest review failed", e instanceof ChannexError ? e.status : e);
    await prisma.review.update({ where: { id: r.id }, data: { guestReviewSentAt: null, guestReviewBy: "" } });
    return { ok: false, error: t.eFailed.replace("{p}", "Airbnb") };
  }
  await closeReviewAlerts(current.broker.id, "guestrev", r.id, current.user.name, "sent", now).catch(() => undefined);
  return { ok: true, toast: t.tGuestSent.replace("{n}", r.guestName || t.unknownGuest) };
}

// ---------------------------------------------------------------------------
// Home card: each platform's average, and what's waiting.

export type HomeReviews = { cards: { plat: string; ini: string; color: string; avg: string }[]; need: number; guests: number } | null;

export async function homeReviews(current: Who, now = new Date()): Promise<HomeReviews> {
  const { mods } = await reviewsOn(current.broker, now);
  if (!mods.reviews || current.access.areas.guests === "none") return null;
  const rows = scoped((await prisma.review.findMany({ where: { brokerId: current.broker.id }, take: 1000, orderBy: { receivedAt: "desc" } })).map(toRow), current.access);
  if (!rows.length) return null;
  const cards = scoreCards(rows).map((c) => ({ plat: PLATFORM[c.ota].name, ini: PLATFORM[c.ota].ini, color: PLATFORM[c.ota].color, avg: `${c.avg.toFixed(1)} / ${PLATFORM[c.ota].outOf}` }));
  return {
    cards,
    need: rows.filter((r) => isOta(r.ota) && replyState(r, now) === "need").length,
    guests: rows.filter((r) => guestReviewOpen(r, now)).length,
  };
}

export { OTAS };

// The scheduled job: Airbnb guests whose 14 days are nearly over, for every
// account with Reviews. At most once an hour per server.
let lastGuestSweep = 0;
export async function reviewSweep(now = new Date(), force = false): Promise<number> {
  if (!force && now.getTime() - lastGuestSweep < 3_600_000) return 0;
  lastGuestSweep = now.getTime();
  const brokers = await prisma.review.findMany({
    where: { ota: "abb", guestReviewSentAt: null, receivedAt: { gte: new Date(now.getTime() - 60 * 86_400_000) } },
    distinct: ["brokerId"],
    select: { broker: { select: { id: true, planId: true, propertyKind: true } } },
  });
  let n = 0;
  for (const { broker } of brokers) {
    const { mods } = await reviewsOn(broker, now);
    if (!mods.reviews) continue;
    await guestReviewAlerts(broker.id, now).catch(() => undefined);
    n++;
  }
  return n;
}
