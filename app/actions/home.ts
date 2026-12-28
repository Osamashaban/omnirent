"use server";

// Changes made from the broker Home page (Claude Design App_Home, v94):
// hiding the checklist, confirming hostel bookings, booking the set-up call,
// going live and the optional test booking. Every action looks up the
// signed-in broker again and only touches that broker company's own data.

import { revalidatePath } from "next/cache";
import { may, notAllowed } from "@/lib/team-access";
import { getCurrentBroker } from "@/lib/broker-auth";
import { isFlag, isRowId } from "@/lib/action-args";
import { getLang } from "@/lib/lang";
import { calendarToday } from "@/lib/calendar-data";
import { isPlatformId } from "@/lib/channel-catalog";
import { checkCall } from "@/lib/home-rules";
import {
  bookCall,
  cancelTestBooking,
  confirmHostelBookings,
  createTestBooking,
  finishGoLive,
  goLivePlatform,
  loadHome,
  setChecklistHidden,
  startGoLive,
  type HomeData,
} from "@/lib/home-data";
import { requestCallback } from "@/lib/onboarding-data";
import { allows } from "@/lib/team-rules";

type Fail = { ok: false; error: "signedOut" | "failed" | "noRole" };
const signedOut: Fail = { ok: false, error: "signedOut" };
const failed: Fail = { ok: false, error: "failed" };

async function fresh(brokerId: string, name: string): Promise<HomeData> {
  revalidatePath("/broker");
  return loadHome(brokerId, name, await getLang());
}

export async function hideChecklist(hidden: unknown): Promise<{ ok: true; data: HomeData } | Fail> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  if (!may(current, "home")) return notAllowed;
  if (!isFlag(hidden)) return failed;
  await setChecklistHidden(current.broker.id, hidden);
  return { ok: true, data: await fresh(current.broker.id, current.user.name) };
}

export async function confirmBookings(): Promise<{ ok: true; data: HomeData } | Fail> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  if (!may(current, "home")) return notAllowed;
  await confirmHostelBookings(current.broker.id);
  return { ok: true, data: await fresh(current.broker.id, current.user.name) };
}

// "Call me back" on Choose your plan (v96): a note for Ops › Onboarding.
// A paused account (trial ended, Claude Design AccountPaused) can still ask
// to be called to pay, though its Home is view only while paused.
export async function askCallBack(): Promise<{ ok: true } | Fail> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  if (!may(current, "home") && !(current.paused && allows(current.roleAccess.areas, "home", "edit"))) return notAllowed;
  await requestCallback(current.broker.id, { id: current.user.id, name: current.user.name });
  return { ok: true };
}

export async function bookSetupCall(input: { day: unknown; time: unknown; lang: unknown }): Promise<{ ok: true } | Fail> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  if (!may(current, "home")) return notAllowed;
  const c = checkCall(input ?? {}, calendarToday());
  if (!c) return failed;
  await bookCall(current.broker.id, { id: current.user.id, name: current.user.name }, c);
  return { ok: true };
}

export async function goLive(): Promise<{ ok: true; platforms: string[] } | Fail> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  if (!may(current, "home")) return notAllowed;
  const r = await startGoLive(current.broker.id);
  return r.ok ? { ok: true, platforms: r.platforms } : failed;
}

export async function sendPlatform(platform: unknown): Promise<{ ok: true; accepted: boolean } | Fail> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  if (!may(current, "home")) return notAllowed;
  if (!isPlatformId(platform)) return failed;
  return { ok: true, accepted: await goLivePlatform(current.broker.id, platform) };
}

export async function finishLive(): Promise<{ ok: true; live: boolean; data: HomeData } | Fail> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  if (!may(current, "home")) return notAllowed;
  const live = await finishGoLive(current.broker.id);
  return { ok: true, live, data: await fresh(current.broker.id, current.user.name) };
}

export async function runTestBooking(): Promise<{ ok: true; id: string; platforms: string[]; accepted: boolean } | Fail> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  if (!may(current, "home")) return notAllowed;
  const made = await createTestBooking(current.broker.id, { name: current.user.name, mobile: current.user.mobile }, await getLang());
  return made ? { ok: true, ...made } : failed;
}

export async function endTestBooking(id: unknown): Promise<{ ok: true } | Fail> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  if (!may(current, "home")) return notAllowed;
  if (!isRowId(id)) return failed;
  return (await cancelTestBooking(current.broker.id, current.user.name, id)) ? { ok: true } : failed;
}
