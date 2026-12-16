import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { signatureOk, statusUpdates } from "@/lib/whatsapp";
import { waStatusUpdate } from "@/lib/alert-data";

// Meta's WhatsApp webhook (design v104): whether each alert message was
// sent, delivered, read or failed, shown on Ops › Alerts. GET is Meta's
// one-time check when the webhook is set up; every POST must carry Meta's
// signature made with the app secret.
export const dynamic = "force-dynamic";

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  const given = q.get("hub.verify_token") ?? "";
  if (q.get("hub.mode") === "subscribe" && token && same(token, given)) {
    return new NextResponse((q.get("hub.challenge") ?? "").replace(/[^\w-]/g, "").slice(0, 200), { status: 200 });
  }
  return NextResponse.json({ ok: false }, { status: 403 });
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!signatureOk(raw, req.headers.get("x-hub-signature-256"), process.env.WHATSAPP_APP_SECRET)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  let body: unknown = null;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: true });
  }
  for (const s of statusUpdates(body).slice(0, 100)) await waStatusUpdate(s.id, s.status).catch(() => undefined);
  return NextResponse.json({ ok: true });
}
