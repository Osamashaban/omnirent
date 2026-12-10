"use client";

// The set-password page when its link can't be used (Claude Design
// App_Set_Password, v96): expired (send a new link), sent, already used,
// broken, and too many requests. A card centred on the page, as designed.

import { useState } from "react";
import { brokerSendNewLink } from "@/app/actions/broker-auth";
import { LINK_DICTS, type LinkLang, type LinkState } from "@/lib/password-link-rules";
import { LogoMark, Wordmark } from "@/components/ops/Logo";

const btn = "box-border inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 text-[15px] font-semibold no-underline";
const primary = `${btn} border-0 bg-[#639922] text-white hover:text-white`;
const secondary = `${btn} border border-[#D1D5DB] bg-white text-[#111827]`;

function Svg({ children }: { children: React.ReactNode }) {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}
const Clock = () => (
  <Svg>
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </Svg>
);
const MailIcon = () => (
  <Svg>
    <rect width="20" height="16" x="2" y="4" rx="2" />
    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
  </Svg>
);
const Done = () => (
  <Svg>
    <circle cx="12" cy="12" r="10" />
    <path d="m9 12 2 2 4-4" />
  </Svg>
);
const Alert = () => (
  <Svg>
    <circle cx="12" cy="12" r="10" />
    <line x1="12" x2="12" y1="8" y2="12" />
    <line x1="12" x2="12.01" y1="16" y2="16" />
  </Svg>
);

const TONE = { amber: "bg-[#FEF3C7] text-[#92400E]", green: "bg-[#DCFCE7] text-[#15803D]", red: "bg-[#FEE2E2] text-[#B91C1C]" };

function Head({ tone, icon, title, children }: { tone: keyof typeof TONE; icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <>
      <span className={`flex h-14 w-14 items-center justify-center rounded-full ${TONE[tone]}`}>{icon}</span>
      <h1 className="m-0 text-[24px] font-bold leading-[1.3]">{title}</h1>
      <p className="m-0 text-[15px] leading-[1.6] text-[#4B5563]">{children}</p>
    </>
  );
}

export function PasswordLinkState({
  lang,
  initial,
  token,
  email,
  whatsapp,
}: {
  lang: LinkLang;
  initial: LinkState;
  token: string;
  email: string;
  whatsapp: string;
}) {
  const t = LINK_DICTS[lang];
  const [st, setSt] = useState<LinkState>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);

  async function resend() {
    if (busy) return;
    setBusy(true);
    setErr(false);
    try {
      const r = await brokerSendNewLink(token);
      setSt(r === "sent" ? "sent" : r === "limit" ? "limit" : r === "used" ? "used" : "invalid");
    } catch {
      setErr(true);
    }
    setBusy(false);
  }
  const signIn = (
    <a href="/broker/login" className={primary}>
      {t.signIn}
    </a>
  );

  return (
    <div
      lang={lang}
      dir={lang === "ar" ? "rtl" : "ltr"}
      className="box-border flex min-h-screen flex-col items-center gap-6 bg-[#F9FAFB] px-4 py-6 text-[#111827] [font-family:var(--font-outfit),var(--font-plex-arabic),sans-serif] min-[900px]:px-6 min-[900px]:py-10"
    >
      <div className="flex items-center gap-2.5">
        <LogoMark size={30} />
        <Wordmark className="text-[19px]" />
      </div>
      <main aria-live="polite" className="box-border flex w-full max-w-[440px] flex-col gap-[18px] rounded-2xl border border-[#E5E7EB] bg-white px-5 py-6 min-[900px]:p-8">
        <div className="flex flex-col items-center gap-3.5 text-center">
          {st === "expired" ? (
            <>
              <Head tone="amber" icon={<Clock />} title={t.expiredTitle}>
                {t.expiredBody}{" "}
                <strong dir="ltr">{email}</strong>
              </Head>
              <button type="button" onClick={resend} aria-busy={busy} className={primary}>
                {busy ? (
                  <>
                    <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/50 border-t-white" />
                    {t.sending}
                  </>
                ) : (
                  t.sendNew
                )}
              </button>
              <p className="m-0 text-[14px] text-[#4B5563]">
                {t.orCode}{" "}
                <a href="/broker/login" className="font-semibold text-[#3B6D11]">
                  {t.signIn}
                </a>
              </p>
            </>
          ) : null}
          {st === "sent" ? (
            <>
              <Head tone="green" icon={<MailIcon />} title={t.sentTitle}>
                {t.sentBefore} <strong dir="ltr">{email}</strong> {t.sentAfter}
              </Head>
              <button type="button" onClick={resend} disabled={busy} aria-busy={busy} className={secondary}>
                {t.sendAgain}
              </button>
            </>
          ) : null}
          {st === "used" ? (
            <>
              <Head tone="green" icon={<Done />} title={t.usedTitle}>
                {t.usedBody}
              </Head>
              {signIn}
              <a href="/broker/forgot-password" className="text-[14px] font-semibold text-[#3B6D11]">
                {t.forgot}
              </a>
            </>
          ) : null}
          {st === "invalid" ? (
            <>
              <Head tone="red" icon={<Alert />} title={t.invalidTitle}>
                {t.invalidBody}
              </Head>
              {signIn}
            </>
          ) : null}
          {st === "limit" ? (
            <>
              <Head tone="amber" icon={<Clock />} title={t.limitTitle}>
                {t.limitBody}
              </Head>
              {signIn}
            </>
          ) : null}
          {err ? (
            <span role="alert" className="text-[13px] text-[#B91C1C]">
              {t.failed}
            </span>
          ) : null}
        </div>
      </main>
      {whatsapp ? (
        <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">
          {t.help}{" "}
          <a href={`https://wa.me/${whatsapp.replace(/\D/g, "").replace(/^0/, "20")}`} dir="ltr" className="font-semibold text-[#4B5563] no-underline">
            {whatsapp}
          </a>
        </p>
      ) : null}
    </div>
  );
}
