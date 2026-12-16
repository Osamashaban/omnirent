// Reviews (Claude Design App_Reviews, v105): reading the partner's reviews,
// scores on each platform's scale, who can still reply, Airbnb guest
// reviews, the score cards, filters, the CSV and the review alerts.

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  canReply,
  checkGuestReview,
  checkReply,
  daysLeft,
  guestReviewBody,
  guestReviewDue,
  guestReviewOpen,
  isLow,
  matches,
  nativeScore,
  otaKey,
  readReview,
  replyDeadline,
  replyState,
  reviewAlertLevel,
  reviewScoreText,
  reviewsCsv,
  scoreCards,
} from "../lib/review-rules.ts";
import { REVIEW_DICTS } from "../lib/review-i18n.ts";

const t = REVIEW_DICTS.en;
const DAY = 86_400_000;
const now = new Date("2026-12-16T12:00:00Z");
const ID = "0f6f8f2a-3b1c-4c3e-9a0b-1234567890ab";
const row = (o = {}) => ({
  id: "r1",
  ota: "abb",
  propertyId: "p1",
  guestName: "Mona",
  content: "Lovely stay",
  score: 5,
  scores: [],
  reply: "",
  replyPending: false,
  expiresAt: null,
  receivedAt: new Date(now.getTime() - 2 * DAY),
  checkoutOn: null,
  guestReviewSentAt: null,
  ...o,
});

test("platform names from the partner", () => {
  assert.equal(otaKey("AirBNB"), "abb");
  assert.equal(otaKey("BookingCom"), "bdc");
  assert.equal(otaKey("Expedia"), "exp");
  assert.equal(otaKey("Hostelworld"), "hostelworld");
  assert.equal(otaKey(null), "");
});

test("scores: Airbnb and Expedia out of 5, Booking.com out of 10", () => {
  assert.equal(nativeScore("abb", 10), 5);
  assert.equal(nativeScore("exp", 8), 4);
  assert.equal(nativeScore("bdc", 9.6), 9.6);
  assert.equal(nativeScore("abb", 99), 5);
  assert.equal(nativeScore("abb", NaN), 0);
  assert.equal(reviewScoreText("abb", 5, "en"), "5 / 5");
  assert.equal(reviewScoreText("bdc", 9.6, "en"), "9.6 / 10");
});

test("low scores: 3 or less of 5, 6 or less of 10", () => {
  assert.equal(isLow("abb", 3), true);
  assert.equal(isLow("abb", 4), false);
  assert.equal(isLow("bdc", 6), true);
  assert.equal(isLow("bdc", 6.5), false);
  assert.equal(reviewAlertLevel("abb", 2), "important");
  assert.equal(reviewAlertLevel("abb", 5), "info");
});

test("reads a review from the list shape and the webhook shape", () => {
  const listShape = readReview({
    id: ID,
    attributes: { ota: "AirBNB", overall_score: 8, content: " Nice ", guest_name: "Ali", received_at: "2026-12-10T10:00:00", scores: [{ category: "clean", score: 10 }, { category: 3 }] },
    relationships: { property: { data: { id: "prop-1" } } },
  });
  assert.equal(listShape.channexId, ID);
  assert.equal(listShape.ota, "abb");
  assert.equal(listShape.score, 4);
  assert.equal(listShape.content, "Nice");
  assert.equal(listShape.channexPropertyId, "prop-1");
  assert.deepEqual(listShape.scores, [{ c: "clean", s: 5 }]);
  assert.equal(listShape.receivedAt.toISOString(), "2026-12-10T10:00:00.000Z");
  const hook = readReview({ id: ID, ota: "BookingCom", overall_score: 7.5, property_id: "prop-2", expired_at: "2027-01-01T00:00:00Z" });
  assert.equal(hook.ota, "bdc");
  assert.equal(hook.score, 7.5);
  assert.equal(hook.expiresAt.toISOString(), "2027-01-01T00:00:00.000Z");
});

test("refuses things that aren't reviews", () => {
  assert.equal(readReview(null), null);
  assert.equal(readReview({ id: "not-an-id", overall_score: 5 }), null);
  assert.equal(readReview({ id: ID, ota: "AirBNB" }), null);
});

test("reply states", () => {
  assert.equal(replyState(row(), now), "need");
  assert.equal(replyState(row({ reply: "Thanks" }), now), "done");
  assert.equal(replyState(row({ ota: "bdc", replyPending: true }), now), "pending");
  assert.equal(replyState(row({ ota: "bdc", content: "" }), now), "cant");
  assert.equal(replyState(row({ receivedAt: new Date(now.getTime() - 31 * DAY) }), now), "late");
});

test("Airbnb: 30 days to reply, and the reply can be edited until then", () => {
  const r = row();
  assert.equal(replyDeadline(r).getTime(), r.receivedAt.getTime() + 30 * DAY);
  assert.equal(daysLeft(replyDeadline(r), now), 28);
  assert.equal(canReply(row({ reply: "Thanks" }), now), true);
  assert.equal(canReply(row({ reply: "Thanks", receivedAt: new Date(now.getTime() - 31 * DAY) }), now), false);
});

test("Booking.com: one reply only", () => {
  assert.equal(canReply(row({ ota: "bdc" }), now), true);
  assert.equal(canReply(row({ ota: "bdc", reply: "Thanks" }), now), false);
  assert.equal(canReply(row({ ota: "bdc", replyPending: true }), now), false);
  assert.equal(canReply(row({ ota: "bdc", content: "" }), now), false);
});

test("the partner's own deadline wins", () => {
  const r = row({ ota: "exp", expiresAt: new Date(now.getTime() - 1000) });
  assert.equal(replyState(r, now), "late");
  assert.equal(replyDeadline(row({ ota: "exp" })), null);
});

test("reply text is required and capped", () => {
  assert.deepEqual(checkReply("  Thank you  ", t), { text: "Thank you" });
  assert.deepEqual(checkReply("   ", t), { error: t.eReply });
  assert.ok("error" in checkReply("x".repeat(2001), t));
  assert.ok("error" in checkReply(42, t));
});

test("Airbnb guest reviews: 14 days from checkout, once, Airbnb only", () => {
  const out = new Date(now.getTime() - 13 * DAY);
  assert.equal(guestReviewOpen(row({ checkoutOn: out }), now), true);
  assert.equal(guestReviewOpen(row({ checkoutOn: new Date(now.getTime() - 15 * DAY) }), now), false);
  assert.equal(guestReviewOpen(row({ checkoutOn: out, guestReviewSentAt: now }), now), false);
  assert.equal(guestReviewOpen(row({ ota: "bdc", checkoutOn: out }), now), false);
  assert.equal(guestReviewDue(row({ checkoutOn: out }), now), true);
  assert.equal(guestReviewDue(row({ checkoutOn: new Date(now.getTime() - 5 * DAY) }), now), false);
});

test("guest review form: three star rows, text and yes/no", () => {
  const bad = checkGuestReview({ stars: { clean: 6, comm: 0 }, text: " ", again: "maybe" }, t);
  assert.equal(bad.ok, false);
  assert.deepEqual(Object.keys(bad.errors).sort(), ["again", "gtext", "stars"]);
  const good = checkGuestReview({ stars: { clean: 5, comm: 4, rules: 5 }, text: " Great guest ", again: "yes" }, t);
  assert.equal(good.ok, true);
  const body = guestReviewBody(good.form);
  assert.equal(body.review.public_review, "Great guest");
  assert.equal(body.review.is_reviewee_recommended, true);
  assert.deepEqual(body.review.scores.map((s) => s.rating), [5, 4, 5]);
});

test("score cards average each platform and category", () => {
  const cards = scoreCards([
    row({ score: 5, scores: [{ c: "clean", s: 5 }] }),
    row({ score: 4, scores: [{ c: "clean", s: 4 }] }),
    row({ ota: "bdc", score: 9 }),
    row({ ota: "hostelworld", score: 9 }),
  ]);
  assert.deepEqual(cards.map((c) => c.ota), ["abb", "bdc"]);
  assert.equal(cards[0].avg, 4.5);
  assert.equal(cards[0].n, 2);
  assert.deepEqual(cards[0].cats, [{ c: "clean", v: 4.5 }]);
});

test("filters", () => {
  const all = { plat: "all", st: "all", prop: "all", low: false };
  assert.equal(matches(row(), all, now), true);
  assert.equal(matches(row(), { ...all, plat: "bdc" }, now), false);
  assert.equal(matches(row(), { ...all, prop: "p2" }, now), false);
  assert.equal(matches(row(), { ...all, low: true }, now), false);
  assert.equal(matches(row({ score: 2 }), { ...all, low: true }, now), true);
  assert.equal(matches(row(), { ...all, st: "need" }, now), true);
  assert.equal(matches(row({ ota: "bdc", replyPending: true }), { ...all, st: "done" }, now), true);
  assert.equal(matches(row({ ota: "bdc", content: "" }), { ...all, st: "cant" }, now), true);
});

test("CSV: header, Excel byte order mark, and no formulas from guest text", () => {
  const csv = reviewsCsv([{ ...row({ content: "=HYPERLINK(\"x\")", guestName: "A, B" }), property: "Villa" }], "en", now);
  assert.ok(csv.startsWith("﻿Date,Platform,Property,Guest,Score,Out of,Review,Reply,Status"));
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(csv.includes('"A, B"'));
  assert.ok(csv.includes(",5,"));
});
