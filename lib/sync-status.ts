// One sync status for every screen (Claude Design v106, TrustSyncStatus):
// properties list, units and rates, calendar, every booking and Channels.
// "Synced" only shows when the channel really accepted the last update.
//
// Five states:
//   none      Not connected: no channel is connected for this unit.
//   waiting   Waiting for the channel: requested, not accepted yet.
//   connected Connected, not live: mapped, but nothing is sent before go-live.
//   synced    Synced, with the last update time: live, and the channel
//             accepted the last update.
//   error     Error, with the reason and one action.
//
// Pure functions only (shared by the server, the screens and the tests).

export type SyncState = "none" | "waiting" | "connected" | "synced" | "error";
export type SyncErrorKind = "off" | "rejected" | "failed" | "update";

// What we know about one unit on one platform.
export type ChannelFacts = {
  platform: string;
  // The account or property connection: CONNECTED, WAITING, ATTENTION,
  // REJECTED, or null when not connected.
  state: "CONNECTED" | "WAITING" | "ATTENTION" | "REJECTED" | null;
  // The unit's link to a listing on that platform, if any.
  link: { syncOn: boolean; status: string; why?: string } | null;
  rejectReason?: string | null;
};

export type UnitSync = {
  state: SyncState;
  // Platforms that receive this unit's updates now.
  live: string[];
  // The platform with the error or the wait, and why.
  platform?: string;
  error?: SyncErrorKind;
  why?: string;
};

// One unit: the worst state across its platforms decides, as an error on any
// platform must not hide behind "Synced" on another.
export function unitSync(channels: ChannelFacts[], lastUpdateFailed = false): UnitSync {
  const live: string[] = [];
  let waiting: string | undefined;
  let connected = false;
  for (const c of channels) {
    if (c.state === "ATTENTION") return { state: "error", live: [], platform: c.platform, error: "off" };
    if (c.state === "REJECTED") return { state: "error", live: [], platform: c.platform, error: "rejected", why: c.rejectReason ?? undefined };
    if (c.link && c.link.status === "failed") return { state: "error", live: [], platform: c.platform, error: "failed", why: c.link.why };
    if (c.state === "WAITING") waiting ??= c.platform;
    if (c.state === "CONNECTED" && c.link) {
      if (c.link.syncOn && c.link.status === "live") live.push(c.platform);
      else connected = true;
    }
  }
  if (live.length && lastUpdateFailed) return { state: "error", live: [], platform: live[0], error: "update" };
  if (live.length) return { state: "synced", live };
  if (waiting) return { state: "waiting", live, platform: waiting };
  if (connected) return { state: "connected", live };
  return { state: "none", live };
}

const ORDER: Record<SyncState, number> = { error: 4, waiting: 3, connected: 2, none: 1, synced: 0 };

// A property, the calendar row or Channels: the worst of its units, so one
// broken unit is never hidden. Live platforms are the ones every unit sends to.
export function combineSync(units: UnitSync[]): UnitSync {
  if (!units.length) return { state: "none", live: [] };
  const worst = [...units].sort((a, b) => ORDER[b.state] - ORDER[a.state])[0];
  const live = [...new Set(units.flatMap((u) => u.live))];
  // Some units synced and others not connected yet: the property isn't
  // fully synced, but nothing is wrong either.
  if (worst.state === "none" && units.some((u) => u.state === "synced")) return { ...units.find((u) => u.state === "synced")!, live };
  return { ...worst, live };
}

// "2 min ago" and the like, for the Synced pill.
export function agoParts(at: Date | null, now: Date): { k: "now" | "min" | "hour" | "day"; n: number } | null {
  if (!at) return null;
  const s = Math.max(0, Math.round((now.getTime() - at.getTime()) / 1000));
  if (s < 60) return { k: "now", n: 0 };
  if (s < 3600) return { k: "min", n: Math.round(s / 60) };
  if (s < 86_400) return { k: "hour", n: Math.round(s / 3600) };
  return { k: "day", n: Math.round(s / 86_400) };
}

// ---------------------------------------------------------------------------
// The save button and its message (TrustSyncStatus "Save button and
// messages"): "Save" before go-live, "Save and send to channels" after, and
// the message names only the channels that actually received the update.

export function saveLabel(live: boolean, t: SyncDict): string {
  return live ? t.saveSend : t.save;
}

export function joinNames(names: string[], lang: "ar" | "en"): string {
  if (names.length <= 1) return names[0] ?? "";
  const and = lang === "ar" ? " و" : " and ";
  return `${names.slice(0, -1).join(lang === "ar" ? "، " : ", ")}${and}${names[names.length - 1]}`;
}

export function savedMessage(o: { live: boolean; sent: string[]; failed: string[]; lang: "ar" | "en" }, t: SyncDict): string {
  if (!o.live) return t.savedLocal;
  const parts: string[] = [];
  if (o.sent.length) parts.push(fill(t.sentTo, { c: joinNames(o.sent, o.lang) }));
  if (o.failed.length) parts.push(fill(t.notReached, { c: joinNames(o.failed, o.lang) }));
  if (!parts.length) return t.savedLocal;
  return parts.join(" ");
}

// ---------------------------------------------------------------------------
// Where each booking came from (TrustSyncStatus "Where each booking came
// from"), and the real cause of a double booking.

export type BookingSource = "channel" | "imported" | "manual";

// Platform bookings that started before the property went live were
// imported from the platform; direct bookings are manual.
export function bookingSource(b: { platform: string; bookedAt: string; liveSince: string | null }): BookingSource {
  if (b.platform === "direct") return "manual";
  if (b.liveSince && b.bookedAt < b.liveSince) return "imported";
  return "channel";
}

export type ClashCause = "manual" | "channels" | "mixed";

export function clashCause(a: BookingSource, b: BookingSource): ClashCause {
  if (a === "manual" && b === "manual") return "manual";
  if (a !== "manual" && b !== "manual") return "channels";
  return "mixed";
}

// ---------------------------------------------------------------------------
// Texts

export type SyncDict = (typeof SYNC_DICTS)["en"];

export function fill(s: string, o: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (o[k] != null ? String(o[k]) : m));
}

export const SYNC_DICTS = {
  en: {
    none: "Not connected",
    waiting: "Waiting for the channel",
    connected: "Connected, not live",
    synced: "Synced",
    syncedAgo: "Synced · last update {t}",
    error: "Error: {r}",
    errOff: "connection turned off",
    errRejected: "the channel declined it",
    errFailed: "syncing didn’t start",
    errUpdate: "the last update didn’t arrive",
    noneHelp: "No channel is connected for this unit.",
    waitingHelp: "You requested the connection on {p} and it hasn’t accepted yet. Usually a few days.",
    connectedHelp: "Connected and mapped, but we don’t send prices and dates until you go live.",
    syncedHelp: "Live, and the channel accepted the last update we sent.",
    errorHelp: "{p}: {r}.",
    actNone: "Connect a channel",
    actWaiting: "How to follow up",
    actConnected: "Check and go live",
    actError: "Reconnect",
    now: "just now",
    min: "{n} min ago",
    hour: "{n} h ago",
    day: "{n} days ago",
    save: "Save",
    saveSend: "Save and send to channels",
    savedLocal: "Saved in Omnirent. Nothing goes to channels before go-live.",
    sentTo: "Sent to {c}. We tell you if a channel rejects it.",
    notReached: "Didn’t reach {c} because the connection is off: reconnect.",
    srcChannel: "Channel: {p}",
    srcImported: "Imported (before connecting)",
    srcManual: "Manual ({s})",
    srcManualPlain: "Manual",
    causeManual: "two manual bookings in Omnirent",
    causeChannels: "two channels sold the same nights",
    causeMixed: "a manual booking and a channel booking on the same nights",
  },
  ar: {
    none: "غير مربوط",
    waiting: "بانتظار القناة",
    connected: "مربوط، لم يبدأ العمل المباشر",
    synced: "متزامن",
    syncedAgo: "متزامن · آخر تحديث {t}",
    error: "خطأ: {r}",
    errOff: "الاتصال متوقف",
    errRejected: "القناة رفضته",
    errFailed: "لم تبدأ المزامنة",
    errUpdate: "آخر تحديث لم يصل",
    noneHelp: "لم تُربط أي قناة لهذه الوحدة.",
    waitingHelp: "طلبت الربط على {p}، والقناة لم توافق بعد. عادة أيام قليلة.",
    connectedHelp: "مربوط ومطابق، لكن لا نرسل الأسعار والتواريخ حتى تبدأ العمل المباشر.",
    syncedHelp: "مباشر، وآخر تحديث أرسلناه قبلته القناة.",
    errorHelp: "{p}: {r}.",
    actNone: "اربط قناة",
    actWaiting: "كيف أتابع الطلب",
    actConnected: "افحص وابدأ العمل المباشر",
    actError: "أعد الربط",
    now: "الآن",
    min: "قبل {n} دقيقة",
    hour: "قبل {n} ساعة",
    day: "قبل {n} يوم",
    save: "احفظ",
    saveSend: "احفظ وأرسل للقنوات",
    savedLocal: "حُفظ في Omnirent. لا شيء يُرسل للقنوات قبل العمل المباشر.",
    sentTo: "أُرسل إلى {c}. نخبرك إن رفضت قناة التحديث.",
    notReached: "لم يصل إلى {c} لأن الاتصال متوقف: أعد الربط.",
    srcChannel: "القناة: {p}",
    srcImported: "مستورد (قبل الربط)",
    srcManual: "يدوي ({s})",
    srcManualPlain: "يدوي",
    causeManual: "حجزان يدويان في Omnirent",
    causeChannels: "باعت قناتان نفس الليالي",
    causeMixed: "حجز يدوي وحجز من قناة على نفس الليالي",
  },
};

export function syncLabel(s: UnitSync, t: SyncDict, at: Date | null, now: Date): string {
  if (s.state === "synced") {
    const a = agoParts(at, now);
    if (!a) return t.synced;
    return fill(t.syncedAgo, { t: a.k === "now" ? t.now : fill(t[a.k], { n: a.n }) });
  }
  if (s.state === "error") return fill(t.error, { r: errorReason(s, t) });
  return t[s.state];
}

export function errorReason(s: UnitSync, t: SyncDict): string {
  if (s.error === "rejected") return s.why || t.errRejected;
  if (s.error === "failed") return s.why || t.errFailed;
  if (s.error === "update") return t.errUpdate;
  return t.errOff;
}
