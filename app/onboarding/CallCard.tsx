"use client";

// The set-up call in the account drawer (Claude Design OpsOnbCalls): when,
// language, mobile and booking day, Call and WhatsApp links, and Mark done,
// Mark missed and Reschedule, each with its own small form.

import { useState } from "react";
import { ONBOARDING_DICTS, type OnboardingLang } from "@/lib/onboarding-i18n";
import { CALL_TIMES, MISSED_WHY, callDays, callLabel, callState, dayLabel, dateText, fill, missedWhy, type Call } from "@/lib/onboarding-rules";
import { callDone, callMissed, callMove, type OnboardingPage } from "@/app/actions/onboarding";

type Dict = (typeof ONBOARDING_DICTS)["en"];

const btn =
  "box-border inline-flex h-10 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 text-[14px] font-semibold no-underline disabled:cursor-not-allowed disabled:opacity-60 max-[899px]:h-11";
const primary = `${btn} border-0 bg-[#54821C] text-white hover:text-white`;
const secondary = `${btn} border border-[#D1D5DB] bg-white text-[#111827] hover:text-[#111827]`;
const field = "box-border h-10 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-[15px] text-[#111827] max-[899px]:h-11";

export const CALL_TONE: Record<ReturnType<typeof callState>, string> = {
  done: "bg-[#F3F4F6] text-[#374151]",
  missed: "bg-[#FEE2E2] text-[#B91C1C]",
  today: "bg-[#DCFCE7] text-[#15803D]",
  booked: "bg-[#DBEAFE] text-[#1D4ED8]",
  passed: "bg-[#FEF3C7] text-[#92400E]",
};

function Svg({ size = 16, children }: { size?: number; children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      {children}
    </svg>
  );
}
export const PhoneIcon = ({ size = 16 }: { size?: number }) => (
  <Svg size={size}>
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />
  </Svg>
);
const ChatIcon = () => (
  <Svg>
    <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
  </Svg>
);
const CheckIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="10" />
    <path d="m9 12 2 2 4-4" />
  </Svg>
);
const CalIcon = () => (
  <Svg>
    <rect width="18" height="18" x="3" y="4" rx="2" />
    <path d="M16 2v4M8 2v4M3 10h18" />
  </Svg>
);

// "0100 123 4567" -> "201001234567" for wa.me; other numbers keep their digits.
export function intlDigits(mobile: string): string {
  const d = mobile.replace(/\D/g, "");
  return d.startsWith("0") ? `20${d.slice(1)}` : d;
}

export function CallCard({
  t,
  lang,
  brokerId,
  call,
  mobile,
  today,
  canAct,
  onData,
  onToast,
  onFail,
}: {
  t: Dict;
  lang: OnboardingLang;
  brokerId: string;
  call: Call | null;
  mobile: string;
  today: string;
  canAct: boolean;
  onData: (d: OnboardingPage) => void;
  onToast: (m: string) => void;
  onFail: () => void;
}) {
  const [form, setForm] = useState<"done" | "missed" | "res" | null>(null);
  const [note, setNote] = useState("");
  const [why, setWhy] = useState("");
  const [day, setDay] = useState(today);
  const [time, setTime] = useState("14:00");
  const [tell, setTell] = useState(true);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const st = call ? callState(call, today) : null;
  const days = callDays(today);

  function open(f: "done" | "missed" | "res") {
    setErr("");
    if (f === "done") setNote("");
    if (f === "missed") setWhy("");
    if (f === "res") {
      setDay(days.find((d) => d > today) ?? days[0]);
      setTime(call?.time && (CALL_TIMES as readonly string[]).includes(call.time) ? call.time : "14:00");
      setTell(true);
    }
    setForm(f);
  }

  async function run<T>(fn: () => Promise<T>, done: (r: T) => void) {
    if (busy) return;
    setBusy(true);
    try {
      done(await fn());
    } catch {
      onFail();
    }
    setBusy(false);
  }

  const saveDone = () =>
    run(
      () => callDone({ brokerId, note }),
      (r) => {
        if (!r.ok) return onFail();
        setForm(null);
        onData(r.data);
        onToast(t.tDone);
      },
    );
  const saveMissed = () => {
    if (!why) return setErr(t.errWhyPick);
    run(
      () => callMissed({ brokerId, why }),
      (r) => {
        if (!r.ok) return "error" in r && r.error === "why" ? setErr(t.errWhyPick) : onFail();
        setForm(null);
        onData(r.data);
        onToast(t.tMissed);
      },
    );
  };
  const saveRes = () =>
    run(
      () => callMove({ brokerId, day, time, tell }),
      (r) => {
        if (!r.ok) {
          if ("error" in r && r.error === "same") return setErr(t.errSameTime);
          if ("error" in r && r.error === "past") return setErr(t.errPastTime);
          return onFail();
        }
        setForm(null);
        onData(r.data);
        if (r.wa) window.open(r.wa, "_blank", "noopener,noreferrer");
        onToast(fill(r.wa ? t.tMovedTold : t.tMoved, { w: r.when }));
      },
    );

  const intl = intlDigits(mobile);

  return (
    <section className={`flex flex-col gap-3 rounded-xl border bg-white p-4 ${st === "missed" ? "border-[#FCA5A5]" : "border-[#E5E7EB]"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex text-[#54821C]">
          <PhoneIcon size={18} />
        </span>
        <strong className="text-[15px]">{t.callTitle}</strong>
        {call && st && <span className={`inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-[12px] font-bold ${CALL_TONE[st]}`}>{callLabel(call, today, lang)}</span>}
      </div>
      {call ? (
        <>
          <div className="grid grid-cols-2 gap-2.5 text-[14px]">
            <div>
              <div className="text-[13px] text-[#6B7280]">{t.callWhen}</div>
              <strong>
                {dayLabel(call.day, today, lang)} · {call.time}
              </strong>
            </div>
            <div>
              <div className="text-[13px] text-[#6B7280]">{t.callLang}</div>
              <strong>{call.lang === "ar" ? t.langAr : t.langEn}</strong>
            </div>
            <div>
              <div className="text-[13px] text-[#6B7280]">{t.callMobile}</div>
              <strong dir="ltr" className="inline-block [unicode-bidi:isolate]">
                {mobile}
              </strong>
            </div>
            <div>
              <div className="text-[13px] text-[#6B7280]">{t.callBookedOn}</div>
              <strong>{dateText(call.booked, lang)}</strong>
            </div>
          </div>
          <div className="rounded-lg bg-[#F9FAFB] px-3 py-2.5 text-[14px] leading-[1.6]">
            <div className="mb-0.5 text-[13px] text-[#6B7280]">{t.callNote}</div>
            {t.callNoNote}
          </div>
          {intl.length >= 8 && (
            <div className="flex flex-wrap gap-2">
              <a href={`tel:+${intl}`} className={secondary}>
                <PhoneIcon />
                {t.callBtn}
              </a>
              <a href={`https://wa.me/${intl}`} target="_blank" rel="noopener noreferrer" className={secondary}>
                <ChatIcon />
                {t.whatsappBtn}
              </a>
            </div>
          )}
          {canAct && st !== "done" && !form && (
            <div className="flex flex-wrap gap-2 border-t border-[#F3F4F6] pt-3">
              <button type="button" onClick={() => open("done")} className={primary}>
                <CheckIcon />
                {t.markDone}
              </button>
              {call.status === "booked" && (
                <button type="button" onClick={() => open("missed")} className={`${btn} border border-[#FCA5A5] bg-white text-[#B91C1C]`}>
                  {t.markMissed}
                </button>
              )}
              <button type="button" onClick={() => open("res")} className={secondary}>
                <CalIcon />
                {t.reschedule}
              </button>
            </div>
          )}
          {form === "done" && (
            <div className="flex flex-col gap-2 rounded-[10px] bg-[#F0FDF4] p-3">
              <label htmlFor="oc_dn" className="text-[14px] font-medium">
                {t.doneQ}
              </label>
              <textarea
                id="oc_dn"
                rows={3}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t.donePh}
                className="box-border w-full resize-y rounded-lg border border-[#D1D5DB] bg-white px-3 py-2.5 text-[15px] text-[#111827]"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setForm(null)} className={secondary}>
                  {t.back}
                </button>
                <button type="button" onClick={saveDone} disabled={busy} className={primary}>
                  {t.save}
                </button>
              </div>
            </div>
          )}
          {form === "missed" && (
            <div className="flex flex-col gap-2 rounded-[10px] bg-[#FEF2F2] p-3">
              <span id="oc_why" className="text-[14px] font-medium">
                {t.missedQ}
              </span>
              <div role="radiogroup" aria-labelledby="oc_why" className="flex flex-col gap-1.5">
                {MISSED_WHY.map((w) => (
                  <button
                    key={w}
                    type="button"
                    role="radio"
                    aria-checked={why === w}
                    onClick={() => {
                      setWhy(w);
                      setErr("");
                    }}
                    className="h-10 cursor-pointer rounded-lg border border-[#E5E7EB] bg-white px-3 text-start text-[14px] font-medium text-[#111827] aria-checked:border-[#54821C] aria-checked:bg-[#EAF3DE] aria-checked:font-semibold aria-checked:text-[#27500A] max-[899px]:h-11"
                  >
                    {missedWhy(w, t)}
                  </button>
                ))}
              </div>
              {err && (
                <span role="alert" className="text-[13px] text-[#B91C1C]">
                  {err}
                </span>
              )}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setForm(null)} className={secondary}>
                  {t.back}
                </button>
                <button type="button" onClick={saveMissed} disabled={busy} className={primary}>
                  {t.save}
                </button>
              </div>
            </div>
          )}
          {form === "res" && (
            <div className="flex flex-col gap-2.5 rounded-[10px] bg-[#F9FAFB] p-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="oc_rd" className="text-[14px] font-medium">
                    {t.resDay}
                  </label>
                  <select
                    id="oc_rd"
                    value={day}
                    onChange={(e) => {
                      setDay(e.target.value);
                      setErr("");
                    }}
                    className={field}
                  >
                    {days.map((d) => (
                      <option key={d} value={d}>
                        {dayLabel(d, today, lang)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="oc_rt" className="text-[14px] font-medium">
                    {t.resTime}
                  </label>
                  <select
                    id="oc_rt"
                    dir="ltr"
                    value={time}
                    onChange={(e) => {
                      setTime(e.target.value);
                      setErr("");
                    }}
                    className={field}
                  >
                    {CALL_TIMES.map((x) => (
                      <option key={x} value={x}>
                        {x}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2.5 text-[14px] font-medium text-[#111827] max-[899px]:min-h-11">
                <input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} className="h-[18px] w-[18px] flex-none accent-[#54821C]" />
                {t.resTell}
              </label>
              {err && (
                <span role="alert" className="text-[13px] text-[#B91C1C]">
                  {err}
                </span>
              )}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setForm(null)} className={secondary}>
                  {t.back}
                </button>
                <button type="button" onClick={saveRes} disabled={busy} className={primary}>
                  {t.saveTime}
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <p className="m-0 text-[14px] text-[#6B7280]">{t.noCall}</p>
      )}
    </section>
  );
}
