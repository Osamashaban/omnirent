import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { ackRevision, bookingRevision } from "@/lib/channel-channex";
import { ingestRevision, platformEvent } from "@/lib/channel-data";
import { pullRequestsFor } from "@/lib/booking-data";
import { alertFromWebhook, sweep } from "@/lib/alert-data";
import { reviewFromWebhook } from "@/lib/review-data";

// Events from our connection partner: new, changed and cancelled bookings,
// and platform problems (access removed, a listing unlisted, a price
// rejected). Each one can also raise an alert (design v104, lib/alert-data.ts). Only requests carrying our shared secret header are read; the
// booking itself is then fetched from the partner, not taken from the body.
export const dynamic = "force-dynamic";

function allowed(req: NextRequest): boolean {
  const secret = process.env.CHANNEX_WEBHOOK_SECRET;
  const given = req.headers.get("x-omnirent-webhook-secret");
  if (!secret || !given) return false;
  const a = Buffer.from(secret);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

const id = (v: unknown) => (typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : null);

export async function POST(req: NextRequest) {
  if (!allowed(req)) return NextResponse.json({ ok: false }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { event?: unknown; payload?: unknown; property_id?: unknown } | null;
  const event = typeof body?.event === "string" ? body.event : "";
  const payload = body?.payload && typeof body.payload === "object" && !Array.isArray(body.payload) ? (body.payload as Record<string, unknown>) : {};
  let rev: Awaited<ReturnType<typeof bookingRevision>> = null;
  try {
    if (event === "booking" || event === "booking_unmapped_room" || event === "booking_unmapped_rate") {
      const revisionId = id(payload.revision_id) ?? id(payload.booking_revision_id);
      if (revisionId) {
        rev = await bookingRevision(revisionId);
        if (rev) {
          await ingestRevision(rev);
          await ackRevision(rev.id).catch(() => undefined);
        }
      }
    } else if (["reservation_request", "inquiry", "alteration_request", "accepted_reservation", "declined_reservation"].includes(event)) {
      // Airbnb requests to book and inquiries: read the open ones again.
      await pullRequestsFor(id(body?.property_id));
    } else if (event === "review" || event === "updated_review") {
      // Reviews (design v105): saved, with their alert, only for accounts
      // whose plan has Reviews.
      await reviewFromWebhook(payload, id(body?.property_id));
    } else if (["disconnect_channel", "disconnect_listing", "rate_error", "sync_error"].includes(event)) {
      await platformEvent(event, payload, id(body?.property_id));
    }
  } catch {
    // Answer 500 so the partner sends the event again later.
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  // The alert, the WhatsApp and the email. The event itself is handled
  // already, so a problem here doesn't make the partner send it again.
  await alertFromWebhook(event, payload, id(body?.property_id), rev).catch((e) => console.error("[alerts] webhook", event, e));
  await sweep().catch(() => undefined);
  return NextResponse.json({ ok: true });
}
