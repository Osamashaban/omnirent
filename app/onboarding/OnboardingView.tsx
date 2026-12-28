"use client";

// Ops › Onboarding (Claude Design Ops_Onboarding, v96): new accounts from
// sign-up until 10 days after going live, with what each needs today, the
// account drawer, and the check-in, offline payment and extend-trial dialogs.
// A table on desktop, cards on phones.

import { useCallback, useEffect, useMemo, useState } from "react";
import { Toast } from "@/components/ops/Overlay";
import { ONBOARDING_DICTS, type OnboardingLang } from "@/lib/onboarding-i18n";
import {
  EXTENSIONS,
  KINDS,
  METHODS,
  OUTCOMES,
  PERIODS,
  TABS,
  checkCheckin,
  checkPayment,
  checkinLabel,
  counts,
  callCounts,
  callShort,
  callState,
  dateText,
  defaultKind,
  extendedTrialEnd,
  fill,
  inTab,
  info,
  matches,
  metaText,
  num,
  paidPeriod,
  egp,
  expectedFor,
  toCents,
  stepText,
  stepWidth,
  trialText,
  trialTone,
  type CheckinErrors,
  type CheckinState,
  type Info,
  type PaymentErrors,
  type Tab,
  type Tone,
} from "@/lib/onboarding-rules";
import type { AccountView } from "@/lib/onboarding-data";
import { extendTrial, logCheckin, recordPayment, setTeamOwner, voidOfflinePayment, type OnboardingPage } from "@/app/actions/onboarding";
import { CALL_TONE, CallCard, PhoneIcon } from "./CallCard";

type Dict = (typeof ONBOARDING_DICTS)["en"];

const btn = "inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 font-semibold disabled:cursor-not-allowed disabled:opacity-60";
const primary = `${btn} h-11 border-0 bg-[#54821C] text-[15px] text-white`;
const secondary = `${btn} h-11 border border-[#D1D5DB] bg-white text-[15px] text-[#111827]`;
const rowBtn = `${btn} h-9 border border-[#D1D5DB] bg-white px-3 text-[13px] text-[#111827]`;
const pill = "inline-block whitespace-nowrap rounded-full px-2 py-[3px] text-[12px] font-bold";
const pillWrap = "inline-block whitespace-normal rounded-lg px-2 py-[3px] text-[12px] font-bold leading-[1.4]";
const card = "rounded-xl border border-[#E5E7EB] bg-white";
const input = "box-border h-11 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-[15px] text-[#111827]";
const chip =
  "h-10 cursor-pointer rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-[14px] font-medium text-[#111827] aria-pressed:border-[#54821C] aria-pressed:bg-[#EAF3DE] aria-pressed:font-semibold aria-pressed:text-[#27500A]";

const CI_STYLE: Record<CheckinState, string> = {
  done: "bg-[#DCFCE7] text-[#15803D]",
  missed: "bg-[#FEF3C7] text-[#92400E]",
  today: "bg-[#DBEAFE] text-[#1D4ED8]",
  overdue: "bg-[#FEE2E2] text-[#B91C1C]",
  later: "bg-[#F3F4F6] text-[#4B5563]",
  na: "bg-[#F3F4F6] text-[#6B7280]",
};
const TONE: Record<Tone, string> = {
  paid: "bg-[#DCFCE7] text-[#15803D]",
  paused: "bg-[#FEE2E2] text-[#B91C1C]",
  ending: "bg-[#FEF3C7] text-[#92400E]",
  plain: "bg-[#F3F4F6] text-[#374151]",
};

function Svg({ size = 18, children }: { size?: number; children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      {children}
    </svg>
  );
}
const SearchIcon = () => (
  <Svg>
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3" />
  </Svg>
);
const CircleCheck = ({ size = 18 }: { size?: number }) => (
  <Svg size={size}>
    <circle cx="12" cy="12" r="10" />
    <path d="m9 12 2 2 4-4" />
  </Svg>
);
const XIcon = () => (
  <Svg size={20}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </Svg>
);

type Dlg = null | { k: "log"; id: string } | { k: "pay"; id: string } | { k: "ext"; id: string } | { k: "void"; id: string; pid: string };

export function OnboardingView({
  lang,
  initial,
  openId = null,
  canAct = true,
  canPay = true,
}: {
  lang: OnboardingLang;
  initial: OnboardingPage;
  openId?: string | null;
  // Design v106: "view" roles see the page without its buttons.
  canAct?: boolean;
  canPay?: boolean;
}) {
  const t = ONBOARDING_DICTS[lang];
  const [data, setData] = useState(initial);
  useEffect(() => setData(initial), [initial]);
  const [tab, setTab] = useState<Tab>(openId ? "all" : "action");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(openId);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [toast, setToast] = useState("");
  const closeToast = useCallback(() => setToast(""), []);

  const list = useMemo(() => data.accounts.map((a) => ({ a, i: info(a, data.today, t) })), [data, t]);
  const c = useMemo(() => counts(list, data.today), [list, data.today]);
  const cc = useMemo(() => callCounts(list, data.today), [list, data.today]);
  const callKey = (x: { a: { call?: { status: string; day: string; time: string } | null } }) =>
    `${x.a.call?.status === "missed" ? "0" : "1"}${x.a.call?.day ?? ""}${x.a.call?.time ?? ""}`;
  const shown = list
    .filter((x) => inTab(tab, x.a, x.i) && matches(x.a, q))
    .sort((x, y) =>
      tab === "calls"
        ? callKey(x).localeCompare(callKey(y))
        : Number(y.i.needs) - Number(x.i.needs) || (y.a.signed < x.a.signed ? -1 : y.a.signed > x.a.signed ? 1 : 0),
    );
  const ownerName = (id: string | null) => data.owners.find((o) => o.id === id)?.name ?? null;
  const openOne = list.find((x) => x.a.id === open) ?? null;
  const dlgOne = dlg ? (list.find((x) => x.a.id === dlg.id) ?? null) : null;

  const tabLabels: Record<Tab, string> = { action: t.tabAction, calls: t.tabCalls, setup: t.tabSetup, first10: t.tabFirst10, trial: t.tabTrial, all: t.tabAll };
  const callsEmpty = tab === "calls" && !q;
  const emptyTitle = callsEmpty ? t.emptyCallsTitle : list.length === 0 ? t.emptyTitleNone : t.emptyTitle;
  const emptyText = callsEmpty ? t.emptyCallsText : list.length === 0 ? t.emptyNone : q ? t.emptySearch : t.emptyTab;

  const rowActs = (i: Info) => (i.acts.length ? i.acts.join(" · ") : t.nothingNow);

  return (
    <>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2.5">
        <div className="flex flex-[1_1_300px] flex-col gap-1.5">
          <h1 className="m-0 text-[22px] font-bold min-[900px]:text-[28px]">{t.title}</h1>
          <p className="m-0 text-[15px] leading-[1.6] text-[#4B5563]">{t.lead}</p>
        </div>
        <span className="text-[14px] text-[#4B5563]">{fill(t.today, { d: dateText(data.today, lang) })}</span>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
        {(
          [
            [t.kCallsToday, cc.today, false],
            [t.kCallsMissed, cc.missed, cc.missed > 0],
            [t.kAct, c.act, true],
            [t.kNew, c.fresh, false],
            [t.kLive, c.live, false],
            [t.kPaid, c.paid, false],
          ] as const
        ).map(([k, v, warn]) => (
          <div key={k} className={`${card} flex flex-col gap-1 px-4 py-3.5`}>
            <span className="text-[13px] text-[#4B5563]">{k}</span>
            <span className={`text-[24px] font-bold ${warn ? "text-[#B45309]" : ""}`}>{num(v)}</span>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
        <div role="tablist" className="flex flex-auto gap-5 overflow-x-auto border-b border-[#E5E7EB]">
          {TABS.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`flex h-11 cursor-pointer items-center gap-2 whitespace-nowrap border-0 border-b-2 bg-transparent px-0.5 text-[15px] ${tab === k ? "border-[#54821C] font-bold text-[#111827]" : "border-transparent font-medium text-[#4B5563]"}`}
            >
              {tabLabels[k]}
              <span className="rounded-full bg-[#F3F4F6] px-2 py-px text-[12px] font-bold text-[#374151]">{num(c.tabs[k])}</span>
            </button>
          ))}
        </div>
        <label className="relative flex flex-[0_1_300px] items-center max-[899px]:flex-auto">
          <span className="absolute start-3 flex text-[#6B7280]">
            <SearchIcon />
          </span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label={t.search} placeholder={t.search} className={`${input} h-10 ps-10 pe-3 text-[14px]`} />
        </label>
      </div>

      {shown.length && tab === "calls" ? (
        <CallsList t={t} lang={lang} today={data.today} rows={shown.map((x) => x.a)} ownerName={ownerName} onOpen={setOpen} />
      ) : shown.length ? (
        <>
          <div className={`${card} overflow-x-auto max-[899px]:hidden`}>
            <table className="w-full min-w-[1000px] border-collapse text-[14px]">
              <thead>
                <tr className="bg-[#F9FAFB] text-[#4B5563]">
                  {[t.colAccount, t.colSetup, t.colTrial, t.colDay2, t.colDay9, t.colNeeded, t.colOwner].map((h, k) => (
                    <th key={h} scope="col" className={`p-3 text-start font-semibold ${k === 0 ? "ps-4" : ""}`}>
                      {h}
                    </th>
                  ))}
                  <th scope="col" className="p-3 text-start font-semibold">
                    <span className="sr-only">{t.colActions}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map(({ a, i }) => {
                  const who = ownerName(a.ownerId);
                  return (
                    <tr key={a.id} className="border-t border-[#F3F4F6] align-top">
                      <td className="min-w-[190px] py-3.5 pe-3 ps-4">
                        <button type="button" onClick={() => setOpen(a.id)} className="cursor-pointer border-0 bg-transparent p-0 text-start text-[14px] font-bold text-[#3B6D11] underline">
                          {a.name}
                        </button>
                        <div className="text-[13px] text-[#374151]">
                          {a.owner} · <span dir="ltr" className="whitespace-nowrap">{a.mobile}</span>
                        </div>
                        <div className="text-[12px] text-[#6B7280]">{metaText(a, lang)}</div>
                        <div className="text-[12px] text-[#6B7280]">{fill(t.signed, { d: dateText(a.signed, lang) })}</div>
                      </td>
                      <td className="min-w-[150px] px-3 py-3.5">
                        <div className="text-[13px] font-semibold">{stepText(a, i, lang)}</div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#E5E7EB]">
                          <div className="h-full bg-[#54821C]" style={{ width: `${stepWidth(a)}%` }} />
                        </div>
                      </td>
                      <td className="min-w-[130px] px-3 py-3.5">
                        <span className={`${pillWrap} ${TONE[trialTone(i)]}`}>{trialText(a, i, lang)}</span>
                      </td>
                      <td className="px-3 py-3.5">
                        <span className={`${pill} ${CI_STYLE[i.c2]}`}>{checkinLabel(i.c2, t)}</span>
                      </td>
                      <td className="px-3 py-3.5">
                        <span className={`${pill} ${CI_STYLE[i.c9]}`}>{checkinLabel(i.c9, t)}</span>
                      </td>
                      <td className={`max-w-[220px] px-3 py-3.5 text-[13px] leading-normal ${i.needs ? "font-semibold text-[#B45309]" : "text-[#6B7280]"}`}>{rowActs(i)}</td>
                      <td className={`px-3 py-3.5 text-[13px] ${who ? "text-[#111827]" : "text-[#B91C1C]"}`}>{who ?? t.unassigned}</td>
                      <td className="py-3.5 pe-4 ps-3">
                        <div className="flex flex-col items-stretch gap-1.5">
                          {canAct ? (
                            <button type="button" aria-label={t.logCheckin} onClick={() => setDlg({ k: "log", id: a.id })} className={rowBtn}>
                              {t.rowCheckin}
                            </button>
                          ) : null}
                          {canPay ? (
                            <button type="button" aria-label={t.recordPayment} onClick={() => setDlg({ k: "pay", id: a.id })} className={rowBtn}>
                              {t.rowPayment}
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ul className="m-0 flex flex-col gap-2.5 p-0 min-[900px]:hidden">
            {shown.map(({ a, i }) => (
              <li key={a.id} className={`${card} flex list-none flex-col gap-2 p-3.5`}>
                <button type="button" onClick={() => setOpen(a.id)} className="cursor-pointer border-0 bg-transparent p-0 text-start text-[16px] font-bold text-[#3B6D11] underline">
                  {a.name}
                </button>
                <span className="text-[13px] text-[#374151]">
                  {a.owner} · <span dir="ltr" className="whitespace-nowrap">{a.mobile}</span>
                </span>
                <span className="text-[12px] text-[#6B7280]">{metaText(a, lang)}</span>
                <div className="text-[13px] font-semibold">{stepText(a, i, lang)}</div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[#E5E7EB]">
                  <div className="h-full bg-[#54821C]" style={{ width: `${stepWidth(a)}%` }} />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className={`${pillWrap} ${TONE[trialTone(i)]}`}>{trialText(a, i, lang)}</span>
                  <span className={`${pill} ${CI_STYLE[i.c2]}`}>{fill(t.day2, { s: checkinLabel(i.c2, t) })}</span>
                  <span className={`${pill} ${CI_STYLE[i.c9]}`}>{fill(t.day9, { s: checkinLabel(i.c9, t) })}</span>
                </div>
                <span className={`text-[13px] leading-normal ${i.needs ? "font-semibold text-[#B45309]" : "text-[#6B7280]"}`}>{rowActs(i)}</span>
                <div className="grid grid-cols-2 gap-2">
                  {canAct ? (
                    <button type="button" onClick={() => setDlg({ k: "log", id: a.id })} className={`${rowBtn} h-11`}>
                      {t.logCheckin}
                    </button>
                  ) : null}
                  {canPay ? (
                    <button type="button" onClick={() => setDlg({ k: "pay", id: a.id })} className={`${rowBtn} h-11`}>
                      {t.recordPayment}
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className={`${card} flex flex-col items-center gap-2.5 border-dashed px-6 py-11 text-center`}>
          <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#EAF3DE] text-[#3B6D11]">
            <CircleCheck size={24} />
          </span>
          <h2 className="m-0 text-[19px] font-bold">{emptyTitle}</h2>
          <p className="m-0 max-w-[460px] text-[15px] leading-[1.6] text-[#4B5563]">{emptyText}</p>
        </div>
      )}

      {openOne ? (
        <AccountDrawer
          t={t}
          lang={lang}
          a={openOne.a}
          i={openOne.i}
          owners={data.owners}
          canAct={canAct}
          canPay={canPay}
          today={data.today}
          onData={setData}
          onToast={setToast}
          onVoid={(pid) => setDlg({ k: "void", id: openOne.a.id, pid })}
          onClose={() => setOpen(null)}
          onLog={() => setDlg({ k: "log", id: openOne.a.id })}
          onPay={() => setDlg({ k: "pay", id: openOne.a.id })}
          onExtend={() => setDlg({ k: "ext", id: openOne.a.id })}
          onOwner={async (ownerId) => {
            const r = await setTeamOwner({ brokerId: openOne.a.id, ownerId });
            if (r.ok) {
              setData(r.data);
              setToast(t.ownerChanged);
            } else setToast(t.failed);
          }}
        />
      ) : null}

      {dlg && dlgOne && dlg.k === "log" ? (
        <LogDialog
          t={t}
          a={dlgOne.a}
          i={dlgOne.i}
          onClose={() => setDlg(null)}
          onDone={(d) => {
            setData(d);
            setDlg(null);
            setToast(t.checkinSaved);
          }}
          onFail={() => setToast(t.failed)}
        />
      ) : null}
      {dlg && dlgOne && dlg.k === "pay" ? (
        <PayDialog
          t={t}
          lang={lang}
          a={dlgOne.a}
          i={dlgOne.i}
          today={data.today}
          plans={data.plans}
          annualDiscountPercent={data.annualDiscountPercent}
          onClose={() => setDlg(null)}
          onDone={(d, wasPaused, receipt) => {
            setData(d);
            setDlg(null);
            const sent = receipt === "sent" ? t.paidSent : receipt === "failed" ? t.paidSendFailed : t.paidNotSent;
            setToast(wasPaused ? `${sent} ${t.paidSavedPaused}` : sent);
          }}
          onFail={() => setToast(t.failed)}
        />
      ) : null}
      {dlg && dlgOne && dlg.k === "void" ? (
        <VoidDialog
          t={t}
          brokerId={dlgOne.a.id}
          paymentId={dlg.pid}
          onClose={() => setDlg(null)}
          onDone={(d) => {
            setData(d);
            setDlg(null);
            setToast(t.voidDone);
          }}
          onFail={() => setToast(t.failed)}
        />
      ) : null}

      {data.log.length ? (
        <section aria-labelledby="pay-log" className={`${card} flex flex-col gap-2 p-4`}>
          <h2 id="pay-log" className="m-0 text-[16px] font-bold">
            {t.activityLog}
          </h2>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {data.log.map((l, k) => (
              <li key={k} className="text-[14px] leading-normal text-[#374151]">
                <span className="text-[#6B7280]">{dateText(l.d, lang)} · </span>
                <span className="font-semibold">{l.w}</span> · {l.t}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {dlg && dlgOne && dlg.k === "ext" ? (
        <ExtendDialog
          t={t}
          lang={lang}
          a={dlgOne.a}
          today={data.today}
          onClose={() => setDlg(null)}
          onDone={(d, wasPaused) => {
            setData(d);
            setDlg(null);
            setToast(wasPaused ? t.extendedPaused : t.extended);
          }}
          onFail={() => setToast(t.failed)}
        />
      ) : null}

      {toast ? (
        <Toast onClose={closeToast} closeLabel={t.close} place="content">
          {toast}
        </Toast>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------

function useEscape(onClose: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
}

function AccountDrawer({
  t,
  lang,
  a,
  i,
  owners,
  canAct,
  canPay,
  today,
  onData,
  onToast,
  onVoid,
  onClose,
  onLog,
  onPay,
  onExtend,
  onOwner,
}: {
  t: Dict;
  lang: OnboardingLang;
  a: AccountView;
  i: Info;
  owners: { id: string; name: string }[];
  canAct: boolean;
  canPay: boolean;
  today: string;
  onData: (d: OnboardingPage) => void;
  onToast: (m: string) => void;
  onVoid: (paymentId: string) => void;
  onClose: () => void;
  onLog: () => void;
  onPay: () => void;
  onExtend: () => void;
  onOwner: (id: string | null) => void;
}) {
  useEscape(onClose);
  const notes = [...a.notes].reverse();
  return (
    <div className="fixed inset-0 z-[45] flex justify-end bg-[rgba(17,24,39,0.35)]" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={a.name}
        onClick={(e) => e.stopPropagation()}
        className="box-border flex h-full w-[480px] max-w-full flex-col overflow-y-auto bg-white shadow-[-8px_0_30px_rgba(0,0,0,0.15)] rtl:shadow-[8px_0_30px_rgba(0,0,0,0.15)]"
      >
        <div className="flex items-start gap-3 border-b border-[#E5E7EB] px-5 py-[18px]">
          <div className="flex flex-1 flex-col gap-0.5">
            <h2 className="m-0 text-[20px] font-bold">{a.name}</h2>
            <span className="text-[14px] text-[#374151]">
              {a.owner} · <span dir="ltr" className="whitespace-nowrap">{a.mobile}</span>
            </span>
            <span className="text-[13px] text-[#6B7280]">{metaText(a, lang)}</span>
          </div>
          <button type="button" onClick={onClose} aria-label={t.close} className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-[#4B5563]">
            <XIcon />
          </button>
        </div>
        <div className="flex flex-col gap-[18px] px-5 py-[18px]">
          <CallCard
            key={a.id}
            t={t}
            lang={lang}
            brokerId={a.id}
            call={a.call ?? null}
            mobile={a.mobile}
            today={today}
            canAct={canAct}
            onData={onData}
            onToast={onToast}
            onFail={() => onToast(t.failed)}
          />
          <div role="note" className="rounded-[10px] bg-[#FFFBEB] px-3.5 py-3 text-[14px] leading-normal text-[#92400E]">
            <strong>{t.needed}</strong> {i.acts.length ? i.acts.join(" · ") : t.nothingNow}
          </div>
          <div className="grid grid-cols-2 gap-3 text-[14px]">
            <div>
              <div className="text-[13px] text-[#6B7280]">{t.dSigned}</div>
              <div className="font-semibold">{dateText(a.signed, lang)}</div>
            </div>
            <div>
              <div className="text-[13px] text-[#6B7280]">{t.dLive}</div>
              <div className="font-semibold">{a.live ? dateText(a.live, lang) : t.notYet}</div>
            </div>
            <div className="col-span-2">
              <div className="text-[13px] text-[#6B7280]">{t.dTrial}</div>
              <span className={`${pillWrap} mt-1 ${TONE[trialTone(i)]}`}>{trialText(a, i, lang)}</span>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="who" className="text-[14px] font-semibold">
              {t.teamOwner}
            </label>
            <select id="who" value={a.ownerId ?? ""} disabled={!canAct} onChange={(e) => onOwner(e.target.value || null)} className={input}>
              <option value="">{t.unassigned}</option>
              {owners.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <h3 className="m-0 mb-2 text-[15px] font-bold">{t.setupSteps}</h3>
            <ol className="m-0 flex flex-col gap-1.5 p-0">
              {t.steps.map((s, k) => {
                const done = !!a.live || k < a.step;
                const cur = !a.live && k === a.step;
                return (
                  <li key={s} className={`flex list-none gap-2 text-[14px] ${cur ? "font-bold" : "font-normal"}`}>
                    <span className={`flex ${done ? "text-[#15803D]" : cur ? "text-[#1D4ED8]" : "text-[#D1D5DB]"}`}>
                      <CircleCheck />
                    </span>
                    {s}
                  </li>
                );
              })}
            </ol>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <span className={`${pill} ${CI_STYLE[i.c2]}`}>{fill(t.day2, { s: checkinLabel(i.c2, t) })}</span>
            <span className={`${pill} ${CI_STYLE[i.c9]}`}>{fill(t.day9, { s: checkinLabel(i.c9, t) })}</span>
          </div>
          <div>
            <h3 className="m-0 mb-2 text-[15px] font-bold">{t.paymentsTitle}</h3>
            {!canPay ? <p className="m-0 mb-2 text-[13px] text-[#6B7280]">{t.viewOnly}</p> : null}
            {a.payments.length ? (
              <ul className="m-0 flex flex-col gap-2 p-0">
                {a.payments.map((p) => (
                  <li key={p.id} className={`flex list-none items-start gap-3 rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-[14px] leading-normal ${p.voided ? "bg-[#F9FAFB] text-[#6B7280]" : "bg-white"}`}>
                    <div className="flex flex-1 flex-col gap-0.5">
                      <span className={p.voided ? "font-semibold line-through" : "font-semibold"}>
                        {p.amount} · <span dir="ltr">{p.ref || "–"}</span>
                      </span>
                      <span className="text-[13px] text-[#6B7280]">
                        {fill(t.receiptPer, { m: num(p.months), u: num(p.units), uu: a.hostel ? t.unitsBed : t.unitsApt, p: p.plan })}
                      </span>
                      {p.why ? <span className="text-[13px] text-[#92400E]">{p.why}</span> : null}
                      {p.voided ? <span className="text-[13px] font-semibold text-[#B91C1C]">{fill(t.voided, { r: p.voidReason })}</span> : null}
                    </div>
                    {canPay && !p.voided ? (
                      <button type="button" aria-label={fill(t.voidAria, { r: p.ref || p.amount })} onClick={() => onVoid(p.id)} className={`${rowBtn} text-[#B91C1C]`}>
                        {t.voidBtn}
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 text-[14px] text-[#6B7280]">{t.noPayments}</p>
            )}
          </div>
          <div>
            <h3 className="m-0 mb-2 text-[15px] font-bold">{t.notes}</h3>
            {notes.length ? (
              <ul className="m-0 flex flex-col gap-2 p-0">
                {notes.map((n, k) => (
                  <li key={k} className="list-none rounded-lg bg-[#F9FAFB] px-3 py-2.5 text-[14px] leading-normal">
                    <div className="text-[12px] text-[#6B7280]">{dateText(n.d, lang)}</div>
                    {n.t}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 text-[14px] text-[#6B7280]">{t.noNotes}</p>
            )}
          </div>
        </div>
        <div className="mt-auto flex flex-wrap gap-2 border-t border-[#E5E7EB] px-5 py-4">
          {canAct ? (
            <button type="button" onClick={onLog} className={primary}>
              {t.logCheckin}
            </button>
          ) : null}
          {canPay ? (
            <button type="button" onClick={onPay} className={secondary}>
              {t.recordPayment}
            </button>
          ) : null}
          {canAct && !i.paid ? (
            <button type="button" onClick={onExtend} className={secondary}>
              {t.extendTrial}
            </button>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function Modal({ label, width, closeLabel, onClose, children }: { label: string; width: string; closeLabel: string; onClose: () => void; children: React.ReactNode }) {
  useEscape(onClose);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[rgba(17,24,39,0.45)] pt-4 min-[900px]:pt-[90px]" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
        className={`mb-6 box-border max-w-[calc(100%-24px)] overflow-hidden rounded-2xl bg-white shadow-[0_24px_60px_rgba(0,0,0,0.3)] ${width}`}
      >
        <div className="flex items-start gap-3 border-b border-[#E5E7EB] px-5 py-[18px]">
          <h2 className="m-0 flex-1 text-[18px] font-bold leading-[1.4]">{label}</h2>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-[#4B5563]">
            <XIcon />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

function Err({ children }: { children?: string }) {
  return children ? (
    <span role="alert" className="text-[13px] text-[#B91C1C]">
      {children}
    </span>
  ) : null;
}

function Chips<K extends string>({ legend, items, value, onPick, error }: { legend: string; items: [K, string][]; value: string; onPick: (k: K) => void; error?: string }) {
  return (
    <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
      <legend className="pb-2 text-[14px] font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {items.map(([k, l]) => (
          <button key={k} type="button" aria-pressed={value === k} onClick={() => onPick(k)} className={chip}>
            {l}
          </button>
        ))}
      </div>
      <Err>{error}</Err>
    </fieldset>
  );
}

function Footer({ go, label, cancel, busy, onClose }: { go: () => void; label: string; cancel: string; busy: boolean; onClose: () => void }) {
  return (
    <div className="flex flex-wrap gap-2.5 border-t border-[#E5E7EB] px-5 py-4">
      <button type="button" onClick={go} disabled={busy} aria-busy={busy} className={`${primary} flex-1`}>
        {label}
      </button>
      <button type="button" onClick={onClose} className={secondary}>
        {cancel}
      </button>
    </div>
  );
}

function LogDialog({ t, a, i, onClose, onDone, onFail }: { t: Dict; a: AccountView; i: Info; onClose: () => void; onDone: (d: OnboardingPage) => void; onFail: () => void }) {
  const [f, setF] = useState({ kind: defaultKind(i) as string, out: "", note: "" });
  const [e, setE] = useState<CheckinErrors>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    setE((x) => ({ ...x, [k]: undefined }));
  };
  async function go() {
    const errors = checkCheckin(f, t);
    if (Object.keys(errors).length) return setE(errors);
    setBusy(true);
    const r = await logCheckin({ brokerId: a.id, ...f });
    setBusy(false);
    if (r.ok) return onDone(r.data);
    if ("errors" in r) return setE(r.errors);
    onFail();
  }
  const kinds: [string, string][] = KINDS.map((k) => [k, { d2: t.kindD2, d9: t.kindD9, other: t.kindOther }[k]]);
  const outs: [string, string][] = OUTCOMES.map((k) => [k, { ok: t.outOk, help: t.outHelp, noans: t.outNoans }[k]]);
  return (
    <Modal label={fill(t.logTitle, { n: a.name })} width="w-[540px]" closeLabel={t.close} onClose={onClose}>
      <div className="flex flex-col gap-4 p-5">
        <Chips legend={t.ciKind} items={kinds} value={f.kind} onPick={(k) => set("kind", k)} error={e.kind} />
        <Chips legend={t.outcome} items={outs} value={f.out} onPick={(k) => set("out", k)} error={e.out} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="note" className="text-[14px] font-semibold">
            {t.note}
          </label>
          <textarea id="note" rows={3} maxLength={1000} value={f.note} onChange={(ev) => set("note", ev.target.value)} className={`${input} h-auto resize-y px-3 py-2.5`} />
          {f.out === "help" ? <span className="text-[13px] text-[#6B7280]">{t.noteHelp}</span> : null}
          <Err>{e.note}</Err>
        </div>
      </div>
      <Footer go={go} label={t.save} cancel={t.cancel} busy={busy} onClose={onClose} />
    </Modal>
  );
}

function PayDialog({
  t,
  lang,
  a,
  i,
  today,
  plans,
  annualDiscountPercent,
  onClose,
  onDone,
  onFail,
}: {
  t: Dict;
  lang: OnboardingLang;
  a: AccountView;
  i: Info;
  today: string;
  plans: { id: string; name: string; unit: string; price: number | null }[];
  annualDiscountPercent: number;
  onClose: () => void;
  onDone: (d: OnboardingPage, wasPaused: boolean, receipt: "sent" | "off" | "failed") => void;
  onFail: () => void;
}) {
  const [f, setF] = useState({ plan: a.plan, units: String(a.units || ""), months: "6", amount: "", paidOn: today, method: "", ref: "", why: "" });
  const [wa, setWa] = useState(false);
  const waOk = a.waPlan && a.rcptWa;
  const [e, setE] = useState<PaymentErrors>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    setE((x) => ({ ...x, [k]: undefined }));
  };
  const months = Number(f.months) || 0;
  const until = months ? paidPeriod(a, months, today).until : null;
  // Design v106 (OpsPaySafe): plan price x units x months, less the annual
  // discount for 12 months.
  const plan = plans.find((p) => p.id === f.plan);
  const prices = plans.map((p) => ({ id: p.id, pricePerUnit: p.price }));
  const expected = expectedFor(f, prices, annualDiscountPercent);
  const units = Number(f.units) || 0;
  const bed = plan?.unit === "bed";
  const gross = plan?.price != null && units && months ? Math.round(plan.price * 100) * units * months : null;
  const disc = gross !== null && expected !== null ? gross - expected : 0;
  const amountOk = /^\d{1,7}(\.\d{1,2})?$/.test(f.amount.trim()) && Number(f.amount) > 0;
  const diff = expected !== null && amountOk && toCents(f.amount) !== expected;
  const money = (c: number) => egp(c / 100, lang);
  async function go() {
    const errors = checkPayment(f, plans.map((p) => p.id), today, t, expected);
    if (Object.keys(errors).length) return setE(errors);
    setBusy(true);
    const r = await recordPayment({ brokerId: a.id, ...f, sendReceipt: waOk && wa });
    setBusy(false);
    if (r.ok) return onDone(r.data, r.wasPaused, r.receipt);
    if ("errors" in r) return setE(r.errors);
    onFail();
  }
  return (
    <Modal label={fill(t.payTitle, { n: a.name })} width="w-[580px]" closeLabel={t.close} onClose={onClose}>
      <div className="flex flex-col gap-4 p-5">
        <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{t.payLead}</p>
        <p className="m-0 text-[14px] text-[#374151]">
          {plan?.name} · {t.paidUntilLbl}{" "}
          <strong>{a.paidUntil ? dateText(a.paidUntil, lang) : a.trialEnd ? fill(t.notPaidYet, { d: dateText(a.trialEnd, lang) }) : "–"}</strong>
        </p>
        {i.paused ? (
          <div role="note" className="rounded-lg bg-[#FEF2F2] px-3 py-2.5 text-[13px] leading-normal text-[#991B1B]">
            {t.payPaused}
          </div>
        ) : null}
        <Chips legend={t.plan} items={plans.map((p) => [p.id, p.name])} value={f.plan} onPick={(k) => set("plan", k)} error={e.plan} />
        <div className="flex flex-wrap gap-3.5">
          <div className="flex flex-[1_1_180px] flex-col gap-1.5">
            <label htmlFor="pu" className="text-[14px] font-semibold">
              {bed ? t.unitsHostel : t.units}
            </label>
            <input id="pu" type="text" inputMode="numeric" dir="ltr" value={f.units} onChange={(ev) => set("units", ev.target.value)} className={`${input} text-start`} />
            <Err>{e.units}</Err>
          </div>
        </div>
        <Chips legend={t.period} items={PERIODS.map((p) => [String(p), t.periods[String(p)]])} value={f.months} onPick={(k) => set("months", k)} error={e.months} />
        <Chips legend={t.howPaid} items={METHODS.map((m) => [m, t.methods[m]])} value={f.method} onPick={(k) => set("method", k)} error={e.method} />
        {gross !== null && expected !== null ? (
          <div className="flex flex-col gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-3 text-[14px]">
            <div className="flex justify-between gap-3">
              <span className="text-[#4B5563]">
                {fill(months === 1 ? t.expCalc1 : t.expCalc, {
                  p: egp(plan!.price!, lang),
                  u: bed ? t.unitBed : t.unitApt,
                  n: num(units),
                  uu: bed ? t.unitsBed : t.unitsApt,
                  m: num(months),
                })}
              </span>
              <span>{money(gross)}</span>
            </div>
            {disc > 0 ? (
              <div className="flex justify-between gap-3 text-[#15803D]">
                <span>{fill(t.annualDisc, { p: num(annualDiscountPercent) })}</span>
                <span>− {money(disc)}</span>
              </div>
            ) : null}
            <div className="flex justify-between gap-3 border-t border-[#E5E7EB] pt-1.5 font-bold">
              <span>{t.expected}</span>
              <span>{money(expected)}</span>
            </div>
          </div>
        ) : plan ? (
          <p className="m-0 text-[13px] text-[#6B7280]">{t.noPrice}</p>
        ) : null}
        <div className="flex flex-wrap gap-3.5">
          <div className="flex flex-[1_1_180px] flex-col gap-1.5">
            <label htmlFor="pa" className="text-[14px] font-semibold">
              {t.amount}
            </label>
            <input id="pa" type="text" inputMode="decimal" dir="ltr" value={f.amount} onChange={(ev) => set("amount", ev.target.value)} className={`${input} text-start`} />
            <Err>{e.amount}</Err>
          </div>
          <div className="flex flex-[1_1_180px] flex-col gap-1.5">
            <label htmlFor="pd" className="text-[14px] font-semibold">
              {t.paidOn}
            </label>
            <input id="pd" type="date" max={today} value={f.paidOn} onChange={(ev) => set("paidOn", ev.target.value)} className={input} />
            <Err>{e.paidOn}</Err>
          </div>
        </div>
        <div className="flex flex-[1_1_180px] flex-col gap-1.5">
          <label htmlFor="pr" className="text-[14px] font-semibold">
            {t.ref}
          </label>
          <input id="pr" type="text" maxLength={100} value={f.ref} onChange={(ev) => set("ref", ev.target.value)} className={input} />
          <span className="text-[13px] leading-normal text-[#6B7280]">{t.refHelp}</span>
          <Err>{e.ref}</Err>
        </div>
        {diff && expected !== null ? (
          <div className="flex flex-col gap-2 rounded-lg border border-[#FCD34D] bg-[#FFFBEB] px-3.5 py-3">
            <p className="m-0 text-[14px] font-semibold text-[#92400E]">
              {fill(t.diffTxt, { a: money(toCents(f.amount)), x: money(expected), d: money(Math.abs(expected - toCents(f.amount))) })}
            </p>
            <label htmlFor="pw" className="text-[14px] font-semibold">
              {t.whyLabel}
            </label>
            <textarea id="pw" rows={2} maxLength={500} value={f.why} onChange={(ev) => set("why", ev.target.value)} className={`${input} h-auto py-2`} />
            <Err>{e.why}</Err>
            <button type="button" onClick={() => set("amount", String(expected / 100))} className={`${rowBtn} self-start`}>
              {t.useExpected}
            </button>
          </div>
        ) : e.why ? (
          <Err>{e.why}</Err>
        ) : null}
        <div className="flex flex-col gap-1 rounded-lg border border-dashed border-[#D1D5DB] px-3.5 py-3 text-[14px]">
          <span className="text-[12px] font-semibold uppercase text-[#6B7280]">{t.receiptTitle}</span>
          <strong>{fill(t.receiptHead, { n: a.name })}</strong>
          <span className="text-[#4B5563]">{fill(t.receiptPer, { m: num(months), u: num(units), uu: bed ? t.unitsBed : t.unitsApt, p: plan?.name ?? "" })}</span>
          <span>
            {t.receiptAmt} <strong>{amountOk ? money(toCents(f.amount)) : expected !== null ? money(expected) : "–"}</strong>
            {until ? ` · ${fill(t.receiptUntil, { d: dateText(until, lang) })}` : ""}
          </span>
        </div>
        {/* Claude Design v109 (OpsPaySafe): a switch, disabled with an amber
            reason when the plan has no WhatsApp or the owner turned receipts off. */}
        <div className="flex items-start gap-3.5 rounded-[10px] border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-3">
          <button
            type="button"
            role="switch"
            aria-checked={waOk && wa}
            aria-disabled={!waOk}
            aria-label={t.sendReceipt}
            onClick={() => waOk && setWa(!wa)}
            className={`relative mt-0.5 h-6 w-11 flex-none rounded-full border-0 p-0 ${waOk && wa ? "bg-[#54821C]" : "bg-[#D1D5DB]"} ${waOk ? "cursor-pointer" : "cursor-not-allowed opacity-55"}`}
          >
            <span className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white transition-[inset-inline-start] duration-150 ${waOk && wa ? "start-[23px]" : "start-[3px]"}`} />
          </button>
          <div className="flex flex-col gap-0.5">
            <span className="text-[15px] font-semibold">{t.sendReceipt}</span>
            <span className={`text-[13px] leading-[1.5] ${waOk ? "text-[#6B7280]" : "text-[#92400E]"}`}>
              {!a.waPlan ? fill(t.rcptNoPlan, { n: a.name }) : !a.rcptWa ? t.rcptOwnerOff : fill(t.sendReceiptHelp, { m: a.mobile || "–" })}
            </span>
          </div>
        </div>
      </div>
      <Footer go={go} label={t.payGo} cancel={t.cancel} busy={busy} onClose={onClose} />
    </Modal>
  );
}

function VoidDialog({
  t,
  brokerId,
  paymentId,
  onClose,
  onDone,
  onFail,
}: {
  t: Dict;
  brokerId: string;
  paymentId: string;
  onClose: () => void;
  onDone: (d: OnboardingPage) => void;
  onFail: () => void;
}) {
  const [reason, setReason] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function go() {
    if (!reason.trim()) return setErr(t.errVoid);
    setBusy(true);
    const r = await voidOfflinePayment({ brokerId, paymentId, reason });
    setBusy(false);
    if (r.ok) return onDone(r.data);
    if ("errors" in r) return setErr(r.errors.reason);
    onFail();
  }
  return (
    <Modal label={t.voidTitle} width="w-[460px]" closeLabel={t.close} onClose={onClose}>
      <div className="flex flex-col gap-3 p-5">
        <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{t.voidBody}</p>
        <label htmlFor="vr" className="text-[14px] font-semibold">
          {t.voidReason}
        </label>
        <textarea id="vr" rows={3} maxLength={500} value={reason} onChange={(ev) => (setReason(ev.target.value), setErr(""))} className={`${input} h-auto py-2`} />
        <Err>{err}</Err>
      </div>
      <Footer go={go} label={t.voidGo} cancel={t.cancel} busy={busy} onClose={onClose} />
    </Modal>
  );
}

function ExtendDialog({
  t,
  lang,
  a,
  today,
  onClose,
  onDone,
  onFail,
}: {
  t: Dict;
  lang: OnboardingLang;
  a: AccountView;
  today: string;
  onClose: () => void;
  onDone: (d: OnboardingPage, wasPaused: boolean) => void;
  onFail: () => void;
}) {
  const [days, setDays] = useState("7");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function go() {
    if (!days) return setErr(t.errDays);
    setBusy(true);
    const r = await extendTrial({ brokerId: a.id, days: Number(days) });
    setBusy(false);
    if (r.ok) return onDone(r.data, r.wasPaused);
    onFail();
  }
  return (
    <Modal label={fill(t.extTitle, { n: a.name })} width="w-[460px]" closeLabel={t.close} onClose={onClose}>
      <div className="flex flex-col gap-4 p-5">
        <Chips
          legend={t.extraTime}
          items={EXTENSIONS.map((d) => [String(d), t.extDays[String(d)]])}
          value={days}
          onPick={(k) => (setDays(k), setErr(""))}
          error={err}
        />
        {days ? <p className="m-0 text-[14px] font-semibold text-[#27500A]">{fill(t.extUntil, { d: dateText(extendedTrialEnd(a.trialEnd, Number(days), today), lang) })}</p> : null}
        <p className="m-0 text-[13px] text-[#6B7280]">{t.extNote}</p>
      </div>
      <Footer go={go} label={t.extend} cancel={t.cancel} busy={busy} onClose={onClose} />
    </Modal>
  );
}

// The Set-up calls tab (Claude Design OpsOnbCalls): account and owner, set-up
// step, the call and the team owner. A table on desktop, cards on phones;
// a row opens the account drawer.
function CallsList({
  t,
  lang,
  today,
  rows,
  ownerName,
  onOpen,
}: {
  t: Dict;
  lang: OnboardingLang;
  today: string;
  rows: AccountView[];
  ownerName: (id: string | null) => string | null;
  onOpen: (id: string) => void;
}) {
  const callPill = (a: AccountView) =>
    a.call ? (
      <span className={`inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[12px] font-bold ${CALL_TONE[callState(a.call, today)]}`}>
        <PhoneIcon size={13} />
        {callShort(a.call, today, lang)}
      </span>
    ) : (
      <span className="text-[#9CA3AF]">{t.none}</span>
    );
  const cell = "box-border flex min-h-[60px] flex-col items-start justify-center border-b border-[#F3F4F6] px-3.5 py-3 text-[14px]";
  return (
    <>
      <div className={`${card} overflow-hidden max-[899px]:hidden`}>
        <div className="grid grid-cols-[2fr_1.3fr_1.6fr_1fr]">
          {[t.colAccount, t.colStep, t.colCall, t.colTeam].map((h) => (
            <div key={h} className="border-b border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-[13px] font-semibold text-[#6B7280]">
              {h}
            </div>
          ))}
        </div>
        {rows.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => onOpen(a.id)}
            className="grid w-full cursor-pointer grid-cols-[2fr_1.3fr_1.6fr_1fr] border-0 bg-white p-0 text-start text-[#111827] hover:bg-[#F9FAFB]"
          >
            <div className={cell}>
              <strong>{a.name}</strong>
              <div className="text-[13px] text-[#6B7280]">{a.owner}</div>
            </div>
            <div className={cell}>{a.live ? t.steps[t.steps.length - 1] : t.steps[a.step]}</div>
            <div className={cell}>{callPill(a)}</div>
            <div className={cell}>{ownerName(a.ownerId) ?? <span className="text-[#B91C1C]">{t.unassigned}</span>}</div>
          </button>
        ))}
      </div>
      <ul className="m-0 flex flex-col gap-2.5 p-0 min-[900px]:hidden">
        {rows.map((a) => (
          <li key={a.id} className="list-none">
            <button type="button" onClick={() => onOpen(a.id)} className={`${card} flex w-full cursor-pointer flex-col items-start gap-1.5 p-3.5 text-start text-[#111827]`}>
              <strong className="text-[16px]">{a.name}</strong>
              <span className="text-[13px] text-[#6B7280]">{a.owner}</span>
              <span className="text-[13px]">{a.live ? t.steps[t.steps.length - 1] : t.steps[a.step]}</span>
              {callPill(a)}
              <span className="text-[13px] text-[#6B7280]">
                {t.colTeam}: {ownerName(a.ownerId) ?? t.unassigned}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
