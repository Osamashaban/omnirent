// Last sign-up screen: "Send the link again" and "Wrong email? Change it".
// Only the browser that made the account (its sign-up cookie) can use it,
// 5 times an hour. Answers {sent:true} or {error:'email_taken'}.

import { prisma } from "@/lib/db";
import { baseUrl } from "@/lib/request-info";
import { resendSetupLink } from "@/lib/owner-signup";
import { json, readBody, verifiedSignup } from "@/lib/site-api";
import { PASSWORD_LINKS_PER_HOUR, cleanEmail, signupPhone } from "@/lib/signup-rules";

export async function POST(request: Request) {
  const body = await readBody(request);
  const phone = body && signupPhone(body.phone);
  const email = body && cleanEmail(body.email);
  if (!body || !phone || !email) return json({ error: "bad_request" }, 400);
  const session = await verifiedSignup(phone);
  if (!session || !session.brokerUserId) return json({ error: "not_verified" }, 401);

  const recent = await prisma.brokerToken.count({
    where: { brokerUserId: session.brokerUserId, type: "SETUP", createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } },
  });
  if (recent > PASSWORD_LINKS_PER_HOUR) return json({ rateLimited: true, retryIn: 3600 });

  const result = await resendSetupLink({
    brokerUserId: session.brokerUserId,
    email,
    lang: body.lang === "en" ? "en" : "ar",
    origin: await baseUrl(),
  });
  if (result === "email_taken") return json({ error: "email_taken" });
  return json({ sent: true });
}
