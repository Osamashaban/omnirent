// The "set your password" link states (Claude Design App_Set_Password,
// v96): looks up a link even when it can no longer be used, to tell an
// expired link from a used or broken one, and sends a new one.

import { prisma } from "./db";
import { hashSecret } from "./tokens";
import { resendSetupLink } from "./owner-signup";
import { LINKS_PER_HOUR, linkState, maskEmail } from "./password-link-rules";

async function lookUp(secret: string) {
  if (!secret || secret.length > 100) return null;
  return prisma.brokerToken.findUnique({
    where: { tokenHash: hashSecret(secret) },
    include: { brokerUser: { include: { broker: true } } },
  });
}

export async function passwordLinkState(secret: string, now = new Date()) {
  const token = await lookUp(secret);
  const state = linkState({
    found: !!token,
    type: token?.type ?? "",
    expired: !!token && token.expiresAt.getTime() <= now.getTime(),
    used: !!token?.usedAt,
    hasPassword: !!token?.brokerUser.passwordHash,
    brokerActive: token?.brokerUser.broker.status === "ACTIVE",
    userActive: token?.brokerUser.status === "ACTIVE",
  });
  return { state, email: token ? maskEmail(token.brokerUser.email) : "" };
}

// "Send a new link" / "Send it again": only for an owner's set-password
// link whose owner still has no password, 3 an hour.
export async function sendNewPasswordLink(secret: string, lang: "ar" | "en", origin: string, now = new Date()): Promise<"sent" | "limit" | "used" | "invalid"> {
  const token = await lookUp(secret);
  if (!token || token.type !== "SETUP" || token.brokerUser.broker.status !== "ACTIVE") return "invalid";
  if (token.brokerUser.passwordHash || token.brokerUser.status !== "ACTIVE") return "used";
  const recent = await prisma.brokerToken.count({
    where: { brokerUserId: token.brokerUserId, type: "SETUP", createdAt: { gte: new Date(now.getTime() - 60 * 60 * 1000) } },
  });
  if (recent >= LINKS_PER_HOUR) return "limit";
  const result = await resendSetupLink({ brokerUserId: token.brokerUserId, email: token.brokerUser.email, lang, origin });
  return result === "sent" ? "sent" : "used";
}
