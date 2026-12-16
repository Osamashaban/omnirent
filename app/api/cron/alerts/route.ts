import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { sweep } from "@/lib/alert-data";

// The scheduled job behind Alerts (design v104): sends the 30-minute
// reminders and clears fixed alerts after 90 days. Called every few minutes
// by .github/workflows/alerts-cron.yml with CRON_SECRET as a bearer token.
// The same work also runs from the partner's webhook and on page loads.
export const dynamic = "force-dynamic";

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
  const r = await sweep(new Date(), true);
  return NextResponse.json({ ok: true, ...r });
}
