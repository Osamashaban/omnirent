// Landing page sign-up, step 1: send a 6-digit code to a mobile number.
// Answers {sent:true} (plus testCode on staging), {exists:true} when the
// number already has an account, or {rateLimited:true, retryIn} (seconds).

import { prisma } from "@/lib/db";
import { hashSecret } from "@/lib/tokens";
import { deliverCode } from "@/lib/signup-codes";
import { clientIp, json, readBody } from "@/lib/site-api";
import {
  CODE_MAX_SENDS_PER_IP,
  CODE_SEND_WINDOW_MS,
  CODE_TTL_MS,
  newCode,
  sendDecision,
  signupPhone,
} from "@/lib/signup-rules";
import { randomInt } from "node:crypto";

export async function POST(request: Request) {
  const body = await readBody(request);
  const phone = body && signupPhone(body.phone);
  if (!body || !phone) return json({ error: "bad_request" }, 400);
  const channel = body.channel === "sms" ? "sms" : "whatsapp";
  const ip = await clientIp();
  const now = new Date();

  const [recent, locked, perIp] = await Promise.all([
    prisma.phoneCode.findMany({
      where: { phone, purpose: "signup", createdAt: { gte: new Date(now.getTime() - CODE_SEND_WINDOW_MS) } },
      select: { createdAt: true },
    }),
    prisma.phoneCode.findFirst({
      where: { phone, purpose: "signup", lockedUntil: { gt: now } },
      orderBy: { lockedUntil: "desc" },
      select: { lockedUntil: true },
    }),
    ip ? prisma.phoneCode.count({ where: { ip, createdAt: { gte: new Date(now.getTime() - 60 * 60 * 1000) } } }) : 0,
  ]);
  if (perIp >= CODE_MAX_SENDS_PER_IP) return json({ rateLimited: true, retryIn: 900 });

  // "This number already has an account". The check is logged like a sent
  // code (a row that can never be used), so the same per-number and
  // per-address limits stop anyone from testing many numbers.
  const existing = await prisma.brokerUser.findFirst({ where: { mobile: phone }, select: { id: true } });
  if (existing) {
    await prisma.phoneCode.create({ data: { phone, channel: "exists-check", codeHash: "-", expiresAt: now, ip } });
    return json({ exists: true });
  }

  const decision = sendDecision(recent, locked?.lockedUntil ?? null, now);
  if (!decision.ok) return json({ rateLimited: true, retryIn: decision.retryIn });

  const code = newCode(() => randomInt(0, 1_000_000) / 1_000_000);
  // A new code replaces the old ones: only the latest works.
  await prisma.phoneCode.updateMany({ where: { phone, purpose: "signup", verifiedAt: null, expiresAt: { gt: now } }, data: { expiresAt: now } });
  await prisma.phoneCode.create({
    data: { phone, channel, codeHash: hashSecret(`${phone}:${code}`), expiresAt: new Date(now.getTime() + CODE_TTL_MS), ip },
  });
  try {
    const { testCode } = await deliverCode(phone, channel, code, body.lang === "ar" ? "ar" : "en");
    return json(testCode ? { sent: true, testCode } : { sent: true });
  } catch (error) {
    console.error("[signup] could not send code", error);
    return json({ error: "send_failed" }, 503);
  }
}
