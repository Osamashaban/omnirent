"use server";

// Changing the sign-in email (Claude Design ProfileEmail and EmailConfirm,
// v108). The three My profile actions need a signed-in owner app user and
// only ever touch that person's own email. The two link actions run from the
// link's page after it loads, so a mail app that opens links to scan them
// doesn't use the link.

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { BROKER_SESSION_COOKIE, getCurrentBroker } from "@/lib/broker-auth";
import { getLang } from "@/lib/lang";
import { hashSecret } from "@/lib/tokens";
import { cancelEmailChange, confirmEmailChange, emailChangeView, requestEmailChange, resendEmailChange, stopEmailChange, type EmailChangeView } from "@/lib/email-change";
import type { FieldErrors } from "@/lib/email-change-rules";

type Result = { ok: true; toast: string; view: EmailChangeView } | { ok: false; errors: FieldErrors; signedOut?: boolean };
const signedOut: Result = { ok: false, errors: {}, signedOut: true };

async function done(r: { ok: true; toast: string } | { ok: false; errors: FieldErrors }, userId: string): Promise<Result> {
  if (!r.ok) return r;
  revalidatePath("/broker/settings");
  return { ...r, view: await emailChangeView(userId) };
}

export async function askEmailChange(input: { password: unknown; email: unknown }): Promise<Result> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  const password = typeof input?.password === "string" ? input.password.slice(0, 200) : "";
  const email = typeof input?.email === "string" ? input.email.slice(0, 254) : "";
  const r = await requestEmailChange({ user: current.user, companyName: current.broker.companyName }, { password, email }, await getLang());
  return done(r, current.user.id);
}

export async function resendEmailChangeLink(): Promise<Result> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  return done(await resendEmailChange({ user: current.user, companyName: current.broker.companyName }, await getLang()), current.user.id);
}

export async function cancelMyEmailChange(): Promise<Result> {
  const current = await getCurrentBroker();
  if (!current) return signedOut;
  return done(await cancelEmailChange({ user: current.user, companyName: current.broker.companyName }, await getLang()), current.user.id);
}

// From the link's page. The session on this browser (if any) stays signed in;
// every other one ends.
export async function openEmailChangeLink(token: unknown) {
  const secret = typeof token === "string" ? token.slice(0, 200) : "";
  const session = (await cookies()).get(BROKER_SESSION_COOKIE)?.value ?? "";
  return confirmEmailChange(secret, session ? hashSecret(session) : "");
}

export async function openEmailChangeStopLink(token: unknown) {
  const secret = typeof token === "string" ? token.slice(0, 200) : "";
  return stopEmailChange(secret);
}
