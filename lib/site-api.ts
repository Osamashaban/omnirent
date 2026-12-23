// Small helpers shared by the landing page's API (app/api/site/*).

import { NextResponse } from "next/server";
import { cookies, headers } from "next/headers";
import { prisma } from "./db";
import { hashSecret } from "./tokens";
import { SIGNUP_COOKIE, SIGNUP_SESSION_MS } from "./signup-rules";

export const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

// Reads a small JSON body. Refuses other sites posting to us: a browser
// always sends Origin on a cross-site POST, and it must be our own address.
export async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  const origin = request.headers.get("origin");
  if (origin) {
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "";
    let originHost = "";
    try {
      originHost = new URL(origin).host;
    } catch {
      return null;
    }
    if (originHost.toLowerCase() !== host.toLowerCase()) return null;
  }
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) return null;
  const text = await request.text();
  if (text.length > 10_000) return null;
  try {
    const body = JSON.parse(text);
    return body && typeof body === "object" && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || null;
}

// The verified sign-up this browser holds (set when the code was right), if
// it is for this number and still fresh.
export async function verifiedSignup(phone: string) {
  const secret = (await cookies()).get(SIGNUP_COOKIE)?.value;
  if (!secret || secret.length > 100) return null;
  const row = await prisma.phoneCode.findUnique({ where: { signupTokenHash: hashSecret(secret) } });
  if (!row || row.phone !== phone || !row.verifiedAt) return null;
  if (Date.now() - row.verifiedAt.getTime() > SIGNUP_SESSION_MS) return null;
  return row;
}

export async function setSignupCookie(secret: string) {
  (await cookies()).set(SIGNUP_COOKIE, secret, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/site",
    maxAge: SIGNUP_SESSION_MS / 1000,
  });
}
