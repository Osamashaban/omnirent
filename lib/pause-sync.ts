// When Ops records a payment (or extends the trial) for an account that was
// paused after its trial (Claude Design AccountPaused): send everything that
// waited in the queue while paused. Prices and rules can't change while
// paused, so the queue (availability from bookings that came in meanwhile)
// is all the platforms are missing; no full sync is needed, which keeps the
// Channex rule that a full send happens only on publish. Never throws.

import { channexConfigured } from "./channex";
import { sendQueued } from "./ari-queue";

export async function resumeSync(brokerId: string): Promise<void> {
  if (!channexConfigured()) return;
  try {
    await sendQueued(brokerId, { now: true });
  } catch (e) {
    console.error("[pause-sync] resume failed", brokerId, e);
  }
}
