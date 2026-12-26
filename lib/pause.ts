// Is an owner's account paused after its trial (Claude Design
// AccountPaused)? Dates are read on Cairo's calendar, as in Ops.

import { todayIn } from "./calendar-rules";
import { OPS_TIME_ZONE } from "./dates";
import { isPausedOn } from "./pause-rules";

export function isPaused(b: { trialEndsAt: Date | null; paidUntil: Date | null }, now = new Date()): boolean {
  return isPausedOn(
    {
      trialEnd: b.trialEndsAt ? todayIn(OPS_TIME_ZONE, b.trialEndsAt) : null,
      // paidUntil is stored as a plain date.
      paidUntil: b.paidUntil ? b.paidUntil.toISOString().slice(0, 10) : null,
    },
    todayIn(OPS_TIME_ZONE, now),
  );
}
