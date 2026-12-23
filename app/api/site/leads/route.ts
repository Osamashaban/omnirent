// "Talk to us" form on the landing page. Saves the lead (Ops has no screen
// for them yet; they are in the Lead table). 10 per hour from one address.

import { prisma } from "@/lib/db";
import { clientIp, json, readBody } from "@/lib/site-api";
import { LEADS_PER_IP_PER_HOUR, parseLead } from "@/lib/signup-rules";

export async function POST(request: Request) {
  const body = await readBody(request);
  if (!body) return json({ error: "bad_request" }, 400);
  const parsed = parseLead(body);
  if (!parsed.ok) return json({ error: "invalid", field: parsed.field }, 400);
  const ip = await clientIp();
  if (ip) {
    const recent = await prisma.lead.count({ where: { ip, createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } } });
    if (recent >= LEADS_PER_IP_PER_HOUR) return json({ error: "rate_limited" }, 429);
  }
  await prisma.lead.create({ data: { ...parsed.value, ip } });
  return json({ ok: true });
}
