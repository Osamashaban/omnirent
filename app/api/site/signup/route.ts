// Landing page sign-up, last step: create the owner's account and start the
// free trial. Needs the sign-up cookie from a verified code for this number.
// Answers {ok:true, trialEndsAt, welcomeToken}, {error:'email_taken'} or
// {exists:true}.

import { prisma } from "@/lib/db";
import { baseUrl } from "@/lib/request-info";
import { createOwnerAccount } from "@/lib/owner-signup";
import { json, readBody, verifiedSignup } from "@/lib/site-api";
import { parseSignup, signupPhone } from "@/lib/signup-rules";
import { getSiteSettings } from "@/lib/site-settings";
import { signupPlans } from "@/lib/trial-plans-rules";
import { convertLeads } from "@/lib/leads-data";

export async function POST(request: Request) {
  const body = await readBody(request);
  const phone = body && signupPhone(body.phone);
  if (!body || !phone) return json({ error: "bad_request" }, 400);
  const session = await verifiedSignup(phone);
  if (!session) return json({ error: "not_verified" }, 401);
  if (session.usedAt) return json({ exists: true });

  const site = await getSiteSettings();
  const parsed = parseSignup(body, { plans: signupPlans(site), trialPlan: site.trialPlan, hostelTrialPlan: site.hostelTrialPlan });
  if (!parsed.ok) return json({ error: "invalid", field: parsed.field }, 400);
  if (await prisma.brokerUser.findFirst({ where: { mobile: phone }, select: { id: true } })) return json({ exists: true });

  const result = await createOwnerAccount({ phone, phoneCodeId: session.id, input: parsed.value, origin: await baseUrl() });
  if (result === "email_taken") return json({ error: "email_taken" });
  if (result === "exists") return json({ exists: true });
  // Ops › Leads: a lead with this mobile moves to Signed up. Never blocks
  // the sign-up itself.
  try {
    const user = await prisma.brokerUser.findUnique({ where: { id: result.brokerUserId }, select: { broker: { select: { id: true, companyName: true } } } });
    if (user) await convertLeads(phone, user.broker);
  } catch (err) {
    console.error("leads: couldn't mark the lead as signed up", err);
  }
  return json({ ok: true, trialEndsAt: result.trialEndsAt.toISOString(), welcomeToken: result.welcomeToken });
}
