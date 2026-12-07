// "Open my dashboard" on the landing page's last sign-up screen lands here
// (app.getomnirent.com/auth/welcome?token=...). The one-time token from the
// sign-up signs the new owner in, then the dashboard opens. An expired or
// used token goes to the sign-in page instead (handoff section 5).

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashSecret } from "@/lib/tokens";
import { startBrokerSession } from "@/lib/broker-auth";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  // On app.* the broker pages are at the root; on preview links under /broker.
  const base = `${proto}://${host}${host.startsWith("app.") ? "" : "/broker"}`;
  const secret = url.searchParams.get("token") ?? "";

  if (secret && secret.length <= 100) {
    const now = new Date();
    const token = await prisma.brokerToken.findUnique({
      where: { tokenHash: hashSecret(secret) },
      include: { brokerUser: { include: { broker: true } } },
    });
    if (
      token &&
      token.type === "WELCOME" &&
      !token.usedAt &&
      token.expiresAt > now &&
      token.brokerUser.status === "ACTIVE" &&
      token.brokerUser.broker.status === "ACTIVE"
    ) {
      const claimed = await prisma.brokerToken.updateMany({ where: { id: token.id, usedAt: null }, data: { usedAt: now } });
      if (claimed.count === 1) {
        await startBrokerSession(token.brokerUserId, true);
        return NextResponse.redirect(`${base}/welcome`, 303);
      }
    }
  }
  return NextResponse.redirect(`${base}/login`, 303);
}
