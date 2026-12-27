// Changing the sign-in email from My profile (Claude Design ProfileEmail,
// EmailConfirm and EmailChangeMessages, v108): asking for it, resending and
// cancelling the link, opening it, and "This wasn't me" from the old address.
// The rules themselves are in email-change-rules.ts.

import type { BrokerUser } from "@prisma/client";
import { prisma } from "./db";
import { hashSecret, newSecret } from "./tokens";
import { verifyPassword } from "./password";
import { sendEmail } from "./email";
import { baseUrl } from "./request-info";
import { brokerLinkBase } from "./broker-rules";
import { getSiteSettings } from "./site-settings";
import { whatsappDisplay } from "./trial-plans-rules";
import { changeDone, changeRequested, confirmNewEmail } from "./email-change-emails";
import {
  CONFIRMED_NOTE_MS,
  EMAIL_CHANGE_DICTS,
  EMAIL_CHANGE_LINKS_PER_HOUR,
  EMAIL_CHANGE_LOCK_MS,
  EMAIL_CHANGE_TTL_MS,
  afterWrongPassword,
  checkForm,
  confirmState,
  fill,
  isLocked,
  normalize,
  type ConfirmState,
  type EmailChangeLang,
  type FieldErrors,
} from "./email-change-rules";

type Who = { user: BrokerUser; companyName: string };
export type EmailChangeResult = { ok: true; toast: string } | { ok: false; errors: FieldErrors };

// What My profile shows under "Sign-in email".
export type EmailChangeView = { pending: string | null; confirmed: boolean };

const open = (brokerUserId: string, now: Date) => ({ brokerUserId, confirmedAt: null, endedAt: null, expiresAt: { gt: now } });

export async function emailChangeView(brokerUserId: string, now = new Date()): Promise<EmailChangeView> {
  const [pending, last] = await Promise.all([
    prisma.emailChange.findFirst({ where: open(brokerUserId, now), orderBy: { createdAt: "desc" }, select: { newEmail: true } }),
    // The note shows only while the latest change is the confirmed one.
    prisma.emailChange.findFirst({ where: { brokerUserId }, orderBy: { createdAt: "desc" }, select: { confirmedAt: true } }),
  ]);
  return { pending: pending?.newEmail ?? null, confirmed: !pending && !!last?.confirmedAt && now.getTime() - last.confirmedAt.getTime() < CONFIRMED_NOTE_MS };
}

async function linksLastHour(brokerUserId: string, now: Date) {
  return prisma.emailChange.count({ where: { brokerUserId, createdAt: { gt: new Date(now.getTime() - 60 * 60 * 1000) } } });
}

async function helpNumber() {
  return whatsappDisplay(await getSiteSettings().catch(() => ({ whatsappCountry: "", whatsappNumber: "" })));
}

async function links() {
  return brokerLinkBase(await baseUrl());
}

// Starts a change: checks the form and the current password, ends any older
// link, and sends the link to the new email and a notice to the old one.
export async function requestEmailChange(who: Who, input: { password: string; email: string }, lang: EmailChangeLang, now = new Date()): Promise<EmailChangeResult> {
  const t = EMAIL_CHANGE_DICTS[lang];
  const user = await prisma.brokerUser.findUnique({ where: { id: who.user.id } });
  if (!user) return { ok: false, errors: { form: t.errSend } };
  if (isLocked(user.emailChangeLockedUntil, now)) return { ok: false, errors: { form: t.errLock } };
  const errors = checkForm(input, user.email, lang);
  if (errors.pw || errors.em) return { ok: false, errors };

  // The password comes before "already used", so the form can't be used to
  // find out which emails have an account.
  if (!user.passwordHash || !(await verifyPassword(input.password, user.passwordHash))) {
    const next = afterWrongPassword(user.emailChangeFails);
    await prisma.brokerUser.update({
      where: { id: user.id },
      data: { emailChangeFails: next.fails, emailChangeLockedUntil: next.lock ? new Date(now.getTime() + EMAIL_CHANGE_LOCK_MS) : user.emailChangeLockedUntil },
    });
    return { ok: false, errors: next.lock ? { form: t.errLock } : { pw: fill(t.errWrong, { n: next.left }) } };
  }
  if (user.emailChangeFails) await prisma.brokerUser.update({ where: { id: user.id }, data: { emailChangeFails: 0 } });

  const email = normalize(input.email);
  if (await prisma.brokerUser.findUnique({ where: { email }, select: { id: true } })) return { ok: false, errors: { em: t.errEmTaken } };
  if ((await linksLastHour(user.id, now)) >= EMAIL_CHANGE_LINKS_PER_HOUR) return { ok: false, errors: { form: t.errLimit } };

  const secret = newSecret();
  const stop = newSecret();
  await prisma.$transaction([
    prisma.emailChange.updateMany({ where: { brokerUserId: user.id, confirmedAt: null, endedAt: null }, data: { endedAt: now, endedHow: "replaced" } }),
    prisma.emailChange.create({
      data: { brokerUserId: user.id, oldEmail: user.email, newEmail: email, tokenHash: hashSecret(secret), stopHash: hashSecret(stop), expiresAt: new Date(now.getTime() + EMAIL_CHANGE_TTL_MS), lang },
    }),
  ]);
  const base = { lang, firstName: user.name.split(" ")[0], company: who.companyName, whatsapp: await helpNumber() };
  const root = await links();
  try {
    await sendEmail(confirmNewEmail({ ...base, to: email, link: `${root}/confirm-email?token=${secret}` }));
    await sendEmail(changeRequested({ ...base, to: user.email, newEmail: email, at: now, stopLink: `${root}/confirm-email?stop=${stop}` }));
  } catch {
    await prisma.emailChange.updateMany({ where: { tokenHash: hashSecret(secret) }, data: { endedAt: new Date(), endedHow: "cancelled" } });
    return { ok: false, errors: { form: t.errSend } };
  }
  return { ok: true, toast: fill(t.tSent, { n: email, o: user.email }) };
}

// A new link to the same new email. The previous link stops working.
export async function resendEmailChange(who: Who, lang: EmailChangeLang, now = new Date()): Promise<EmailChangeResult> {
  const t = EMAIL_CHANGE_DICTS[lang];
  const last = await prisma.emailChange.findFirst({ where: open(who.user.id, now), orderBy: { createdAt: "desc" } });
  if (!last) return { ok: false, errors: { form: t.oldBody } };
  if ((await linksLastHour(who.user.id, now)) >= EMAIL_CHANGE_LINKS_PER_HOUR) return { ok: false, errors: { form: t.errLimit } };
  const secret = newSecret();
  await prisma.$transaction([
    prisma.emailChange.update({ where: { id: last.id }, data: { endedAt: now, endedHow: "replaced" } }),
    // The old address keeps the stop link from the first notice: it stops
    // whichever link is current (see stopEmailChange).
    prisma.emailChange.create({
      data: { brokerUserId: last.brokerUserId, oldEmail: last.oldEmail, newEmail: last.newEmail, tokenHash: hashSecret(secret), stopHash: hashSecret(newSecret()), expiresAt: new Date(now.getTime() + EMAIL_CHANGE_TTL_MS), lang },
    }),
  ]);
  try {
    await sendEmail(confirmNewEmail({ lang, firstName: who.user.name.split(" ")[0], company: who.companyName, whatsapp: await helpNumber(), to: last.newEmail, link: `${await links()}/confirm-email?token=${secret}` }));
  } catch {
    return { ok: false, errors: { form: t.errSend } };
  }
  return { ok: true, toast: fill(t.tResent, { n: last.newEmail }) };
}

export async function cancelEmailChange(who: Who, lang: EmailChangeLang, now = new Date()): Promise<EmailChangeResult> {
  await prisma.emailChange.updateMany({ where: { brokerUserId: who.user.id, confirmedAt: null, endedAt: null }, data: { endedAt: now, endedHow: "cancelled" } });
  return { ok: true, toast: EMAIL_CHANGE_DICTS[lang].tCancelled };
}

// What the confirmation link's page shows before it is used.
export async function confirmLinkState(secret: string, now = new Date()): Promise<ConfirmState> {
  if (!secret) return "old";
  const c = await prisma.emailChange.findUnique({ where: { tokenHash: hashSecret(secret) }, select: { confirmedAt: true, endedAt: true, expiresAt: true } });
  return confirmState({ found: !!c, confirmedAt: c?.confirmedAt ?? null, endedAt: c?.endedAt ?? null, expiresAt: c?.expiresAt ?? null }, now);
}

// Opening the link: the new email becomes the sign-in email, every other
// session of that person ends, and the old address gets a notice.
export async function confirmEmailChange(secret: string, keepSessionHash: string, now = new Date()): Promise<{ state: ConfirmState; email: string }> {
  const c = secret ? await prisma.emailChange.findUnique({ where: { tokenHash: hashSecret(secret) }, include: { brokerUser: { include: { broker: { select: { companyName: true } } } } } }) : null;
  const state = confirmState({ found: !!c, confirmedAt: c?.confirmedAt ?? null, endedAt: c?.endedAt ?? null, expiresAt: c?.expiresAt ?? null }, now);
  if (!c || state !== "ok") return { state, email: c?.newEmail ?? "" };
  // Someone else took the address since the link was sent.
  const taken = await prisma.brokerUser.findUnique({ where: { email: c.newEmail }, select: { id: true } });
  if (taken) return { state: "old", email: "" };
  const done = await prisma.$transaction(async (tx) => {
    const r = await tx.emailChange.updateMany({ where: { id: c.id, confirmedAt: null, endedAt: null }, data: { confirmedAt: now } });
    if (r.count !== 1) return false;
    await tx.brokerUser.update({ where: { id: c.brokerUserId }, data: { email: c.newEmail } });
    await tx.brokerSession.deleteMany({ where: { brokerUserId: c.brokerUserId, tokenHash: { not: keepSessionHash } } });
    return true;
  });
  if (!done) return { state: "used", email: c.newEmail };
  const lang: EmailChangeLang = c.lang === "en" ? "en" : "ar";
  await sendEmail(
    changeDone({ lang, firstName: c.brokerUser.name.split(" ")[0], company: c.brokerUser.broker.companyName, whatsapp: await helpNumber(), to: c.oldEmail, newEmail: c.newEmail, at: now }),
  ).catch(() => undefined);
  return { state: "ok", email: c.newEmail };
}

// "This wasn't me, cancel it" from the old address: stops whatever link is
// current for that person.
export async function stopEmailChange(secret: string, now = new Date()): Promise<{ state: "stop" | "old"; email: string }> {
  const c = secret ? await prisma.emailChange.findUnique({ where: { stopHash: hashSecret(secret) }, select: { brokerUserId: true, oldEmail: true, createdAt: true } }) : null;
  if (!c) return { state: "old", email: "" };
  // Too late: this change (or a resent link for it) was already confirmed.
  if (await prisma.emailChange.count({ where: { brokerUserId: c.brokerUserId, confirmedAt: { not: null }, createdAt: { gte: c.createdAt } } })) return { state: "old", email: "" };
  await prisma.emailChange.updateMany({ where: { brokerUserId: c.brokerUserId, confirmedAt: null, endedAt: null }, data: { endedAt: now, endedHow: "stopped" } });
  return { state: "stop", email: c.oldEmail };
}
