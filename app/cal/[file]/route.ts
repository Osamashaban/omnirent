import { NextResponse } from "next/server";
import { exportCalendar } from "@/lib/ical-data";
import { tokenOf } from "@/lib/ical-rules";

// Design v111: an apartment's Omnirent calendar link
// (app.getomnirent.com/cal/<token>.ics), read by platforms Omnirent doesn't
// connect to. The long random token is the only key; the calendar holds
// dates only (no guest names, prices or booking codes).
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const token = tokenOf((await params).file);
  const body = token ? await exportCalendar(token) : null;
  if (!body) return new NextResponse("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  return new NextResponse(body, {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": 'inline; filename="omnirent.ics"',
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });
}
