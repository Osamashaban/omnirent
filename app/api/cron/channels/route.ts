import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { readDue } from "@/lib/ical-data";
import { pullAllFeeds } from "@/lib/channel-data";

// Design v111, every 15 minutes (.github/workflows/channels-cron.yml, with
// CRON_SECRET as a bearer token):
// - reads every calendar link that's due and blocks its nights;
// - the backup check for bookings the partner's webhook missed, for every
//   account that syncs (before v111 it only ran when the Channels page
//   opened).
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function allowed(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization") ?? "";
  if (!secret) return false;
  const a = Buffer.from(`Bearer ${secret}`);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: NextRequest) {
  if (!allowed(req)) return NextResponse.json({ ok: false }, { status: 401 });
  const feeds = await pullAllFeeds().catch((e) => {
    console.error("[cron/channels] missed bookings check failed", e);
    return -1;
  });
  const calendars = await readDue(new Date()).catch((e) => {
    console.error("[cron/channels] calendar links failed", e);
    return { read: -1, bad: 0 };
  });
  return NextResponse.json({ ok: true, feeds, calendars });
}
