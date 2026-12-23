import { NextResponse, type NextRequest } from "next/server";
import { forwardableId, forwardReceived, webhookSignatureOk, DEFAULT_FORWARD_ADDRESSES } from "@/lib/email-forward";

// Resend calls this when mail arrives for getomnirent.com. Mail to the
// forwarded addresses (info@ by default) goes on to the owner's inbox.
// Every call must carry Resend's signature.
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const ok = webhookSignatureOk(
    raw,
    { id: req.headers.get("svix-id"), timestamp: req.headers.get("svix-timestamp"), signature: req.headers.get("svix-signature") },
    process.env.RESEND_INBOUND_WEBHOOK_SECRET,
  );
  if (!ok) return NextResponse.json({ ok: false }, { status: 401 });
  let event: unknown = null;
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: true });
  }
  const id = forwardableId(event, process.env.FORWARD_ADDRESSES || DEFAULT_FORWARD_ADDRESSES);
  if (!id) return NextResponse.json({ ok: true });
  const result = await forwardReceived(id).catch((e) => {
    console.error("[forward] failed", e);
    return "failed" as const;
  });
  // A failure answers 500 so Resend tries the call again later.
  return NextResponse.json({ ok: result !== "failed", result }, { status: result === "failed" ? 500 : 200 });
}
