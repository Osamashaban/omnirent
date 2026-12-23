// Property photos (Claude Design PropWizContent, step 7): the rules shared by
// the browser and the server. No database or storage here, so tests can load it.

// Design note pu_n3: "photos (max 30, Google needs 8+)". JPG or PNG only.
export const MAX_PHOTOS = 30;
export const GOOGLE_MIN_PHOTOS = 8;

// The browser shrinks every photo to at most this many pixels on its longest
// side before sending it, which keeps files small (about 0.5 to 1.5 MB) and
// well inside what platforms ask for (Airbnb and Booking.com want 1024+).
export const MAX_EDGE = 2400;
export const MIN_EDGE = 600;
// A photo picked on a phone can be large; anything bigger than this is
// refused before we even try to shrink it.
export const MAX_PICKED_BYTES = 25 * 1024 * 1024;
// What the server accepts after shrinking. Vercel functions take at most
// 4.5 MB per request.
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

export type PhotoKind = "jpeg" | "png";

// The file's real type, read from its first bytes. The name and the type the
// browser claims are not trusted.
export function sniffImage(bytes: Uint8Array): PhotoKind | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length >= 8 && png.every((b, i) => bytes[i] === b)) return "png";
  return null;
}

export type PickProblem = "type" | "tooBig" | "full";

// Checks a picked file in the browser before it is shrunk and sent.
export function checkPicked(file: { type: string; size: number }, alreadyHave: number): PickProblem | null {
  if (alreadyHave >= MAX_PHOTOS) return "full";
  if (file.type !== "image/jpeg" && file.type !== "image/png") return "type";
  if (file.size > MAX_PICKED_BYTES) return "tooBig";
  return null;
}

// The size to shrink a photo to: the longest side at most MAX_EDGE, never
// enlarged.
export function fitSize(width: number, height: number, maxEdge = MAX_EDGE): { width: number; height: number } {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const longest = Math.max(w, h);
  if (longest <= maxEdge) return { width: w, height: h };
  const k = maxEdge / longest;
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

export type UploadProblem = "type" | "tooBig" | "tooSmall" | "full" | "size";

// Checks an upload on the server: real JPG or PNG, not too big, sensible
// pixel size, and room left on the property.
export function checkUpload(input: { bytes: Uint8Array; width: number; height: number; alreadyHave: number }): UploadProblem | null {
  if (input.alreadyHave >= MAX_PHOTOS) return "full";
  if (!sniffImage(input.bytes)) return "type";
  if (input.bytes.length > MAX_UPLOAD_BYTES) return "tooBig";
  const { width, height } = input;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 10000 || height > 10000) return "size";
  if (Math.max(width, height) < MIN_EDGE) return "tooSmall";
  return null;
}

// A new order is only accepted when it names exactly the property's photos,
// each once.
export function isSameSet(current: string[], proposed: unknown): proposed is string[] {
  if (!Array.isArray(proposed) || proposed.length !== current.length) return false;
  if (!proposed.every((x) => typeof x === "string")) return false;
  const seen = new Set(proposed);
  return seen.size === current.length && current.every((id) => seen.has(id));
}

// Moves one photo to another place in the list (drag to reorder).
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

// Where a photo is kept in the store. Random part from the server, so
// addresses can't be guessed from the property.
export function photoPath(propertyId: string, random: string, kind: PhotoKind): string {
  return `properties/${propertyId}/${random}.${kind === "png" ? "png" : "jpg"}`;
}

// What Channex gets. Its photo list is merged, not replaced, and has no
// writable order (the order sent is the order kept). So on every publish we
// remove the photos Channex already holds for the property and attach ours
// again, cover first. Channex copies each image from our public address.
export function channexPhotoCalls(
  existing: { id: string; url: string }[],
  ours: { url: string; position: number }[],
): { remove: { id: string; url: string; is_removed: true }[]; add: { url: string; kind: "photo" }[] } {
  return {
    remove: existing.map((e) => ({ id: e.id, url: e.url, is_removed: true as const })),
    add: ours
      .slice()
      .sort((a, b) => a.position - b.position)
      .slice(0, MAX_PHOTOS)
      .map((ph) => ({ url: ph.url, kind: "photo" as const })),
  };
}
