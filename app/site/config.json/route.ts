// The landing page's settings (config.json in the design). The page and the
// sign-up read it on load. Trial, plans, features and the WhatsApp number
// are what Ops saved in Settings › Trial and plans (lib/site-settings.ts;
// hidden plans are left out); the depend on where the page is open, so staging links go to the
// staging app and preview links to the preview's own broker pages.

import { NextResponse } from "next/server";
import { getSiteSettings } from "@/lib/site-settings";
import { publicSettings } from "@/lib/trial-plans-rules";
import { brokerLinkBase } from "@/lib/broker-rules";
import { codeTestMode } from "@/lib/signup-codes";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const appUrl = brokerLinkBase(`${proto}://${host}`);
  const settings = publicSettings(await getSiteSettings());
  return NextResponse.json(
    {
      ...settings,
      appUrl,
      signInUrl: `${appUrl}/login`,
      apiBase: "/api/site",
      leadsEndpoint: "/api/site/leads",
      // Staging without an email sender: the last screen says no email is sent.
      emailTestMode: !process.env.RESEND_API_KEY,
      testMode: codeTestMode(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
