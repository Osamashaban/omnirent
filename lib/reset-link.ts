// Looks up an owner's password reset link even when it can no longer be
// used, to tell an expired link from a used or broken one (Claude Design
// OwnerResetLink). See lib/reset-link-rules.ts for the rules.

import { prisma } from "./db";
import { hashSecret } from "./tokens";
import { maskEmail } from "./password-link-rules";
import { REPLACED_WITHIN_MS, resetLinkState, type ResetLinkState } from "./reset-link-rules";

async function lookUp(secret: string) {
  if (!secret || secret.length > 100) return null;
  return prisma.brokerToken.findUnique({
    where: { tokenHash: hashSecret(secret) },
    include: { brokerUser: { include: { broker: true } } },
  });
}

function isActive(token: NonNullable<Awaited<ReturnType<typeof lookUp>>>) {
  return token.brokerUser.status === "ACTIVE" && token.brokerUser.broker.status === "ACTIVE";
}

export async function resetPageState(secret: string, now = new Date()): Promise<{ state: ResetLinkState; email: string }> {
  const token = await lookUp(secret);
  if (!token) return { state: "broken", email: "" };
  // The link that replaced this one is made in the same request that marked
  // it used, so look for a newer link made around that moment (not just the
  // next one, which may be an older link that was itself replaced).
  const next = token.usedAt
    ? await prisma.brokerToken.findFirst({
        where: {
          brokerUserId: token.brokerUserId,
          type: "RESET",
          id: { not: token.id },
          createdAt: {
            gt: token.createdAt,
            gte: new Date(token.usedAt.getTime() - REPLACED_WITHIN_MS),
            lte: new Date(token.usedAt.getTime() + REPLACED_WITHIN_MS),
          },
        },
        orderBy: { createdAt: "asc" },
        select: { createdAt: true },
      })
    : null;
  const state = resetLinkState({
    found: true,
    type: token.type,
    expired: token.expiresAt.getTime() <= now.getTime(),
    usedAt: token.usedAt,
    nextLinkAt: next?.createdAt ?? null,
    accountActive: isActive(token),
  });
  return { state, email: state === "broken" ? "" : maskEmail(token.brokerUser.email) };
}

// The account a reset link belonged to, for "Send a new link". Only for a
// reset link of an active account.
export async function resetLinkAccountEmail(secret: string): Promise<string | null> {
  const token = await lookUp(secret);
  if (!token || token.type !== "RESET" || !isActive(token)) return null;
  return token.brokerUser.email;
}
