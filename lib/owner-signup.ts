// Creates the account for an owner who signed up on the landing page, and
// sends the "set your password" email. Used by app/api/site/*.

import { prisma } from "./db";
import { hashSecret, newSecret } from "./tokens";
import { sendEmail } from "./email";
import { ownerSetupEmail } from "./broker-emails";
import { brokerLinkBase } from "./broker-rules";
import { SETUP_LINK_TTL_MS, WELCOME_TTL_MS, trialEndsAt, type SignupInput } from "./signup-rules";
import { getSiteSettings } from "./site-settings";

// The sign-up's city list is wider than Ops' Countries & cities. When the
// owner's pick matches one of Ops' visible cities it becomes the main city;
// otherwise only the pick is kept.
const CITY_MATCH: Record<string, string[]> = {
  "Cairo and Giza": ["Cairo", "Giza"],
  "North Coast (Sahel)": ["North Coast", "Sahel"],
  Alexandria: ["Alexandria"],
  "Red Sea (Hurghada, El Gouna)": ["Hurghada", "El Gouna", "Red Sea"],
  "South Sinai (Sharm, Dahab)": ["Sharm El Sheikh", "Sharm", "Dahab"],
  "Ain Sokhna": ["Ain Sokhna"],
  "Luxor and Aswan": ["Luxor", "Aswan"],
};

async function matchCity(pick: string): Promise<string | null> {
  const names = CITY_MATCH[pick];
  if (!names) return null;
  const city = await prisma.city.findFirst({
    where: { visible: true, country: { visible: true }, OR: names.map((n) => ({ nameEn: { equals: n, mode: "insensitive" as const } })) },
    select: { id: true },
  });
  return city?.id ?? null;
}

export type CreatedOwner = { brokerUserId: string; trialEndsAt: Date; welcomeToken: string; setupLink: string };

export async function createOwnerAccount(opts: {
  phone: string;
  phoneCodeId: string;
  input: SignupInput;
  origin: string;
}): Promise<CreatedOwner | "email_taken" | "exists"> {
  const { phone, phoneCodeId, input, origin } = opts;
  const now = new Date();
  // The trial length Ops set in Settings › Trial and plans, at this moment.
  const ends = trialEndsAt(now, (await getSiteSettings()).trialDays);
  const mainCityId = await matchCity(input.city);
  const setupSecret = newSecret();
  const welcomeSecret = newSecret();

  try {
    const user = await prisma.$transaction(async (tx) => {
      // The verified code can make one account only.
      const claimed = await tx.phoneCode.updateMany({ where: { id: phoneCodeId, usedAt: null }, data: { usedAt: now } });
      if (claimed.count !== 1) throw new SignupConflict("exists");
      if (await tx.brokerUser.findFirst({ where: { mobile: phone }, select: { id: true } })) throw new SignupConflict("exists");
      if (await tx.brokerUser.findUnique({ where: { email: input.email }, select: { id: true } })) throw new SignupConflict("email_taken");

      const broker = await tx.broker.create({
        data: {
          companyName: input.name,
          mainCityId,
          source: "SELF_SIGNUP",
          propertyKind: input.kind,
          unitsRange: input.units,
          signupCity: input.city,
          platforms: input.platforms,
          planId: input.plan,
          trialEndsAt: ends,
          signupLang: input.lang,
        },
      });
      const created = await tx.brokerUser.create({
        data: {
          brokerId: broker.id,
          name: input.name,
          email: input.email,
          mobile: phone,
          status: "ACTIVE",
          activatedAt: now,
          lastLoginAt: now,
        },
      });
      await tx.brokerToken.createMany({
        data: [
          { type: "SETUP", brokerUserId: created.id, tokenHash: hashSecret(setupSecret), expiresAt: new Date(now.getTime() + SETUP_LINK_TTL_MS) },
          { type: "WELCOME", brokerUserId: created.id, tokenHash: hashSecret(welcomeSecret), expiresAt: new Date(now.getTime() + WELCOME_TTL_MS) },
        ],
      });
      await tx.phoneCode.update({ where: { id: phoneCodeId }, data: { brokerUserId: created.id } });
      return created;
    });

    const setupLink = `${brokerLinkBase(origin)}/set-password?token=${setupSecret}`;
    await sendEmail(ownerSetupEmail({ lang: input.lang, to: user.email, firstName: user.name.split(" ")[0], link: setupLink }));
    return { brokerUserId: user.id, trialEndsAt: ends, welcomeToken: welcomeSecret, setupLink };
  } catch (error) {
    if (error instanceof SignupConflict) return error.reason;
    // Two sign-ups with the same email at the same moment.
    if ((error as { code?: string }).code === "P2002") return "email_taken";
    throw error;
  }
}

class SignupConflict extends Error {
  constructor(public reason: "email_taken" | "exists") {
    super(reason);
  }
}

// "Send the link again" and "Wrong email? Change it" on the last screen.
// A new link replaces the old ones.
export async function resendSetupLink(opts: {
  brokerUserId: string;
  email: string;
  lang: "ar" | "en";
  origin: string;
}): Promise<"sent" | "email_taken" | "has_password"> {
  const user = await prisma.brokerUser.findUnique({ where: { id: opts.brokerUserId } });
  if (!user || user.passwordHash || user.status !== "ACTIVE") return "has_password";
  if (opts.email !== user.email) {
    const other = await prisma.brokerUser.findUnique({ where: { email: opts.email }, select: { id: true } });
    if (other) return "email_taken";
  }
  const now = new Date();
  const secret = newSecret();
  try {
    await prisma.$transaction([
      prisma.brokerUser.update({ where: { id: user.id }, data: { email: opts.email } }),
      prisma.brokerToken.updateMany({ where: { brokerUserId: user.id, type: "SETUP", usedAt: null }, data: { usedAt: now } }),
      prisma.brokerToken.create({
        data: { type: "SETUP", brokerUserId: user.id, tokenHash: hashSecret(secret), expiresAt: new Date(now.getTime() + SETUP_LINK_TTL_MS) },
      }),
    ]);
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") return "email_taken";
    throw error;
  }
  const link = `${brokerLinkBase(opts.origin)}/set-password?token=${secret}`;
  await sendEmail(ownerSetupEmail({ lang: opts.lang, to: opts.email, firstName: user.name.split(" ")[0], link }));
  return "sent";
}
