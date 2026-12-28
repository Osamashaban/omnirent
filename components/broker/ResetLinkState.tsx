"use client";

// The reset-password page when its link can't be used (Claude Design
// OwnerResetLink): expired, already used, broken (type your email), and
// "Check your email" once a new link is sent. Shown inside the broker
// sign-in layout, as designed.

import { useCallback, useState } from "react";
import { brokerResendResetLink } from "@/app/actions/broker-auth";
import { RESET_DICTS, RESET_LINKS_PER_HOUR, splitAround, type ResetLang } from "@/lib/reset-link-rules";
import { looksLikeEmail, normalizeEmail } from "@/lib/login-rules";
import { Toast } from "@/components/ops/Overlay";
import { brokerInputClass, brokerPrimaryButtonClass, brokerSecondaryButtonClass } from "@/components/broker/BrokerAuthShell";

type Shown = "expired" | "used" | "broken";

const link = "self-start text-[14px] font-semibold text-[#3B6D11] no-underline hover:text-[#27500A] max-[899px]:inline-flex max-[899px]:min-h-11 max-[899px]:items-center";

function Icon({ tone, children }: { tone: "amber" | "lime" | "red" | "green"; children: React.ReactNode }) {
  const bg = { amber: "bg-[#FEF3C7] text-[#92400E]", lime: "bg-[#EAF3DE] text-[#27500A]", red: "bg-[#FEE2E2] text-[#B91C1C]", green: "bg-[#DCFCE7] text-[#15803D]" }[tone];
  return (
    <span className={`flex h-12 w-12 items-center justify-center rounded-full ${bg}`}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
    </span>
  );
}

function Head({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      {icon}
      <h1 className="m-0 text-[26px] font-bold leading-[1.25] min-[900px]:text-[30px]">{title}</h1>
      <p className="m-0 text-[15px] leading-[1.7] text-[#4B5563]">{children}</p>
    </div>
  );
}

function Bold({ children }: { children: React.ReactNode }) {
  return (
    <strong dir="ltr" className="inline-block text-[#111827] [unicode-bidi:isolate]">
      {children}
    </strong>
  );
}

function Spin() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="animate-spin">
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}

export function ResetLinkState({ lang, initial, token, email, closeLabel }: { lang: ResetLang; initial: Shown; token: string; email: string; closeLabel: string }) {
  const t = RESET_DICTS[lang];
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [count, setCount] = useState(0);
  const [typed, setTyped] = useState("");
  const [emailError, setEmailError] = useState(false);
  const [alert, setAlert] = useState<{ kind: "warn" | "err"; text: string } | null>(null);
  const [toast, setToast] = useState("");
  const closeToast = useCallback(() => setToast(""), []);

  const fromTyped = initial === "broken";
  const target = fromTyped ? normalizeEmail(typed) : email;

  async function send() {
    if (busy) return;
    if (fromTyped && !sent && !looksLikeEmail(normalizeEmail(typed))) {
      setEmailError(true);
      return;
    }
    if (count >= RESET_LINKS_PER_HOUR) {
      setAlert({ kind: "warn", text: t.limit });
      return;
    }
    setBusy(true);
    setAlert(null);
    let result: Awaited<ReturnType<typeof brokerResendResetLink>> = "failed";
    try {
      result = await brokerResendResetLink(fromTyped ? "" : token, fromTyped ? target : "");
    } catch {
      result = "failed";
    }
    setBusy(false);
    if (result === "failed") return setAlert({ kind: "err", text: t.failed });
    if (result === "limit") {
      setCount(RESET_LINKS_PER_HOUR);
      return setAlert({ kind: "warn", text: t.limit });
    }
    const again = sent;
    setSent(true);
    setCount((n) => n + 1);
    if (again) setToast(t.resent);
  }

  const alertBox = alert ? (
    <div
      role="alert"
      className={`flex gap-2.5 rounded-[10px] px-3.5 py-3 text-[14px] leading-[1.6] ${
        alert.kind === "warn" ? "border border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]" : "border border-[#FCA5A5] bg-[#FEF2F2] text-[#7F1D1D]"
      }`}
    >
      <span className="mt-0.5 flex">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
          <path d="M12 9v4" />
          <path d="M12 17h.01" />
        </svg>
      </span>
      <span>{alert.text}</span>
    </div>
  ) : null;

  const sendButton = (primary: boolean, label: string) => (
    <button type="button" onClick={send} disabled={busy} aria-busy={busy} className={primary ? brokerPrimaryButtonClass : brokerSecondaryButtonClass}>
      {busy && <Spin />}
      {busy ? t.sending : label}
    </button>
  );
  const back = (
    <a href="/broker/login" className={link}>
      {t.backToSignIn}
    </a>
  );

  let body: React.ReactNode;
  if (sent) {
    const [before, after] = splitAround(fromTyped ? t.sentTyped : t.sentKnown);
    body = (
      <>
        <Head
          icon={
            <Icon tone="green">
              <rect width="20" height="16" x="2" y="4" rx="2" />
              <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
            </Icon>
          }
          title={t.sentTitle}
        >
          {before}
          <Bold>{target}</Bold>
          {after}
        </Head>
        {alertBox}
        {sendButton(false, t.sendAgain)}
        {back}
      </>
    );
  } else if (initial === "expired") {
    body = (
      <>
        <Head
          icon={
            <Icon tone="amber">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </Icon>
          }
          title={t.expiredTitle}
        >
          {t.expiredBody} <Bold>{email}</Bold>
        </Head>
        {alertBox}
        {sendButton(true, t.sendNew)}
        {back}
      </>
    );
  } else if (initial === "used") {
    body = (
      <>
        <Head
          icon={
            <Icon tone="lime">
              <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </Icon>
          }
          title={t.usedTitle}
        >
          {t.usedBody}
        </Head>
        {alertBox}
        <a href="/broker/login" className={brokerPrimaryButtonClass}>
          {t.signIn}
        </a>
        {sendButton(false, t.sendNew)}
      </>
    );
  } else {
    body = (
      <>
        <Head
          icon={
            <Icon tone="red">
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </Icon>
          }
          title={t.brokenTitle}
        >
          {t.brokenBody}
        </Head>
        {alertBox}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="rl_em" className="text-[14px] font-medium">
            {t.email}
          </label>
          <input
            id="rl_em"
            type="email"
            autoComplete="email"
            value={typed}
            maxLength={254}
            aria-invalid={emailError}
            aria-describedby={emailError ? "rl_em_err" : undefined}
            onChange={(e) => {
              setTyped(e.target.value);
              setEmailError(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") send();
            }}
            className={brokerInputClass}
          />
          {emailError && (
            <span id="rl_em_err" role="alert" className="text-[13px] text-[#B91C1C]">
              {t.emailError}
            </span>
          )}
        </div>
        {sendButton(true, t.sendNew)}
        {back}
      </>
    );
  }

  return (
    <div aria-live="polite" className="flex flex-col gap-4 min-[900px]:gap-5">
      {body}
      {toast && (
        <Toast onClose={closeToast} closeLabel={closeLabel}>
          {toast}
        </Toast>
      )}
    </div>
  );
}
