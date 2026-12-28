// Design PropWizLocation (v110 wording): the map on the Location step, with a
// pin the broker drags to the exact spot. Map tiles come from OpenStreetMap
// unless MAP_TILE_URL points somewhere else (OpenStreetMap's own servers have
// no service guarantee, so a paid tile service can replace them later without
// a code change). No database here.

export const OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

// Only https tile addresses with the {z}/{x}/{y} placeholders are used.
export function tileUrl(value: string | undefined): string {
  const v = value?.trim() ?? "";
  return /^https:\/\/[^\s"'<>]+$/.test(v) && v.includes("{z}") && v.includes("{x}") && v.includes("{y}") ? v : OSM_TILES;
}

// Coordinates as stored: 6 decimals (about 10 cm), inside the valid range.
export function coord(n: number, kind: "lat" | "lng"): string {
  const max = kind === "lat" ? 90 : 180;
  if (!Number.isFinite(n)) return "";
  return String(Math.round(Math.min(max, Math.max(-max, n)) * 1e6) / 1e6);
}

// The point the typed coordinates give, or null when they are missing or
// out of range.
export function pointOf(lat: string, lng: string): [number, number] | null {
  if (!lat.trim() || !lng.trim()) return null;
  const a = Number(lat);
  const b = Number(lng);
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) > 90 || Math.abs(b) > 180) return null;
  return [a, b];
}

// Address search (OpenStreetMap Nominatim) is used once per city, only to
// centre the map when there are no coordinates yet, and the answer is kept:
// its rules allow at most one request a second and no search-as-you-type.
export function geocodeUrl(city: string, country: string): string {
  const q = new URLSearchParams({ format: "jsonv2", limit: "1", city, country });
  return `https://nominatim.openstreetmap.org/search?${q.toString()}`;
}

export function readGeocode(body: unknown): [number, number] | null {
  const first = Array.isArray(body) ? (body[0] as { lat?: unknown; lon?: unknown } | undefined) : undefined;
  if (!first) return null;
  return pointOf(String(first.lat ?? ""), String(first.lon ?? ""));
}
