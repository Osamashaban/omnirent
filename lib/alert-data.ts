// Alerts behind the broker Alerts page, the Home card, the menu counts and
// Ops › Alerts (Claude Design App_Alerts, Ops_Alerts and AlertMessages,
// v104). Raising an alert from a partner event, telling the team on
// WhatsApp and email, the 30-minute reminder, closing alerts once the
// problem is gone, and the fixes. Server only.

import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { sendEmail } from "./email";
import { button, esc, h1, layout, p as para } from "./broker-emails";
import { platformById, initials } from "./channel-catalog";
import { channexConfigured } from "./channex";
import * as cx from "./channel-channex";
import { brokerAppUrl, ingestRevision, startLink } from "./channel-data";
import { answerRequest, pullRequests, pushNights } from "./booking-data";
import { retryFailed, sendOverdue } from "./ari-queue";
import { getSiteSettings } from "./site-settings";
import { whatsappDisplay } from "./trial-plans-rules";
import { accountModules, whatsAppAllowed } from "./plan-modules";
import { readAccess, isFixedKind } from "./team-rules";
import { ALERT_DICTS, type AlertDict, type AlertLang } from "./alert-i18n";
import { TEMPLATES, sendTemplate, ALERTS_SENDER_DISPLAY } from "./whatsapp";
import {
  GROUP_WINDOW_MS,
  KEEP_FIXED_DAYS,
  agoText,
  alertKey,
  alertText,
  canFix,
  canMarkDone,
  canSee,
  durText,
  fill,
  fixedText,
  nextWaStatus,
  num,
  opsLate,
  opsOrder,
  overThirty,
  ownerBadge,
  ownerOrder,
  readParams,
  readPrefs,
  recipients,
  SWITCHABLE_KEYS,
  withWhatsAppOff,
  reminderDue,
  ruleFor,
  sentText,
  syncProblemText,
  telLink,
  waLink,
  waText,
  type AlertParams,
  type Member,
} from "./alert-rules";

type AlertRow = Prisma.AlertGetPayload<{ include: { notes: true } }>;
type Viewer = { id: string; name: string; areas: Record<string, string>; propertyIds: string[] | null; seesMoney: boolean };

const ALERTS_FROM = () => process.env.ALERTS_EMAIL_FROM || "Omnirent <alerts@getomnirent.com>";
const iso = (d: Date) => d.toISOString().slice(0, 10);

function platformName(id: string): string {
  return platformById(id)?.name ?? (id ? id : "Omnirent");
}

function tileOf(id: string) {
  const p = platformById(id);
  return p ? { ini: initials(p.name), color: p.color, name: p.name } : { ini: "O", color: "#54821C", name: "Omnirent" };
}

async function propertyNames(ids: (string | null)[]): Promise<Map<string, string>> {
  const list = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  if (!list.length) return new Map();
  const rows = await prisma.property.findMany({ where: { id: { in: list } }, select: { id: true, nickname: true } });
  return new Map(rows.map((r) => [r.id, r.nickname]));
}

// ---------------------------------------------------------------------------
// The team: who can see an alert and how they want to hear about it.

async function teamOf(brokerId: string): Promise<Member[]> {
  const users = await prisma.brokerUser.findMany({ where: { brokerId, status: "ACTIVE" }, include: { role: true } });
  return users
    .filter((u) => u.role)
    .map((u) => {
      const role = u.role!;
      const fixed = isFixedKind(role.kind);
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        mobile: u.mobile,
        kind: role.kind,
        areas: readAccess(role.kind, role.access),
        propertyIds: fixed || u.allProperties ? null : u.propertyIds,
        seesMoney: fixed || role.seesMoney,
        prefs: readPrefs(u.alertPrefs),
      };
    });
}

// ---------------------------------------------------------------------------
// Raising an alert

export type RaiseInput = {
  brokerId: string;
  event: string;
  platform: string;
  propertyId?: string | null;
  unitTypeId?: string | null;
  params?: AlertParams;
  // Keeps one alert per problem while it's open (a request id, a booking id).
  ref?: string | null;
  requestId?: string | null;
  bookingId?: string | null;
  issueId?: string | null;
  channexBookingId?: string | null;
  channexChannelId?: string | null;
};

export async function raiseAlert(input: RaiseInput, now = new Date()): Promise<string | null> {
  const rule = ruleFor(input.event);
  if (!rule) return null;
  const key = alertKey({ brokerId: input.brokerId, event: input.event, platform: input.platform, propertyId: input.propertyId, ref: input.ref });
  const open = await prisma.alert.findFirst({ where: { key, status: "open" } });
  if (open) {
    // Still the same problem: keep the newest details, don't message again.
    if (input.params) await prisma.alert.update({ where: { id: open.id }, data: { params: { ...readParams(open.params), ...input.params } as Prisma.InputJsonValue } });
    return open.id;
  }
  const created = await prisma.alert.create({
    data: {
      brokerId: input.brokerId,
      level: rule.level,
      kind: rule.kind,
      event: input.event,
      platform: input.platform,
      propertyId: input.propertyId ?? null,
      unitTypeId: input.unitTypeId ?? null,
      key,
      params: (input.params ?? {}) as Prisma.InputJsonValue,
      requestId: input.requestId ?? null,
      bookingId: input.bookingId ?? null,
      issueId: input.issueId ?? null,
      channexBookingId: input.channexBookingId ?? null,
      channexChannelId: input.channexChannelId ?? null,
      waStatus: rule.level === "ops" ? "none" : "off",
    },
  });
  await deliver(created.id, false, now).catch((e) => console.error("[alerts] could not send", e));
  return created.id;
}

// ---------------------------------------------------------------------------
// Telling the team: WhatsApp and email, in each person's language.

function langOf(b: { signupLang: string | null }): AlertLang {
  return b.signupLang === "en" ? "en" : "ar";
}

function alertUrl(id: string): string {
  return `${brokerAppUrl()}/alerts?open=${encodeURIComponent(id)}`;
}

export async function deliver(alertId: string, reminder: boolean, now = new Date()): Promise<void> {
  const a = await prisma.alert.findUnique({ where: { id: alertId }, include: { broker: { select: { id: true, companyName: true, signupLang: true, planId: true, propertyKind: true, paidUntil: true } } } });
  if (!a || a.level === "ops" || a.status !== "open") return;

  // Several properties with the same problem within a few minutes: one
  // message. The later alerts still show on the page.
  if (!reminder) {
    const sibling = await prisma.alert.findFirst({
      where: {
        brokerId: a.brokerId,
        kind: a.kind,
        platform: a.platform,
        id: { not: a.id },
        createdAt: { gte: new Date(now.getTime() - GROUP_WINDOW_MS) },
        sentTo: { isEmpty: false },
        status: "open",
      },
      orderBy: { createdAt: "asc" },
    });
    if (sibling && sibling.propertyId !== a.propertyId) {
      await prisma.alert.update({ where: { id: a.id }, data: { sentTo: sibling.sentTo, emailSent: sibling.emailSent, waStatus: sibling.waStatus } });
      return;
    }
  }

  const team = await teamOf(a.brokerId);
  const list = recipients(team, a.level, a.kind, a.propertyId);
  const lang = langOf(a.broker);
  const props = await propertyNames([a.propertyId]);
  const prop = (a.propertyId && props.get(a.propertyId)) || a.broker.companyName;
  const settings = await getSiteSettings().catch(() => null);
  const support = settings ? whatsappDisplay(settings) : "";
  // WhatsApp alerts are a plan module (design v105): without it, email only.
  const waAllowed = settings ? whatsAppAllowed(accountModules(settings, a.broker, now), a.broker.paidUntil, now) : false;
  if (!waAllowed) await resetWhatsAppSwitches(a.brokerId);
  const request = a.requestId ? await prisma.bookingRequest.findUnique({ where: { id: a.requestId }, select: { expiresAt: true } }) : null;
  const link = alertUrl(a.id);

  let emailSent = a.emailSent;
  let waStatus = reminder ? a.waStatus : "off";
  let waMessageId = a.waMessageId;
  const sentTo: string[] = [];
  for (const d of list) {
    const t = ALERT_DICTS[lang];
    const txt = alertText(lang, { kind: a.kind, event: a.event, platform: a.platform, params: readParams(a.params), expiresAt: request?.expiresAt ?? null }, { platformName: platformName(a.platform), seesMoney: d.member.seesMoney, now });
    let delivered = false;
    if (d.email) {
      const subjectT = reminder ? t.mReminderSubject : a.level === "urgent" ? t.mUrgentSubject : a.level === "important" ? t.mImportantSubject : t.mInfoSubject;
      const why = d.member.kind === "owner" ? t.mWhyOwner : fill(t.mWhyTeam, { c: a.broker.companyName });
      const foot = [support ? fill(t.mHelp, { wa: `<span dir="ltr">${esc(support)}</span>` }) : "", esc(why), esc(a.level === "urgent" ? t.mLocked : t.mChange)].filter(Boolean).join(" ");
      const html = layout(
        lang,
        h1(reminder ? fill(t.mReminderT, { t: txt.t }) : txt.t) +
          para(esc(fill(t.mHi, { n: d.member.name.split(/\s+/)[0] || d.member.name }))) +
          para(`${esc(txt.d)}${prop ? ` <span style="color:#6B7280">(${esc(prop)})</span>` : ""}`) +
          (txt.risk ? para(`<strong style="color:#991B1B">${esc(fill(t.mRisk, { r: txt.risk }))}</strong>`) : "") +
          (reminder ? para(esc(t.mReminderBody)) : "") +
          button(link, a.level === "info" ? t.mOpen : t.mFix) +
          `<p style="margin:0;font-size:13px;line-height:1.7;color:#6B7280">${foot}</p>`,
      );
      const text = [txt.t, txt.d, txt.risk ? fill(t.mRisk, { r: txt.risk }) : "", link].filter(Boolean).join("\n\n");
      try {
        await sendEmail({ to: d.member.email, subject: fill(subjectT, { t: txt.t, prop }).slice(0, 160), html, text, from: ALERTS_FROM() });
        emailSent = true;
        delivered = true;
      } catch {
        // WhatsApp may still reach them; Ops sees what failed.
      }
    }
    if (d.wa && waAllowed) {
      const r = await sendTemplate({
        to: d.member.mobile,
        template: reminder ? TEMPLATES.reminder : TEMPLATES.alert,
        lang,
        lines: reminder
          ? [fill(t.mReminderT, { t: txt.t }), fill(t.mReminderLine, { prop }), t.mReminderBody]
          : [txt.t, fill(t.mProperty, { prop }), [txt.d, txt.risk].filter(Boolean).join(" ")],
        alertId: a.id,
      });
      // The first person on the list (the owner) decides what Ops sees.
      if (!sentTo.length || waStatus === "off") {
        if (r.status === "sent") {
          waStatus = reminder ? nextWaStatus(waStatus, "sent") : "sent";
          waMessageId = r.id;
        } else waStatus = r.status;
      }
      if (r.status === "sent") delivered = true;
      if (r.status === "failed") console.error(`[alerts] WhatsApp failed for alert ${a.id}: ${r.error}`);
    }
    if (delivered || d.email) sentTo.push(d.member.name);
  }
  await prisma.alert.update({
    where: { id: a.id },
    data: reminder
      ? { reminderAt: now, waStatus, ...(waMessageId ? { waMessageId } : {}), emailSent }
      : { sentTo, emailSent, waStatus, waMessageId },
  });
}

// WhatsApp status from Meta's webhook.
export async function waStatusUpdate(messageId: string, status: string): Promise<void> {
  const a = await prisma.alert.findFirst({ where: { waMessageId: messageId }, select: { id: true, waStatus: true } });
  if (!a) return;
  const next = nextWaStatus(a.waStatus, status);
  if (next !== a.waStatus) await prisma.alert.update({ where: { id: a.id }, data: { waStatus: next } });
}

// ---------------------------------------------------------------------------
// From the partner's webhook (app/api/channex/webhook). Runs after the
// existing handling, so bookings and requests are already saved.

async function whoFor(payload: Record<string, unknown>, channexPropertyId: string | null) {
  const channelId = typeof payload.channel_id === "string" ? payload.channel_id : null;
  const acc = channelId ? await prisma.channelAccount.findFirst({ where: { channexChannelId: channelId } }) : null;
  const conn = channelId ? await prisma.channelConnection.findFirst({ where: { channexChannelId: channelId } }) : null;
  const prop = channexPropertyId ? await prisma.property.findFirst({ where: { channexId: channexPropertyId }, select: { brokerId: true, id: true } }) : null;
  const brokerId = acc?.brokerId ?? conn?.brokerId ?? prop?.brokerId ?? null;
  return {
    brokerId,
    platform: acc?.platform ?? conn?.platform ?? (typeof payload.ota_name === "string" ? (platformFromName(payload.ota_name) ?? "") : ""),
    propertyId: conn?.propertyId ?? prop?.id ?? null,
    channelId,
  };
}

function platformFromName(name: string): string | null {
  const n = name.toLowerCase();
  if (n.includes("airbnb")) return "abb";
  if (n.includes("booking")) return "bdc";
  if (n.includes("hostelworld")) return "hw";
  if (n.includes("expedia")) return "exp";
  return null;
}

const str = (v: unknown, max = 300) => (typeof v === "string" ? v.slice(0, max) : typeof v === "number" ? String(v) : "");

export async function alertFromWebhook(event: string, payload: Record<string, unknown>, channexPropertyId: string | null, rev: { id: string; bookingId: string; status: string; guest: string; arrival: string; departure: string; otaName: string; code: string; details: { total: number; currency: string; adults: number; children: number } } | null): Promise<void> {
  if ((event === "booking" || event === "booking_unmapped_room" || event === "booking_unmapped_rate") && rev) {
    const b = await prisma.channelBooking.findUnique({ where: { channexBookingId: rev.bookingId }, select: { id: true, brokerId: true, propertyId: true, platform: true, unitTypeId: true } });
    if (!b) return;
    const params = { guest: rev.guest, from: rev.arrival, to: rev.departure, amount: rev.details.total, currency: rev.details.currency, adults: rev.details.adults, children: rev.details.children, code: rev.code };
    // A booking for a room that isn't linked: urgent, whatever the event.
    if (!b.unitTypeId) {
      if (rev.status === "cancelled") return;
      const issue = await prisma.channelIssue.findFirst({
        where: { brokerId: b.brokerId, kind: "unlinked", dismissedAt: null, data: { path: ["bookingId"], equals: rev.bookingId } },
        orderBy: { createdAt: "desc" },
      });
      await raiseAlert({
        brokerId: b.brokerId,
        event: event === "booking_unmapped_rate" ? event : "booking_unmapped_room",
        platform: b.platform,
        propertyId: b.propertyId,
        bookingId: b.id,
        issueId: issue?.id ?? null,
        channexBookingId: rev.bookingId,
        ref: rev.bookingId,
        params: { ...params, room: str(payload.room_type_name ?? payload.ota_room_name, 120) },
      });
      return;
    }
    if (event !== "booking") return;
    await raiseAlert({
      brokerId: b.brokerId,
      event: rev.status === "cancelled" ? "booking_cancellation" : rev.status === "modified" ? "booking_modification" : "booking_new",
      platform: b.platform,
      propertyId: b.propertyId,
      bookingId: b.id,
      channexBookingId: rev.bookingId,
      ref: `${rev.bookingId}:${rev.id}`,
      params,
    });
    return;
  }
  if (event === "reservation_request" || event === "alteration_request" || event === "inquiry") {
    const p = channexPropertyId ? await prisma.property.findFirst({ where: { channexId: channexPropertyId }, select: { brokerId: true } }) : null;
    if (p) await requestAlerts(p.brokerId);
    return;
  }
  if (event === "accepted_reservation" || event === "declined_reservation") {
    const p = channexPropertyId ? await prisma.property.findFirst({ where: { channexId: channexPropertyId }, select: { brokerId: true } }) : null;
    if (p) await reconcile(p.brokerId);
    return;
  }
  const rule = ruleFor(event);
  if (!rule) return;
  const who = await whoFor(payload, channexPropertyId);
  if (!who.brokerId) return;
  if (rule.kind === "missed") {
    const bookingId = str(payload.booking_id, 80) || null;
    await raiseAlert({
      brokerId: who.brokerId,
      event,
      platform: who.platform,
      propertyId: who.propertyId,
      channexBookingId: bookingId,
      ref: bookingId ?? str(payload.revision_id, 80),
      params: { code: str(payload.ota_reservation_code ?? payload.unique_id ?? bookingId ?? "", 80) },
    });
    return;
  }
  const listing = rule.kind === "listing" ? str(payload.listing_name ?? payload.title ?? "", 120) : "";
  await raiseAlert({
    brokerId: who.brokerId,
    event,
    platform: who.platform,
    propertyId: who.propertyId,
    channexChannelId: who.channelId,
    ref: rule.kind === "listing" ? str(payload.listing_id, 80) : rule.kind === "price" ? str(payload.date, 10) : null,
    params: {
      msg: cx.channexMessage(payload).slice(0, 300),
      date: typeof payload.date === "string" ? payload.date.slice(0, 10) : "",
      room: listing,
    },
  });
}

// Open Airbnb requests and questions without an alert yet get one.
export async function requestAlerts(brokerId: string): Promise<void> {
  const open = await prisma.bookingRequest.findMany({ where: { brokerId, status: "open", expiresAt: { gt: new Date() } } });
  if (!open.length) return;
  const known = new Set((await prisma.alert.findMany({ where: { brokerId, requestId: { in: open.map((r) => r.id) } }, select: { requestId: true } })).map((a) => a.requestId));
  for (const r of open) {
    if (known.has(r.id)) continue;
    await raiseAlert({
      brokerId,
      event: r.kind === "inq" ? "inquiry" : r.kind === "alt" ? "alteration_request" : "reservation_request",
      platform: r.platform,
      propertyId: r.propertyId,
      requestId: r.id,
      bookingId: r.bookingId,
      ref: r.id,
      params: { guest: r.guestName, from: iso(r.arrival), to: iso(r.departure), adults: r.adults, children: r.children, amount: Number(r.total) || undefined, currency: r.currency, alt: r.kind === "alt" },
    });
  }
}

// ---------------------------------------------------------------------------
// Closing alerts once the problem is gone, the 30-minute reminder, and
// clearing fixed alerts after 90 days.

async function close(id: string, by: string, how: string, now = new Date()) {
  await prisma.alert.updateMany({ where: { id, status: "open" }, data: { status: "fixed", fixedAt: now, fixedBy: by, fixedHow: how } });
}

export async function reconcile(brokerId: string, now = new Date()): Promise<void> {
  const open = await prisma.alert.findMany({ where: { brokerId, status: "open" } });
  for (const a of open) {
    if (a.requestId) {
      const r = await prisma.bookingRequest.findUnique({ where: { id: a.requestId }, select: { status: true, answeredBy: true, expiresAt: true } });
      if (!r || r.status !== "open" || r.expiresAt <= now) {
        const how = r?.status === "accepted" || r?.status === "preapproved" || r?.status === "offered" ? "accepted" : r?.status === "declined" ? "declined" : "auto";
        await close(a.id, r?.answeredBy ?? "", how, now);
      }
    } else if (a.kind === "link" && a.bookingId) {
      const b = await prisma.channelBooking.findUnique({ where: { id: a.bookingId }, select: { unitTypeId: true, status: true } });
      const issue = a.issueId ? await prisma.channelIssue.findUnique({ where: { id: a.issueId }, select: { dismissedAt: true } }) : null;
      if (!b || b.unitTypeId || b.status === "cancelled" || issue?.dismissedAt) await close(a.id, "", "auto", now);
    } else if (a.kind === "reconnect" && a.platform) {
      // Account-level platforms (Airbnb) are reconnected from Channels.
      const acc = await prisma.channelAccount.findUnique({ where: { brokerId_platform: { brokerId, platform: a.platform } }, select: { state: true, updatedAt: true } });
      if (acc?.state === "CONNECTED" && acc.updatedAt > a.createdAt && a.platform === "abb") await close(a.id, "", "auto", now);
    }
  }
}

let lastSweep = 0;

// Reminders and clean-up. Runs from the scheduled job, the partner's
// webhook and page loads, at most once a minute per server.
export async function sweep(now = new Date(), force = false): Promise<{ reminders: number; removed: number }> {
  if (!force && now.getTime() - lastSweep < 60_000) return { reminders: 0, removed: 0 };
  lastSweep = now.getTime();
  // Calendar saves still queued after their hold go to Channex now.
  await sendOverdue().catch((e) => console.error("[ari-queue] overdue", e));
  const due = await prisma.alert.findMany({
    where: { level: "urgent", status: "open", reminderAt: null, createdAt: { lte: new Date(now.getTime() - 30 * 60_000) } },
    select: { id: true, brokerId: true, level: true, status: true, createdAt: true, reminderAt: true },
    take: 50,
  });
  let reminders = 0;
  for (const b of new Set(due.map((a) => a.brokerId))) await reconcile(b, now).catch(() => undefined);
  for (const a of due) {
    const fresh = await prisma.alert.findUnique({ where: { id: a.id }, select: { level: true, status: true, createdAt: true, reminderAt: true } });
    if (!fresh || !reminderDue(fresh, now)) continue;
    // Mark first, so two servers don't both send it.
    const claimed = await prisma.alert.updateMany({ where: { id: a.id, reminderAt: null }, data: { reminderAt: now } });
    if (!claimed.count) continue;
    await deliver(a.id, true, now).catch((e) => console.error("[alerts] reminder failed", e));
    reminders++;
  }
  const { count: removed } = await prisma.alert.deleteMany({ where: { status: "fixed", fixedAt: { lt: new Date(now.getTime() - KEEP_FIXED_DAYS * 86_400_000) } } });
  return { reminders, removed };
}

// ---------------------------------------------------------------------------
// The broker Alerts page

export type AlertCard = {
  id: string;
  level: "urgent" | "important" | "info";
  kind: string;
  platform: string;
  tile: { ini: string; color: string; name: string };
  property: string;
  when: string;
  t: string;
  d: string;
  risk: string;
  fix: string;
  // What the fix button does.
  action: "reconnect" | "request" | "link" | "retry" | "href" | "external" | "none";
  href: string;
  canFix: boolean;
  canDone: boolean;
  doneLbl: string;
  reminded: boolean;
  sent: string;
  // Link dialog: the units of the booking's property.
  units: { id: string; name: string }[];
  room: string;
  // Request dialog.
  alt: boolean;
};

export type FixedCard = { id: string; level: string; t: string; property: string; by: string; tile: { ini: string; color: string; name: string } };

export type AlertsData = {
  open: AlertCard[];
  fixed: FixedCard[];
  counts: { urgent: number; important: number; info: number };
  badge: number;
};

function viewerOf(current: { user: { id: string; name: string }; access: { areas: Record<string, string>; propertyIds: string[] | null; seesMoney: boolean } }): Viewer {
  return { id: current.user.id, name: current.user.name, areas: current.access.areas, propertyIds: current.access.propertyIds, seesMoney: current.access.seesMoney };
}

function visible(v: Viewer, a: { level: string; kind: string; propertyId: string | null }): boolean {
  return a.level !== "ops" && canSee(v, a.kind, a.propertyId);
}

function hrefFor(a: { kind: string; bookingId: string | null; params: AlertParams }): { action: AlertCard["action"]; href: string } {
  switch (a.kind) {
    case "price":
      return { action: "href", href: "/broker/calendar" };
    case "inquiry":
      return { action: "external", href: "https://www.airbnb.com/hosting/inbox" };
    case "booking":
    case "cancel":
      return { action: "href", href: a.bookingId ? `/broker/bookings?open=${encodeURIComponent(a.bookingId)}` : "/broker/bookings" };
    case "listing":
    case "warning":
      return { action: "href", href: "/broker/channels" };
    case "review":
      return { action: "href", href: "/broker/reviews" };
    case "guestrev":
      return { action: "href", href: "/broker/reviews?tab=guests" };
    default:
      return { action: "none", href: "" };
  }
}

export async function loadAlerts(current: Parameters<typeof viewerOf>[0] & { broker: { id: string } }, lang: AlertLang, now = new Date()): Promise<AlertsData> {
  const brokerId = current.broker.id;
  await reconcile(brokerId, now).catch(() => undefined);
  void sweep(now).catch(() => undefined);
  const t = ALERT_DICTS[lang];
  const v = viewerOf(current);
  const rows = await prisma.alert.findMany({
    where: { brokerId, level: { not: "ops" }, OR: [{ status: "open" }, { status: "fixed", fixedAt: { gte: new Date(now.getTime() - KEEP_FIXED_DAYS * 86_400_000) } }] },
    orderBy: { createdAt: "desc" },
    take: 400,
  });
  const mine = rows.filter((a) => visible(v, a));
  const props = await propertyNames(mine.map((a) => a.propertyId));
  const requests = await prisma.bookingRequest.findMany({ where: { id: { in: mine.map((a) => a.requestId).filter((x): x is string => Boolean(x)) } }, select: { id: true, expiresAt: true } });
  const expires = new Map(requests.map((r) => [r.id, r.expiresAt]));
  const linkProps = [...new Set(mine.filter((a) => a.kind === "link" && a.status === "open" && a.propertyId).map((a) => a.propertyId!))];
  const units = linkProps.length ? await prisma.unitType.findMany({ where: { propertyId: { in: linkProps } }, select: { id: true, name: true, propertyId: true }, orderBy: { createdAt: "asc" } }) : [];

  const open = ownerOrder(mine.filter((a) => a.status === "open")).map((a): AlertCard => {
    const params = readParams(a.params);
    const txt = alertText(lang, { kind: a.kind, event: a.event, platform: a.platform, params, expiresAt: a.requestId ? (expires.get(a.requestId) ?? null) : null }, { platformName: platformName(a.platform), seesMoney: v.seesMoney, now });
    const nav = hrefFor({ kind: a.kind, bookingId: a.bookingId, params });
    const action: AlertCard["action"] =
      a.kind === "reconnect" ? (a.platform === "abb" ? "href" : "reconnect") : a.kind === "request" ? "request" : a.kind === "link" ? "link" : a.kind === "retry" ? "retry" : nav.action;
    const href = a.kind === "reconnect" && a.platform === "abb" ? "/broker/channels" : nav.href;
    return {
      id: a.id,
      level: a.level as AlertCard["level"],
      kind: a.kind,
      platform: a.platform,
      tile: tileOf(a.platform),
      property: (a.propertyId && props.get(a.propertyId)) || "",
      when: agoText(t, a.createdAt, now),
      t: txt.t,
      d: txt.d,
      risk: txt.risk,
      fix: txt.fix,
      action,
      href,
      canFix: canFix(v, a.kind, a.propertyId),
      canDone: canMarkDone(a.level, a.kind) && canFix(v, a.kind, a.propertyId),
      doneLbl: a.level === "info" ? t.gotIt : t.markFixed,
      reminded: Boolean(a.reminderAt),
      sent: sentText(t, a),
      units: a.kind === "link" ? units.filter((u) => u.propertyId === a.propertyId).map((u) => ({ id: u.id, name: u.name })) : [],
      room: params.room ?? "",
      alt: Boolean(params.alt),
    };
  });
  const fixed = mine
    .filter((a) => a.status === "fixed")
    .sort((x, y) => (y.fixedAt?.getTime() ?? 0) - (x.fixedAt?.getTime() ?? 0))
    .slice(0, 100)
    .map((a): FixedCard => {
      const txt = alertText(lang, { kind: a.kind, event: a.event, platform: a.platform, params: readParams(a.params) }, { platformName: platformName(a.platform), seesMoney: v.seesMoney, now });
      return {
        id: a.id,
        level: a.level,
        t: `${platformName(a.platform)}: ${txt.t}`,
        property: (a.propertyId && props.get(a.propertyId)) || "",
        by: fixedText(t, a.fixedHow, a.fixedBy, agoText(t, a.fixedAt ?? a.updatedAt, now)),
        tile: tileOf(a.platform),
      };
    });
  const openRows = mine.filter((a) => a.status === "open");
  return {
    open,
    fixed,
    counts: {
      urgent: openRows.filter((a) => a.level === "urgent").length,
      important: openRows.filter((a) => a.level === "important").length,
      info: openRows.filter((a) => a.level === "info").length,
    },
    badge: ownerBadge(openRows),
  };
}

// The red count next to Alerts in the owner menu.
export async function alertsBadge(current: Parameters<typeof viewerOf>[0] & { broker: { id: string } }): Promise<number> {
  void sweep().catch(() => undefined);
  const v = viewerOf(current);
  const rows = await prisma.alert.findMany({ where: { brokerId: current.broker.id, status: "open", level: { in: ["urgent", "important"] } }, select: { level: true, kind: true, propertyId: true } });
  return ownerBadge(rows.filter((a) => visible(v, a)));
}

// Home: the "Needs attention" card and the red sync status per platform.
export type HomeAttention = {
  items: { id: string; tile: { ini: string; color: string; name: string }; t: string; sub: string; fix: string }[];
  title: string;
  all: string;
  none: string;
  // Platform name -> what's wrong, for the red sync status.
  problems: Record<string, string>;
};

export async function homeAttention(current: Parameters<typeof viewerOf>[0] & { broker: { id: string } }, lang: AlertLang, now = new Date()): Promise<HomeAttention> {
  const t = ALERT_DICTS[lang];
  const v = viewerOf(current);
  await reconcile(current.broker.id, now).catch(() => undefined);
  const rows = (await prisma.alert.findMany({ where: { brokerId: current.broker.id, status: "open", level: "urgent" }, orderBy: { createdAt: "desc" } })).filter((a) => visible(v, a));
  const props = await propertyNames(rows.map((a) => a.propertyId));
  const requests = await prisma.bookingRequest.findMany({ where: { id: { in: rows.map((a) => a.requestId).filter((x): x is string => Boolean(x)) } }, select: { id: true, expiresAt: true } });
  const expires = new Map(requests.map((r) => [r.id, r.expiresAt]));
  const items = rows.map((a) => {
    const txt = alertText(lang, { kind: a.kind, event: a.event, platform: a.platform, params: readParams(a.params), expiresAt: a.requestId ? (expires.get(a.requestId) ?? null) : null }, { platformName: platformName(a.platform), seesMoney: v.seesMoney, now });
    const prop = (a.propertyId && props.get(a.propertyId)) || "";
    return { id: a.id, tile: tileOf(a.platform), t: txt.t, sub: [prop, txt.risk || txt.d].filter(Boolean).join(" · "), fix: txt.fix };
  });
  // Sync status turns red per platform.
  const problems: Record<string, string> = {};
  for (const p of new Set(rows.map((a) => a.platform).filter(Boolean))) {
    const conn = rows.filter((a) => a.platform === p && a.kind === "reconnect");
    const other = rows.filter((a) => a.platform === p && (a.kind === "retry" || a.kind === "listing"));
    // Keyed by the platform's name, as Home's sync tiles are.
    if (conn.length) problems[platformName(p)] = syncProblemText(t, "conn", new Set(conn.map((a) => a.propertyId ?? a.id)).size || 1);
    else if (other.length) problems[platformName(p)] = syncProblemText(t, "listing", other.length);
  }
  return { items, title: items.length === 1 ? t.homeAttTitle1 : fill(t.homeAttTitle, { n: num(items.length) }), all: t.homeAll, none: t.homeNone, problems };
}

// ---------------------------------------------------------------------------
// Broker fixes. Each one checks the person may fix this alert.

export type FixResult = { ok: true; toast: string } | { ok: false; toast: string; still?: boolean };

async function ownAlert(current: Parameters<typeof viewerOf>[0] & { broker: { id: string } }, id: unknown) {
  if (typeof id !== "string" || id.length > 40) return null;
  const a = await prisma.alert.findFirst({ where: { id, brokerId: current.broker.id, level: { not: "ops" } } });
  if (!a) return null;
  const v = viewerOf(current);
  return { a, may: canFix(v, a.kind, a.propertyId), see: visible(v, a) };
}

export async function markDone(current: Parameters<typeof ownAlert>[0], id: unknown, lang: AlertLang): Promise<FixResult> {
  const t = ALERT_DICTS[lang];
  const o = await ownAlert(current, id);
  if (!o || !o.see) return { ok: false, toast: t.tFailed };
  if (!o.may || !canMarkDone(o.a.level, o.a.kind)) return { ok: false, toast: t.tNoRole };
  if (o.a.status !== "open") return { ok: true, toast: t.tGone };
  await close(o.a.id, current.user.name, o.a.level === "info" ? "seen" : "fixed");
  return { ok: true, toast: o.a.level === "info" ? t.tSeen : t.tFixed };
}

// Send again: the platform's links start again (which sends all prices and
// dates), and saved calendar changes that failed go again.
export async function sendAgain(current: Parameters<typeof ownAlert>[0], id: unknown, lang: AlertLang): Promise<FixResult> {
  const t = ALERT_DICTS[lang];
  const o = await ownAlert(current, id);
  if (!o || !o.see) return { ok: false, toast: t.tFailed };
  if (!o.may || o.a.kind !== "retry") return { ok: false, toast: t.tNoRole };
  if (o.a.status !== "open") return { ok: true, toast: t.tGone };
  const p = platformName(o.a.platform);
  const brokerId = current.broker.id;
  const links = await prisma.channelLink.findMany({
    where: {
      platform: o.a.platform,
      OR: [{ syncOn: true }, { status: "failed" }],
      unitType: { property: { brokerId, ...(o.a.propertyId ? { id: o.a.propertyId } : {}) } },
    },
    select: { id: true },
  });
  let ok = true;
  for (const l of links) {
    const out = await startLink(brokerId, l.id).catch(() => null);
    if (!out?.ok) ok = false;
  }
  const left = await retryFailed(brokerId).catch(() => 1);
  if (left > 0) ok = false;
  if (!channexConfigured()) ok = false;
  if (!ok) return { ok: false, toast: fill(t.tSendFailed, { p }) };
  await close(o.a.id, current.user.name, "sent");
  return { ok: true, toast: fill(t.tSent, { p }) };
}

// Check connection (Booking.com and other property-level platforms): asks
// the partner whether the channel is on again.
export async function checkConnection(current: Parameters<typeof ownAlert>[0], id: unknown, lang: AlertLang): Promise<FixResult> {
  const t = ALERT_DICTS[lang];
  const o = await ownAlert(current, id);
  if (!o || !o.see) return { ok: false, toast: t.tFailed };
  if (!o.may || o.a.kind !== "reconnect") return { ok: false, toast: t.tNoRole };
  if (o.a.status !== "open") return { ok: true, toast: t.tGone };
  const brokerId = current.broker.id;
  const p = platformName(o.a.platform);
  let channelId = o.a.channexChannelId;
  if (!channelId && o.a.propertyId) channelId = (await prisma.channelConnection.findUnique({ where: { platform_propertyId: { platform: o.a.platform, propertyId: o.a.propertyId } } }))?.channexChannelId ?? null;
  if (!channelId) channelId = (await prisma.channelAccount.findUnique({ where: { brokerId_platform: { brokerId, platform: o.a.platform } } }))?.channexChannelId ?? null;
  if (!channelId || !channexConfigured()) return { ok: false, toast: t.stillOff, still: true };
  const info = await cx.channelInfo(channelId).catch(() => null);
  if (!info?.active) return { ok: false, toast: t.stillOff, still: true };
  // On again: the account is back to normal and the links that stopped
  // start again, which sends 500 days of prices and dates.
  await prisma.channelAccount.updateMany({ where: { brokerId, platform: o.a.platform, state: "ATTENTION" }, data: { state: "CONNECTED" } });
  const links = await prisma.channelLink.findMany({
    where: { platform: o.a.platform, OR: [{ syncOn: true }, { status: "failed" }], unitType: { property: { brokerId, ...(o.a.propertyId ? { id: o.a.propertyId } : {}) } } },
    select: { id: true },
  });
  for (const l of links) await startLink(brokerId, l.id).catch(() => null);
  await close(o.a.id, current.user.name, "fixed");
  return { ok: true, toast: fill(t.tReconnected, { p }) };
}

// Accept or decline an Airbnb request (or change request).
export async function answer(current: Parameters<typeof ownAlert>[0], id: unknown, accept: boolean, lang: AlertLang): Promise<FixResult> {
  const t = ALERT_DICTS[lang];
  const o = await ownAlert(current, id);
  if (!o || !o.see) return { ok: false, toast: t.tFailed };
  if (!o.may || o.a.kind !== "request" || !o.a.requestId) return { ok: false, toast: t.tNoRole };
  if (o.a.status !== "open") return { ok: true, toast: t.tGone };
  const r = await prisma.bookingRequest.findFirst({ where: { id: o.a.requestId, brokerId: current.broker.id }, select: { kind: true } });
  if (!r) return { ok: false, toast: t.tExpired };
  const res = await answerRequest(
    current.broker.id,
    current.user.name,
    o.a.requestId,
    accept ? { kind: "accept" } : r.kind === "alt" ? { kind: "declineChange" } : { kind: "decline", reason: "other" },
  );
  if (!res.ok) {
    if (res.error === "notFound") {
      await reconcile(current.broker.id);
      return { ok: false, toast: t.tExpired };
    }
    if (res.error === "clash") return { ok: false, toast: fill(t.tClash, { g: res.guest ?? "" }) };
    return { ok: false, toast: t.tPlatform };
  }
  await close(o.a.id, current.user.name, accept ? "accepted" : "declined");
  return { ok: true, toast: accept ? t.tAccepted : t.tDeclined };
}

// Link the room: the booking goes on the chosen unit, its nights close on
// every platform, and the "booking for a room that isn't linked" notice on
// Channels is cleared.
export async function linkRoom(current: Parameters<typeof ownAlert>[0], id: unknown, unitTypeId: unknown, lang: AlertLang): Promise<FixResult & { field?: string }> {
  const t = ALERT_DICTS[lang];
  const o = await ownAlert(current, id);
  if (!o || !o.see) return { ok: false, toast: t.tFailed };
  if (!o.may || o.a.kind !== "link" || !o.a.bookingId) return { ok: false, toast: t.tNoRole };
  if (o.a.status !== "open") return { ok: true, toast: t.tGone };
  if (typeof unitTypeId !== "string" || !unitTypeId) return { ok: false, toast: t.chooseUnit, field: t.chooseUnit };
  const b = await prisma.channelBooking.findFirst({ where: { id: o.a.bookingId, brokerId: current.broker.id } });
  if (!b) return { ok: false, toast: t.tFailed };
  const unit = await prisma.unitType.findFirst({ where: { id: unitTypeId, property: { brokerId: current.broker.id }, ...(b.propertyId ? { propertyId: b.propertyId } : {}) }, select: { id: true, propertyId: true } });
  if (!unit) return { ok: false, toast: t.chooseUnit, field: t.chooseUnit };
  const scope = current.access.propertyIds;
  if (scope !== null && !scope.includes(unit.propertyId)) return { ok: false, toast: t.tNoRole };
  await prisma.channelBooking.update({ where: { id: b.id }, data: { unitTypeId: unit.id, propertyId: unit.propertyId } });
  if (o.a.issueId) await prisma.channelIssue.updateMany({ where: { id: o.a.issueId, brokerId: current.broker.id }, data: { dismissedAt: new Date() } });
  else if (b.channexBookingId) {
    await prisma.channelIssue.updateMany({ where: { brokerId: current.broker.id, kind: "unlinked", dismissedAt: null, data: { path: ["bookingId"], equals: b.channexBookingId } }, data: { dismissedAt: new Date() } });
  }
  await pushNights(unit.propertyId, iso(b.arrival), iso(b.departure));
  await close(o.a.id, current.user.name, "linked");
  return { ok: true, toast: t.tLinked };
}

// Whether this account's plan (or a paid extra) includes WhatsApp alerts.
type WaBroker = { id: string; planId: string | null; propertyKind: string | null; paidUntil: Date | null };

export async function waAllowedFor(broker: WaBroker, now = new Date()): Promise<boolean> {
  const settings = await getSiteSettings().catch(() => null);
  return settings ? whatsAppAllowed(accountModules(settings, broker, now), broker.paidUntil, now) : false;
}

// Downgrade rule (v109): an account without WhatsApp has every WhatsApp
// switch turned off for everyone on its team, so nothing comes back on by
// itself after an upgrade.
export async function resetWhatsAppSwitches(brokerId: string): Promise<void> {
  const users = await prisma.brokerUser.findMany({ where: { brokerId }, select: { id: true, alertPrefs: true } });
  for (const u of users) {
    const off = withWhatsAppOff(u.alertPrefs);
    if (off) await prisma.brokerUser.update({ where: { id: u.id }, data: { alertPrefs: off } });
  }
}

// Is WhatsApp in the plan? When it isn't, the switches are reset on the way.
export async function waAllowedOrReset(broker: WaBroker, now = new Date()): Promise<boolean> {
  const ok = await waAllowedFor(broker, now);
  if (!ok) await resetWhatsAppSwitches(broker.id);
  return ok;
}

// My profile › Alerts.
export async function savePrefs(userId: string, key: unknown, on: unknown): Promise<boolean> {
  if (!(SWITCHABLE_KEYS as readonly string[]).includes(key as string) || typeof on !== "boolean") return false;
  const u = await prisma.brokerUser.findUnique({
    where: { id: userId },
    select: { alertPrefs: true, broker: { select: { id: true, planId: true, propertyKind: true, paidUntil: true } } },
  });
  if (!u) return false;
  // WhatsApp can only be switched on when the plan includes it.
  if (on && !(await waAllowedOrReset(u.broker))) return false;
  const prefs = { ...readPrefs(u.alertPrefs), [key as string]: on };
  await prisma.brokerUser.update({ where: { id: userId }, data: { alertPrefs: prefs } });
  return true;
}

// ---------------------------------------------------------------------------
// Ops › Alerts

export type OpsCard = {
  id: string;
  level: string;
  kind: string;
  account: string;
  owner: string;
  property: string;
  tile: { ini: string; color: string; name: string };
  t: string;
  d: string;
  open: string;
  overThirty: boolean;
  wa: string;
  waStatus: string;
  showWa: boolean;
  email: string;
  showEmail: boolean;
  reminded: boolean;
  who: string;
  mine: boolean;
  late: boolean;
  notes: string[];
  waHref: string;
  telHref: string;
  createdAt: string;
};

export type OpsData = {
  open: OpsCard[];
  fixed: { id: string; t: string; by: string }[];
  stats: { urgent: number; late: number; failed: number; ops: number };
};

export async function loadOpsAlerts(me: { id: string }, lang: AlertLang, now = new Date()): Promise<OpsData> {
  void sweep(now).catch(() => undefined);
  const t = ALERT_DICTS[lang];
  const rows: AlertRow[] = await prisma.alert.findMany({
    where: { status: "open", opsClosedAt: null, level: { in: ["urgent", "important", "ops"] } },
    include: { notes: { orderBy: { createdAt: "asc" } } },
    orderBy: { createdAt: "asc" },
    take: 500,
  });
  const brokerIds = [...new Set(rows.map((a) => a.brokerId))];
  const brokers = await prisma.broker.findMany({ where: { id: { in: brokerIds } }, select: { id: true, companyName: true, users: { where: { role: { kind: "owner" } }, select: { name: true, mobile: true }, take: 1 } } });
  const brokerOf = new Map(brokers.map((b) => [b.id, b]));
  const props = await propertyNames(rows.map((a) => a.propertyId));
  const open = opsOrder(rows).map((a): OpsCard => {
    const b = brokerOf.get(a.brokerId);
    const owner = b?.users[0];
    const txt = alertText(lang, { kind: a.kind, event: a.event, platform: a.platform, params: readParams(a.params) }, { platformName: platformName(a.platform), seesMoney: true, now });
    const wa = a.level === "important" && a.waStatus === "off" ? "" : waText(t, a.level === "ops" ? "none" : a.waStatus);
    return {
      id: a.id,
      level: a.level,
      kind: a.kind,
      account: b?.companyName ?? "",
      owner: owner?.name ?? "",
      property: (a.propertyId && props.get(a.propertyId)) || "",
      tile: tileOf(a.platform),
      t: txt.t,
      d: txt.d,
      open: fill(t.openFor, { d: durText(t, now.getTime() - a.createdAt.getTime()) }),
      overThirty: overThirty(a, now),
      wa,
      waStatus: a.level === "ops" ? "none" : a.waStatus,
      showWa: Boolean(wa),
      email: a.emailSent ? t.emailSent : t.emailNotSent,
      showEmail: a.level !== "ops",
      reminded: Boolean(a.reminderAt),
      who: a.opsOwnerName ? fill(t.onIt, { n: a.opsOwnerName }) : t.noOne,
      mine: a.opsOwnerId === me.id,
      late: opsLate(a, now),
      notes: a.notes.map((n) => `${n.byName}: ${n.text}`),
      waHref: owner?.mobile ? waLink(owner.mobile) : "",
      telHref: owner?.mobile ? telLink(owner.mobile) : "",
      createdAt: a.createdAt.toISOString(),
    };
  });
  const closed = await prisma.alert.findMany({
    where: { level: { in: ["urgent", "important", "ops"] }, OR: [{ status: "fixed" }, { opsClosedAt: { not: null } }], updatedAt: { gte: new Date(now.getTime() - 7 * 86_400_000) } },
    orderBy: { updatedAt: "desc" },
    take: 50,
  });
  const closedBrokers = await prisma.broker.findMany({ where: { id: { in: [...new Set(closed.map((a) => a.brokerId))] } }, select: { id: true, companyName: true } });
  const nameOf = new Map(closedBrokers.map((b) => [b.id, b.companyName]));
  const fixed = closed.map((a) => {
    const txt = alertText(lang, { kind: a.kind, event: a.event, platform: a.platform, params: readParams(a.params) }, { platformName: platformName(a.platform), seesMoney: true, now });
    const when = agoText(t, a.opsClosedAt ?? a.fixedAt ?? a.updatedAt, now);
    const by = a.opsClosedAt
      ? a.fixedHow === "received"
        ? fill(t.receivedBy, { n: a.opsClosedBy, t: when })
        : fill(t.handledBy, { n: a.opsClosedBy, t: `${when} · ${a.opsClosedNote}` })
      : a.fixedBy
        ? fill(t.ownerFixed, { t: when })
        : fill(t.fixedAuto, { t: when });
    return { id: a.id, t: `${nameOf.get(a.brokerId) ?? ""} · ${platformName(a.platform)}: ${txt.t}`, by };
  });
  return {
    open,
    fixed,
    stats: {
      urgent: rows.filter((a) => a.level === "urgent").length,
      late: rows.filter((a) => overThirty(a, now)).length,
      failed: rows.filter((a) => a.waStatus === "failed").length,
      ops: rows.filter((a) => a.level === "ops").length,
    },
  };
}

// The red count next to Alerts in the Ops menu: open Urgent and Ops-only.
export async function opsAlertsBadge(): Promise<number> {
  void sweep().catch(() => undefined);
  return prisma.alert.count({ where: { status: "open", opsClosedAt: null, level: { in: ["urgent", "ops"] } } });
}

export async function opsAssign(me: { id: string; name: string }, id: unknown): Promise<{ on: boolean; account: string } | null> {
  if (typeof id !== "string") return null;
  const a = await prisma.alert.findFirst({ where: { id, status: "open", opsClosedAt: null }, include: { broker: { select: { companyName: true } } } });
  if (!a) return null;
  if (a.opsOwnerId === me.id) {
    await prisma.alert.update({ where: { id }, data: { opsOwnerId: null, opsOwnerName: "" } });
    return { on: false, account: a.broker.companyName };
  }
  await prisma.alert.update({ where: { id }, data: { opsOwnerId: me.id, opsOwnerName: me.name } });
  return { on: true, account: a.broker.companyName };
}

export async function opsNote(me: { name: string }, id: unknown, text: string): Promise<boolean> {
  if (typeof id !== "string") return false;
  const a = await prisma.alert.findFirst({ where: { id }, select: { id: true } });
  if (!a) return false;
  await prisma.alertNote.create({ data: { alertId: id, byName: me.name, text } });
  return true;
}

// Closes it for the Ops team only; the owner's alert stays as it is.
export async function opsHandled(me: { name: string }, id: unknown, text: string): Promise<boolean> {
  if (typeof id !== "string") return false;
  const r = await prisma.alert.updateMany({ where: { id, opsClosedAt: null }, data: { opsClosedAt: new Date(), opsClosedBy: me.name, opsClosedNote: text } });
  if (r.count) await prisma.alertNote.create({ data: { alertId: id, byName: me.name, text } });
  return r.count > 0;
}

// Ops-only "booking not received within 30 minutes": pull the booking from
// the partner again and confirm it.
export async function opsReceiveAgain(me: { name: string }, id: unknown): Promise<boolean> {
  if (typeof id !== "string") return false;
  const a = await prisma.alert.findFirst({ where: { id, kind: "missed", status: "open" } });
  if (!a || !channexConfigured()) return false;
  let got = false;
  const props = await prisma.property.findMany({ where: { brokerId: a.brokerId, channexId: { not: null }, ...(a.propertyId ? { id: a.propertyId } : {}) }, select: { channexId: true } });
  for (const p of props.slice(0, 20)) {
    try {
      for (const rev of await cx.revisionFeed(p.channexId!)) {
        await ingestRevision(rev);
        await cx.ackRevision(rev.id);
        if (!a.channexBookingId || rev.bookingId === a.channexBookingId) got = true;
      }
    } catch {
      // Try the next property.
    }
  }
  if (!got && a.channexBookingId) {
    const known = await prisma.channelBooking.count({ where: { channexBookingId: a.channexBookingId } });
    if (known) got = true;
  }
  if (!got) return false;
  await prisma.alert.update({ where: { id }, data: { status: "fixed", fixedAt: new Date(), fixedBy: me.name, fixedHow: "received", opsClosedAt: new Date(), opsClosedBy: me.name } });
  await pullRequests(a.brokerId).catch(() => undefined);
  return true;
}

export { ALERTS_SENDER_DISPLAY };
export type { AlertDict };

// Closes a review's open alerts once the owner dealt with it (design v105):
// the guest review sent, or a reply posted.
export async function closeReviewAlerts(brokerId: string, kind: "review" | "guestrev", reviewId: string, by: string, how: string, now = new Date()): Promise<void> {
  await prisma.alert.updateMany({
    where: { brokerId, kind, status: "open", key: { endsWith: `:${reviewId}` } },
    data: { status: "fixed", fixedAt: now, fixedBy: by, fixedHow: how },
  });
}
