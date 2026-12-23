// Property photos (Add property step 7, Claude Design PropWizContent):
// what is accepted, the 30 limit, reordering, the review warning, and what
// Channex is sent.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  MAX_PHOTOS,
  GOOGLE_MIN_PHOTOS,
  sniffImage,
  checkPicked,
  checkUpload,
  fitSize,
  isSameSet,
  moveItem,
  photoPath,
  channexPhotoCalls,
} from "../lib/photo-rules.ts";
import { reviewChecks, openChecks } from "../lib/review-checks.ts";
import { blankForm } from "../lib/property-rules.ts";
import { PROPERTY_DICTS } from "../lib/property-i18n.ts";

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
const gif = new TextEncoder().encode("GIF89a....");
const html = new TextEncoder().encode("<html><script>alert(1)</script>");

test("design limits: 30 photos, Google needs 8", () => {
  assert.equal(MAX_PHOTOS, 30);
  assert.equal(GOOGLE_MIN_PHOTOS, 8);
});

test("the real file type is read from its bytes, not its name", () => {
  assert.equal(sniffImage(jpeg), "jpeg");
  assert.equal(sniffImage(png), "png");
  assert.equal(sniffImage(gif), null);
  assert.equal(sniffImage(html), null);
  assert.equal(sniffImage(new Uint8Array()), null);
});

test("picking: JPG or PNG only, not over 25 MB, not past 30", () => {
  assert.equal(checkPicked({ type: "image/jpeg", size: 3_000_000 }, 0), null);
  assert.equal(checkPicked({ type: "image/png", size: 3_000_000 }, 29), null);
  assert.equal(checkPicked({ type: "image/heic", size: 3_000_000 }, 0), "type");
  assert.equal(checkPicked({ type: "application/pdf", size: 1000 }, 0), "type");
  assert.equal(checkPicked({ type: "image/jpeg", size: 26 * 1024 * 1024 }, 0), "tooBig");
  assert.equal(checkPicked({ type: "image/jpeg", size: 1000 }, 30), "full");
});

test("photos are shrunk to 2400 px on the longest side, never enlarged", () => {
  assert.deepEqual(fitSize(4032, 3024), { width: 2400, height: 1800 });
  assert.deepEqual(fitSize(3024, 4032), { width: 1800, height: 2400 });
  assert.deepEqual(fitSize(1200, 800), { width: 1200, height: 800 });
});

test("the server refuses fake images, big files, tiny photos and a 31st photo", () => {
  const ok = { bytes: jpeg, width: 2400, height: 1800, alreadyHave: 0 };
  assert.equal(checkUpload(ok), null);
  assert.equal(checkUpload({ ...ok, bytes: png }), null);
  assert.equal(checkUpload({ ...ok, bytes: html }), "type");
  assert.equal(checkUpload({ ...ok, alreadyHave: 30 }), "full");
  const big = new Uint8Array(4 * 1024 * 1024 + 1);
  big.set(jpeg);
  assert.equal(checkUpload({ ...ok, bytes: big }), "tooBig");
  assert.equal(checkUpload({ ...ok, width: 500, height: 400 }), "tooSmall");
  assert.equal(checkUpload({ ...ok, width: Number.NaN }), "size");
  assert.equal(checkUpload({ ...ok, width: 1.5 }), "size");
  assert.equal(checkUpload({ ...ok, width: 20000 }), "size");
});

test("a new order must name exactly the property's photos", () => {
  assert.equal(isSameSet(["a", "b", "c"], ["c", "a", "b"]), true);
  assert.equal(isSameSet(["a", "b", "c"], ["a", "b"]), false);
  assert.equal(isSameSet(["a", "b", "c"], ["a", "a", "b"]), false);
  assert.equal(isSameSet(["a", "b", "c"], ["a", "b", "x"]), false, "a photo of another property");
  assert.equal(isSameSet(["a"], "a"), false);
  assert.equal(isSameSet(["a"], [1]), false);
});

test("drag to reorder moves one photo; the first is the cover", () => {
  assert.deepEqual(moveItem(["a", "b", "c", "d"], 3, 0), ["d", "a", "b", "c"]);
  assert.deepEqual(moveItem(["a", "b", "c", "d"], 0, 2), ["b", "c", "a", "d"]);
  assert.deepEqual(moveItem(["a", "b"], 0, 5), ["a", "b"]);
});

test("store paths use the property and a random part, never the file name", () => {
  assert.equal(photoPath("prop1", "abc", "jpeg"), "properties/prop1/abc.jpg");
  assert.equal(photoPath("prop1", "abc", "png"), "properties/prop1/abc.png");
});

test("Channex: old photos removed, ours attached cover first", () => {
  const calls = channexPhotoCalls(
    [{ id: "x1", url: "https://cdn.channex/x1.jpg" }],
    [
      { url: "https://blob/b.jpg", position: 1 },
      { url: "https://blob/a.jpg", position: 0 },
    ],
  );
  assert.deepEqual(calls.remove, [{ id: "x1", url: "https://cdn.channex/x1.jpg", is_removed: true }]);
  assert.deepEqual(calls.add, [
    { url: "https://blob/a.jpg", kind: "photo" },
    { url: "https://blob/b.jpg", kind: "photo" },
  ]);
  const many = Array.from({ length: 35 }, (_, i) => ({ url: `u${i}`, position: i }));
  assert.equal(channexPhotoCalls([], many).add.length, 30, "Channex holds at most 30");
});

test("review: no photos is a warning to accept, not a silent 'ready'", () => {
  const names = { unit: "Unit", whole: "Whole apartment", standardRate: "Standard", nonRefundable: "Non-refundable" };
  const form = blankForm(names, null);
  const none = reviewChecks(form, 0);
  const photo = none.find((c) => c.id === "photos");
  assert.ok(photo, "warning shown with 0 photos");
  assert.equal(photo.kind, "warn");
  assert.equal(photo.step, 7);
  assert.equal(openChecks(none, []).some((c) => c.id === "photos"), true);
  assert.equal(openChecks(none, ["photos"]).some((c) => c.id === "photos"), false, "I meant it");
  assert.equal(reviewChecks(form, 3).some((c) => c.id === "photos"), false);
  assert.equal(reviewChecks(form).some((c) => c.id === "photos"), false, "unknown count adds nothing");
});

test("photo texts in English and Arabic", () => {
  const { en, ar } = PROPERTY_DICTS;
  assert.equal(en.photosHint, "JPG or PNG. Drag to reorder. The first is the cover.");
  assert.equal(ar.photosHint, "JPG أو PNG. اسحب لترتيبها. الأولى هي صورة الغلاف.");
  assert.equal(en.photoCount(9), "9 of 30");
  assert.equal(ar.photoCount(9), "9 من 30");
  assert.equal(en.photosEnough, "Enough for Google (8 minimum)");
  assert.equal(ar.photosEnough, "يكفي Google (8 على الأقل)");
  assert.equal(ar.photosNeedMore(1), "يحتاج Google صورة واحدة أخرى (8 على الأقل)");
  assert.equal(ar.photosNeedMore(2), "يحتاج Google صورتين أخريين (8 على الأقل)");
  assert.equal(ar.photosNeedMore(5), "يحتاج Google 5 صور أخرى (8 على الأقل)");
  assert.ok(en.rv.photos && ar.rv.photos);
});

test("photo actions check the broker, the role and the property scope", () => {
  const src = readFileSync(new URL("../app/actions/property-photos.ts", import.meta.url), "utf8");
  assert.match(src, /getCurrentBroker\(\)/);
  assert.match(src, /may\(current, "props"\)/);
  assert.match(src, /propertyInScope\(current, propertyId\)/);
  assert.match(src, /brokerId: current\.broker\.id, archivedAt: null/);
  // Every exported action goes through that check first.
  const exported = [...src.matchAll(/export async function (\w+)\([^)]*\)[^{]*\{\n\s+const who = await editableProperty/g)].map((m) => m[1]);
  assert.deepEqual(exported.sort(), ["deletePropertyPhoto", "reorderPropertyPhotos", "uploadPropertyPhoto"]);
});

test("publish sends photos with the content", () => {
  const sync = readFileSync(new URL("../lib/channex-sync.ts", import.meta.url), "utf8");
  assert.match(sync, /await pushPhotos\(propertyId, pid\)/);
});
