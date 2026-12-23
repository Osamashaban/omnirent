// Landing page sign-up, step 2: check the code. Answers {ok:true} and gives
// this browser a sign-up cookie for 30 minutes, or {ok:false} (wrong code),
// {expired:true}, or {locked:true} after the 5th wrong code (15 minutes).

import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";
import { hashSecret, newSecret } from "@/lib/tokens";
import { json, readBody, setSignupCookie } from "@/lib/site-api";
import { CODE_LOCK_MS, CODE_MAX_WRONG, signupPhone } from "@/lib/signup-rules";

export async function POST(request: Request) {
  const body = await readBody(request);
  const phone = body && signupPhone(body.phone);
  const code = body && typeof body.code === "string" ? body.code : "";
  if (!body || !phone || !/^\d{6}$/.test(code)) return json({ ok: false });
  const now = new Date();

  const locked = await prisma.phoneCode.findFirst({ where: { phone, purpose: "signup", lockedUntil: { gt: now } }, select: { id: true } });
  if (locked) return json({ locked: true });

  const latest = await prisma.phoneCode.findFirst({
    // Ownership-transfer codes (Account settings) never open a sign-up.
    where: { phone, purpose: "signup", verifiedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!latest) return json({ expired: true });
  if (latest.expiresAt.getTime() <= now.getTime()) return json({ expired: true });

  const a = Buffer.from(latest.codeHash, "hex");
  const b = Buffer.from(hashSecret(`${phone}:${code}`), "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    // Count the try in the database itself so two quick tries can't both
    // slip under the limit.
    const updated = await prisma.phoneCode.update({
      where: { id: latest.id },
      data: { wrongTries: { increment: 1 } },
      select: { wrongTries: true },
    });
    if (updated.wrongTries >= CODE_MAX_WRONG) {
      await prisma.phoneCode.update({
        where: { id: latest.id },
        data: { lockedUntil: new Date(now.getTime() + CODE_LOCK_MS), expiresAt: now },
      });
      return json({ locked: true });
    }
    return json({ ok: false });
  }

  const secret = newSecret();
  // Only one browser can use a code: the update only matches while unused.
  const claimed = await prisma.phoneCode.updateMany({
    where: { id: latest.id, verifiedAt: null },
    data: { verifiedAt: now, signupTokenHash: hashSecret(secret) },
  });
  if (claimed.count !== 1) return json({ expired: true });
  await setSignupCookie(secret);
  return json({ ok: true });
}
