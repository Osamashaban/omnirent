"use server";

// The paused-account notices (Claude Design AccountPaused).

import { cookies } from "next/headers";
import { getCurrentBroker } from "@/lib/broker-auth";
import { PAID_SEEN_COOKIE } from "@/lib/pause-view";

// Hides "Payment received" once dismissed, on this browser.
export async function dismissPaidNotice(paymentId: unknown): Promise<void> {
  if (typeof paymentId !== "string" || paymentId.length > 40) return;
  if (!(await getCurrentBroker())) return;
  (await cookies()).set(PAID_SEEN_COOKIE, paymentId, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 60 * 60 * 24 * 30 });
}
