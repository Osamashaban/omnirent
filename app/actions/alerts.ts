"use server";

// Changes made from Alerts (Claude Design App_Alerts and Ops_Alerts, v104).
// Broker actions look up the signed-in person again and check their role
// may fix that alert (a hidden button is never the only guard); Ops actions
// check the "alerts" module. Each answer carries the page's fresh data.

import { getCurrentBroker, type CurrentBroker } from "@/lib/broker-auth";
import { getCurrentUser } from "@/lib/auth";
import { canAccess, canAct } from "@/lib/access";
import { getLang } from "@/lib/lang";
import { ALERT_DICTS } from "@/lib/alert-i18n";
import { fill, noteOk } from "@/lib/alert-rules";
import {
  answer,
  checkConnection,
  linkRoom,
  loadAlerts,
  loadOpsAlerts,
  markDone,
  opsAssign,
  opsHandled,
  opsNote,
  opsReceiveAgain,
  savePrefs,
  sendAgain,
  type AlertsData,
  type FixResult,
  type OpsData,
} from "@/lib/alert-data";

type Fail = { ok: false; error: "signedOut" | "failed"; toast?: string };
const signedOut: Fail = { ok: false, error: "signedOut" };
type BrokerAnswer = { ok: boolean; toast: string; still?: boolean; field?: string; data?: AlertsData } | Fail;

async function withBroker(fn: (current: CurrentBroker, lang: "ar" | "en") => Promise<FixResult & { field?: string }>): Promise<BrokerAnswer> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  const lang = await getLang();
  const r = await fn(current, lang);
  return { ...r, data: await loadAlerts(current, lang) };
}

export async function reloadAlerts(): Promise<{ ok: true; data: AlertsData } | Fail> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  return { ok: true, data: await loadAlerts(current, await getLang()) };
}

export async function markAlertDone(id: unknown): Promise<BrokerAnswer> {
  return withBroker((c, l) => markDone(c, id, l));
}

export async function sendAlertAgain(id: unknown): Promise<BrokerAnswer> {
  return withBroker((c, l) => sendAgain(c, id, l));
}

export async function checkAlertConnection(id: unknown): Promise<BrokerAnswer> {
  return withBroker((c, l) => checkConnection(c, id, l));
}

export async function answerAlertRequest(id: unknown, accept: unknown): Promise<BrokerAnswer> {
  if (typeof accept !== "boolean") return { ok: false, error: "failed" };
  return withBroker((c, l) => answer(c, id, accept, l));
}

export async function linkAlertRoom(id: unknown, unitTypeId: unknown): Promise<BrokerAnswer> {
  return withBroker((c, l) => linkRoom(c, id, unitTypeId, l));
}

// My profile › Alerts: one switch at a time. Urgent can't be changed.
export async function saveAlertPref(key: unknown, on: unknown): Promise<{ ok: boolean; toast: string } | Fail> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  const t = ALERT_DICTS[await getLang()];
  const ok = await savePrefs(current.user.id, key, on);
  // Refused: not a WhatsApp switch, or the plan has no WhatsApp (v109).
  return { ok, toast: ok ? t.saved : t.waPaidToast };
}

// ---------------------------------------------------------------------------
// Ops › Alerts

type OpsAnswer = { ok: boolean; toast: string; field?: string; data?: OpsData } | Fail;

async function withOps(fn: (me: { id: string; name: string }, t: (typeof ALERT_DICTS)["en"]) => Promise<{ ok: boolean; toast: string; field?: string }>): Promise<OpsAnswer> {
  const me = await getCurrentUser();
  if (!me) return signedOut;
  if (!canAct(me.actKeys, "alerts")) return { ok: false, error: "failed", toast: "" };
  const lang = await getLang();
  const r = await fn(me, ALERT_DICTS[lang]);
  return { ...r, data: await loadOpsAlerts(me, lang) };
}

export async function reloadOpsAlerts(): Promise<{ ok: true; data: OpsData } | Fail> {
  const me = await getCurrentUser();
  if (!me || !canAccess(me.moduleKeys, "alerts")) return signedOut;
  return { ok: true, data: await loadOpsAlerts(me, await getLang()) };
}

export async function opsTakeAlert(id: unknown): Promise<OpsAnswer> {
  return withOps(async (me, t) => {
    const r = await opsAssign(me, id);
    if (!r) return { ok: false, toast: t.tFailed };
    return { ok: true, toast: r.on ? fill(t.tOnIt, { a: r.account }) : t.tNotOnIt };
  });
}

export async function opsAddNote(id: unknown, note: unknown): Promise<OpsAnswer> {
  return withOps(async (me, t) => {
    const text = noteOk(note);
    if (!text) return { ok: false, toast: t.writeNote, field: t.writeNote };
    return (await opsNote(me, id, text)) ? { ok: true, toast: t.tNote } : { ok: false, toast: t.tFailed };
  });
}

export async function opsMarkHandled(id: unknown, note: unknown): Promise<OpsAnswer> {
  return withOps(async (me, t) => {
    const text = noteOk(note);
    if (!text) return { ok: false, toast: t.sayWhat, field: t.sayWhat };
    return (await opsHandled(me, id, text)) ? { ok: true, toast: t.tHandled } : { ok: false, toast: t.tFailed };
  });
}

export async function opsReceiveBooking(id: unknown): Promise<OpsAnswer> {
  return withOps(async (me, t) => ((await opsReceiveAgain(me, id)) ? { ok: true, toast: t.tReceived } : { ok: false, toast: t.tNotReceived }));
}
