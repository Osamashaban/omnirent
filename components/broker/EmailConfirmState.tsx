"use client";

// The page the email-change links open (Claude Design EmailConfirm, v108):
// changed, expired, already used, no longer works, and stopped from the old
// address. A usable link is used only after the page has loaded in a
// browser, so a mail app scanning links doesn't use it.

import { useEffect, useRef, useState } from "react";
import { openEmailChangeLink, openEmailChangeStopLink } from "@/app/actions/email-change";
import { EMAIL_CHANGE_DICTS, type ConfirmState, type EmailChangeLang } from "@/lib/email-change-rules";
import { brokerPrimaryButtonClass } from "@/components/broker/BrokerAuthShell";

export type Shown = ConfirmState | "stop";

const TONE: Record<Shown, string> = {
  ok: "bg-[#DCFCE7] text-[#15803D]",
  expired: "bg-[#FEF3C7] text-[#92400E]",
  used: "bg-[#EAF3DE] text-[#27500A]",
  stop: "bg-[#FEE2E2] text-[#B91C1C]",
  old: "bg-[#F3F4F6] text-[#374151]",
};

function Glyph({ s }: { s: Shown }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {s === "ok" && (
        <>
          <circle cx="12" cy="12" r="10" />
          <path d="m9 12 2 2 4-4" />
        </>
      )}
      {s === "expired" && (
        <>
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </>
      )}
      {s === "used" && (
        <>
          <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </>
      )}
      {s === "stop" && (
        <>
          <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
          <path d="M12 9v4" />
          <path d="M12 17h.01" />
        </>
      )}
      {s === "old" && (
        <>
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </>
      )}
    </svg>
  );
}

function Email({ children }: { children: string }) {
  return (
    <strong dir="ltr" className="inline-block text-[#111827] [unicode-bidi:isolate]">
      {children}
    </strong>
  );
}

// "{e}" in a sentence becomes the bold email.
function withEmail(text: string, email: string) {
  const [a, b] = text.split("{e}");
  return (
    <>
      {a}
      <Email>{email}</Email>
      {b}
    </>
  );
}

export function EmailConfirmState({
  lang,
  initial,
  token,
  stop,
  root,
}: {
  lang: EmailChangeLang;
  initial: Shown | "run";
  token: string;
  stop: boolean;
  root: string; // "" on app.* hosts, "/broker" elsewhere
}) {
  const t = EMAIL_CHANGE_DICTS[lang];
  const [shown, setShown] = useState<Shown | "run">(initial);
  const [email, setEmail] = useState("");
  const ran = useRef(false);

  useEffect(() => {
    if (initial !== "run" || ran.current) return;
    ran.current = true;
    (stop ? openEmailChangeStopLink(token) : openEmailChangeLink(token))
      .then((r) => {
        setEmail(r.email);
        setShown(r.state);
      })
      .catch(() => setShown("old"));
  }, [initial, stop, token]);

  if (shown === "run") {
    return (
      <p role="status" className="m-0 flex items-center gap-2 text-[15px] text-[#4B5563]">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="animate-spin">
          <path d="M21 12a9 9 0 1 1-6.219-8.56" />
        </svg>
        {t.working}
      </p>
    );
  }

  const text = {
    ok: [t.okTitle, withEmail(t.okBody, email)],
    expired: [t.expiredTitle, t.expiredBody],
    used: [t.usedTitle, t.usedBody],
    old: [t.oldTitle, t.oldBody],
    stop: [t.stopTitle, withEmail(t.stopBody, email)],
  }[shown];
  const go = {
    ok: [t.signIn, `${root}/login`],
    used: [t.signIn, `${root}/login`],
    expired: [t.openProfile, `${root}/settings?tab=profile`],
    old: [t.openProfile, `${root}/settings?tab=profile`],
    stop: [t.changePassword, `${root}/forgot-password`],
  }[shown];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <span className={`flex h-12 w-12 items-center justify-center rounded-full ${TONE[shown]}`}>
          <Glyph s={shown} />
        </span>
        <h1 className="m-0 text-[26px] font-bold leading-[1.25] min-[900px]:text-[30px]">{text[0]}</h1>
        <p className="m-0 text-[15px] leading-[1.7] text-[#4B5563]">{text[1]}</p>
      </div>
      <a href={go[1] as string} className={brokerPrimaryButtonClass}>
        {go[0]}
      </a>
    </div>
  );
}
