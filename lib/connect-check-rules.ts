// "Check and connect", Claude Design v111 (ChanCheck): the pure rules.
//
// Before a property connects, the platform is asked (through the connection
// partner's connection_details) what it knows about it. Booking.com reports
// the state of each of its connection types; Expedia and Agoda report the
// property's currency. A required Booking.com connection that's off blocks
// Connect; an optional one is a warning; Content isn't used by Omnirent.

export type CheckState = "ok" | "no" | "warn" | "na";
export type CheckKind = "bookings" | "rates" | "reviews" | "reports" | "content";
export type CheckItem = { kind: CheckKind; state: CheckState; required: boolean };

export const REQUIRED: readonly CheckKind[] = ["bookings", "rates"];
const ORDER: CheckKind[] = ["bookings", "rates", "reviews", "reports", "content"];

// Platforms whose result screen is the v111 check (success or the platform's
// own error with the likely fix). Inntopia joined them in v111 too.
export const CHECK_PLATFORMS = ["bdc", "exp", "ago", "trip", "traveloka", "mgbedbank", "despegar", "hotelbeds", "hopperhomes", "inntopia"] as const;

export function kindOf(name: string): CheckKind | null {
  const n = name.toLowerCase();
  if (/review/.test(n)) return "reviews";
  if (/report|no.?show|invoice|credit.?card|card.?change/.test(n)) return "reports";
  if (/content|photo|descri|static/.test(n)) return "content";
  if (/rate|avail|ari|inventory|price/.test(n)) return "rates";
  if (/reserv|booking/.test(n)) return "bookings";
  return null;
}

const ON = new Set(["active", "activated", "enabled", "on", "connected", "true", "yes", "live", "approved", "ok"]);
const isOn = (v: unknown): boolean | null => {
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v > 0;
  if (typeof v === "string") return ON.has(v.trim().toLowerCase()) ? true : v.trim() ? false : null;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    for (const k of ["active", "enabled", "is_active", "status", "state", "value"]) if (k in o) return isOn(o[k]);
  }
  return null;
};

// The connection types in Booking.com's connection details, whatever shape
// they come in: a list of { type|name|code, status|active } or an object
// { reservations: true, ... }. Null when the answer has none (then there's
// no checklist, only the test result).
export function parseConnectionTypes(attributes: unknown): Partial<Record<CheckKind, boolean>> | null {
  if (!attributes || typeof attributes !== "object") return null;
  const a = attributes as Record<string, unknown>;
  const holder = a.connection_types ?? a.connectionTypes ?? a.connections ?? a.connection_type_statuses ?? a.types ?? null;
  const out: Partial<Record<CheckKind, boolean>> = {};
  const put = (name: string, v: unknown) => {
    const kind = kindOf(name);
    const on = isOn(v);
    if (kind && on !== null && !(kind in out && out[kind])) out[kind] = on;
  };
  if (Array.isArray(holder)) {
    for (const x of holder) {
      if (typeof x === "string") put(x, true);
      else if (x && typeof x === "object") {
        const o = x as Record<string, unknown>;
        const name = [o.type, o.name, o.code, o.title, o.connection_type].find((v) => typeof v === "string") as string | undefined;
        if (name) put(name, o);
      }
    }
  } else if (holder && typeof holder === "object") {
    for (const [k, v] of Object.entries(holder as Record<string, unknown>)) put(k, v);
  } else return null;
  return Object.keys(out).length ? out : null;
}

// The checklist rows, in the design's order.
export function checklist(types: Partial<Record<CheckKind, boolean>>): CheckItem[] {
  return ORDER.map((kind) => {
    const required = REQUIRED.includes(kind);
    if (kind === "content") return { kind, state: "na", required };
    const on = types[kind];
    return { kind, state: on ? "ok" : required ? "no" : "warn", required };
  });
}

export function blocked(items: readonly CheckItem[]): boolean {
  return items.some((i) => i.required && i.state === "no");
}

// The likely reason a platform gave for refusing the check, from its own
// words: the ID is wrong, Channex.io isn't picked yet, another channel
// manager still has the property, or the currency differs.
export type CheckFailure = "id" | "partner" | "cm" | "currency" | "reach";

export function failureOf(text: string): CheckFailure {
  const t = text.toLowerCase();
  if (/currenc/.test(t)) return "currency";
  if (/channel manager|another (cm|provider|connectivity)|already (connected|mapped|in use|used)|in use by|connected to (an)?other/.test(t)) return "cm";
  if (/partner|provider|connectivity|not (assigned|authori[sz]ed|allowed|enabled)|no access|permission|forbidden|not linked|cross.?reference/.test(t)) return "partner";
  if (/not found|unknown|invalid (hotel|property|id)|wrong (hotel|property|id)|does ?n.t exist|no (hotel|property)/.test(t)) return "id";
  return "reach";
}

// The platform's own words, short enough for one line.
export function platformWords(body: unknown): string {
  const seen: string[] = [];
  const walk = (v: unknown, depth: number) => {
    if (depth > 4 || seen.length >= 3) return;
    if (typeof v === "string" && v.trim() && v.length < 300) seen.push(v.trim());
    else if (Array.isArray(v)) v.forEach((x) => walk(x, depth + 1));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v as Record<string, unknown>)) if (k !== "code") walk(x, depth + 1);
  };
  walk(body, 0);
  return [...new Set(seen)].join(" ").slice(0, 200);
}

// Inntopia property IDs are numbers (3 or more digits).
export function inntopiaIdOk(raw: string): boolean {
  return /^\d{3,}$/.test(raw.trim());
}

// Hotelbeds contracts in the connection or mapping details (each connects on
// its own as its own rate plan).
export type Contract = { id: string; title: string; note: string };

export function parseContracts(body: unknown): Contract[] {
  const data = ((body as { data?: unknown } | null)?.data ?? body) as Record<string, unknown> | null;
  const attrs = ((data as { attributes?: unknown } | null)?.attributes ?? data) as Record<string, unknown> | null;
  const list = (attrs?.contracts ?? attrs?.contract_list ?? attrs?.rates ?? null) as unknown;
  if (!Array.isArray(list)) return [];
  return list
    .map((x) => x as { id?: unknown; code?: unknown; title?: unknown; name?: unknown; currency?: unknown; valid_from?: unknown; valid_to?: unknown; description?: unknown })
    .filter((x) => x.id !== undefined || x.code !== undefined)
    .map((x) => {
      const title = String(x.title ?? x.name ?? x.code ?? x.id);
      const cur = typeof x.currency === "string" ? ` · ${x.currency}` : "";
      const note = typeof x.valid_from === "string" && typeof x.valid_to === "string" ? `${x.valid_from} – ${x.valid_to}` : typeof x.description === "string" ? x.description : "";
      return { id: String(x.id ?? x.code), title: title + (title.includes(cur.slice(3)) || !cur ? "" : cur), note };
    })
    .slice(0, 50);
}
