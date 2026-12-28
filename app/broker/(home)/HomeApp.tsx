"use client";

// The broker Home page (Claude Design App_Home, v94). Before going live: the
// trial banner, the six-step set-up checklist, the set-up call, WhatsApp
// help and "what happens when you go live". The check before going live and
// the going-live dialogs. After going live: the daily dashboard.

import { TEAM_DICTS } from "@/lib/team-i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Toast } from "@/components/ops/Overlay";
import { HOME_DICTS } from "@/lib/home-i18n";
import { fill } from "@/lib/home-rules";
import type { HomeData, Row, StageView, Tile } from "@/lib/home-data";
import type { HomeAttention } from "@/lib/alert-data";
import { askCallBack, bookSetupCall, confirmBookings, endTestBooking, finishLive, goLive, hideChecklist, runTestBooking, sendPlatform } from "@/app/actions/home";
import { PauseBanner, PausedCard } from "@/components/broker/Paused";

const card = "rounded-xl border border-[#E5E7EB] bg-white";
const btn =
  "inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 font-semibold no-underline disabled:cursor-not-allowed";
const btnPrimary = `${btn} h-10 border-0 bg-[#54821C] text-[14px] text-white`;
const btnSecondary = `${btn} h-10 border border-[#D1D5DB] bg-white text-[14px] text-[#111827]`;
const btnSmall = `${btn} h-9 border border-[#D1D5DB] bg-white px-3 text-[13px] text-[#111827]`;
const h2 = "m-0 text-[16px] font-bold";

function Svg({ size = 16, children, className = "" }: { size?: number; children: React.ReactNode; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`flex-none ${className}`}>
      {children}
    </svg>
  );
}
const CircleCheck = ({ size = 16 }: { size?: number }) => (
  <Svg size={size}>
    <circle cx="12" cy="12" r="10" />
    <path d="m9 12 2 2 4-4" />
  </Svg>
);
const Check = () => (
  <Svg>
    <path d="M20 6 9 17l-5-5" />
  </Svg>
);
const Lock = () => (
  <Svg>
    <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </Svg>
);
const Gift = () => (
  <Svg size={20}>
    <rect x="3" y="8" width="18" height="4" rx="1" />
    <path d="M12 8v13" />
    <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
    <path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" />
  </Svg>
);
const Phone = () => (
  <Svg size={20}>
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />
  </Svg>
);
const Chat = ({ size = 18 }: { size?: number }) => (
  <Svg size={size}>
    <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
  </Svg>
);
const Chevron = () => (
  <Svg className="rtl:rotate-180">
    <path d="m9 18 6-6-6-6" />
  </Svg>
);
const XIcon = () => (
  <Svg size={20}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </Svg>
);

const PILL: Record<StageView["status"], { k: "pillDone" | "pillNext" | "pillWaiting" | "pillTodo"; cls: string }> = {
  done: { k: "pillDone", cls: "bg-[#DCFCE7] text-[#15803D]" },
  current: { k: "pillNext", cls: "bg-[#DBEAFE] text-[#1D4ED8]" },
  waiting: { k: "pillWaiting", cls: "bg-[#FEF3C7] text-[#92400E]" },
  todo: { k: "pillTodo", cls: "bg-[#F3F4F6] text-[#4B5563]" },
};

type Dialog = null | "check" | "live" | "call" | "plan";
type SyncRow = { id: string; name: string; st: "sending" | "ok" | "fail" };
type TestState = "none" | "s1" | "s2" | "s3" | "done" | "failed";

// Home Reviews card (design v105), worded on the server.
export type HomeReviewsCard = { title: string; all: string; cards: { plat: string; ini: string; color: string; avg: string }[]; line: string };

export function HomeApp({ data: initial, att = null, revs = null }: { data: HomeData; att?: HomeAttention | null; revs?: HomeReviewsCard | null }) {
  const [data, setData] = useState(initial);
  const t = HOME_DICTS[data.lang];
  const [dlg, setDlg] = useState<Dialog>(null);
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<SyncRow[]>([]);
  const [test, setTest] = useState<TestState>("none");
  const [testPlats, setTestPlats] = useState<string[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => setData(initial), [initial]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const say = useCallback((m: string) => setToast(m), []);
  const closeToast = useCallback(() => setToast(""), []);

  const setup = !data.live;
  const showSteps = setup && !data.hidden;
  const collapsed = setup && data.hidden;
  const doneTxt = fill(t.doneOf, { a: data.done });

  async function toggle(hidden: boolean) {
    setData((d) => ({ ...d, hidden }));
    const r = await hideChecklist(hidden);
    if (r.ok) setData(r.data);
  }

  // Going live: mark live, then send to each platform in turn.
  async function startLive() {
    if (!data.canGoLive) return say(t.finishFirst);
    setBusy(true);
    const r = await goLive();
    if (!r.ok) {
      setBusy(false);
      return say(r.error === "noRole" ? TEAM_DICTS[data.lang].notAllowed : r.error === "signedOut" ? t.failed : t.finishFirst);
    }
    const names = new Map(data.goLivePlatforms.map((p) => [p.id, p.name]));
    let list: SyncRow[] = r.platforms.map((id) => ({ id, name: names.get(id) ?? id, st: "sending" }));
    setRows(list);
    setTest("none");
    setDlg("live");
    for (const id of r.platforms) {
      const s = await sendPlatform(id);
      list = list.map((x) => (x.id === id ? { ...x, st: s.ok && s.accepted ? "ok" : "fail" } : x));
      setRows(list);
    }
    setBusy(false);
  }
  const syncDone = rows.length > 0 && rows.every((x) => x.st !== "sending");
  const anyOk = rows.some((x) => x.st === "ok");

  async function liveDone() {
    if (!syncDone) return;
    setDlg(null);
    const r = await finishLive();
    if (r.ok) {
      setData(r.data);
      if (r.live) say(t.youreLive);
    }
  }

  async function startTest() {
    timers.current.forEach(clearTimeout);
    setTest("s1");
    const r = await runTestBooking();
    if (!r.ok || !r.accepted) {
      if (r.ok) await endTestBooking(r.id);
      return setTest("failed");
    }
    const names = new Map(rows.map((x) => [x.id, x.name]));
    setTestPlats(r.platforms.map((p) => names.get(p) ?? p));
    setTest("s2");
    timers.current = [setTimeout(() => setTest("s3"), 900)];
    const end = await endTestBooking(r.id);
    timers.current.push(setTimeout(() => setTest(end.ok ? "done" : "failed"), 1800));
  }

  return (
    <main className="flex w-full min-w-0 max-w-[1280px] flex-1 flex-col gap-3.5 p-4 min-[900px]:gap-[18px] min-[900px]:px-9 min-[900px]:pt-6 min-[900px]:pb-9">
      <PauseBanner />
      {data.trial ? (
        <div role="note" className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 rounded-xl border border-[#C0DD97] bg-[#EAF3DE] px-4 py-3 text-[14px] text-[#27500A]">
          <span className="flex">
            <Gift />
          </span>
          <span className="flex-[1_1_240px] leading-normal">{data.trial}</span>
          <button type="button" onClick={() => setDlg("plan")} className={`${btn} h-9 border border-[#97C459] bg-white px-3 text-[13px] text-[#27500A]`}>
            {t.choosePlan}
          </button>
        </div>
      ) : null}

      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[22px] font-bold min-[900px]:text-[28px]">{data.greet}</h1>
        <p className="m-0 text-[15px] text-[#4B5563]">{data.today}</p>
      </div>

      <PausedCard />

      {setup ? (
        <div className="grid items-start gap-3.5 min-[900px]:grid-cols-[minmax(0,1fr)_320px] min-[900px]:gap-[18px]">
          <div className="flex min-w-0 flex-col gap-3.5">
            {showSteps ? (
              <section aria-labelledby="setupH" className={`${card} flex flex-col gap-4 p-4 min-[900px]:p-5`}>
                <div className="flex flex-wrap items-start gap-x-4 gap-y-2.5">
                  <div className="flex flex-[1_1_280px] flex-col gap-1">
                    <h2 id="setupH" className="m-0 text-[20px] font-bold">
                      {t.setupTitle}
                    </h2>
                    <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{data.hostel ? t.leadHostel : t.leadApt}</p>
                  </div>
                  <button type="button" onClick={() => toggle(true)} className={`${btn} h-9 border-0 bg-transparent px-3 text-[13px] text-[#4B5563]`}>
                    {t.hide}
                  </button>
                </div>
                <div className="flex items-center gap-3">
                  <div role="progressbar" aria-label={t.progress} aria-valuemin={0} aria-valuemax={6} aria-valuenow={data.done} className="h-2 flex-1 overflow-hidden rounded-full bg-[#E5E7EB]">
                    <div className="h-full bg-[#54821C]" style={{ width: `${Math.round((data.done / 6) * 100)}%` }} />
                  </div>
                  <span className="whitespace-nowrap text-[14px] font-semibold">{doneTxt}</span>
                </div>
                <div role="note" className="flex items-start gap-2.5 rounded-[10px] bg-[#EFF6FF] px-3.5 py-3 text-[14px] leading-[1.6] text-[#1E3A8A]">
                  <span className="flex pt-0.5">
                    <Lock />
                  </span>
                  <span>{t.notLive}</span>
                </div>
                <ol className="m-0 flex flex-col gap-2.5 p-0">
                  {data.stages.map((st) => (
                    <StageRow key={st.key} st={st} t={t} onCheck={() => setDlg("check")} />
                  ))}
                </ol>
              </section>
            ) : null}
            {collapsed ? (
              <div className={`${card} flex flex-wrap items-center gap-x-3.5 gap-y-2.5 px-[18px] py-3.5`}>
                <span className="flex-auto text-[15px] font-semibold">{fill(t.collapsed, { a: doneTxt })}</span>
                <button type="button" onClick={() => toggle(false)} className={btnSmall}>
                  {t.show}
                </button>
              </div>
            ) : null}
          </div>
          <aside aria-label={t.helpLabel} className="flex flex-col gap-3.5">
            <div className={`${card} flex flex-col gap-2.5 p-[18px]`}>
              <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EAF3DE] text-[#3B6D11]">
                <Phone />
              </span>
              <h2 className={h2}>{t.callTitle}</h2>
              <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{t.callBody}</p>
              <button type="button" onClick={() => setDlg("call")} className={btnSecondary}>
                {t.callBtn}
              </button>
            </div>
            <div className={`${card} flex flex-col gap-2 p-[18px]`}>
              <h2 className={h2}>{t.helpTitle}</h2>
              <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{t.helpBody}</p>
              {data.whatsapp ? (
                <a
                  dir="ltr"
                  href={`https://wa.me/${data.whatsapp.replace(/\D/g, "").replace(/^0/, "20")}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 self-start text-[15px] font-semibold text-[#3B6D11] no-underline"
                >
                  <Chat />
                  {data.whatsapp}
                </a>
              ) : null}
            </div>
            <div className={`${card} flex flex-col gap-2 p-[18px]`}>
              <h2 className={h2}>{t.whatTitle}</h2>
              <ul className="m-0 list-disc ps-[18px] text-[14px] leading-[1.7] text-[#4B5563]">
                <li>{t.what1}</li>
                <li>{t.what2}</li>
                <li>{t.what3}</li>
              </ul>
            </div>
          </aside>
        </div>
      ) : (
        <Dashboard data={data} t={t} att={att} revs={revs} />
      )}

      {dlg === "check" ? (
        <Modal label={t.checkTitle} closeLabel={t.close} onClose={() => setDlg(null)}>
          <div className="flex flex-col gap-3.5 p-5">
            <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{t.checkLead}</p>
            <ul className="m-0 flex flex-col gap-2.5 p-0">
              {data.checks.map((c) => (
                <li key={c.key} className="flex list-none gap-2.5 rounded-[10px] border border-[#E5E7EB] p-3">
                  <span className={`flex pt-0.5 ${c.ok ? "text-[#15803D]" : c.fix || c.conf ? "text-[#B45309]" : "text-[#9CA3AF]"}`}>
                    <CircleCheck size={20} />
                  </span>
                  <div className="flex flex-1 flex-col gap-1.5">
                    <span className="text-[15px] font-semibold">{c.t}</span>
                    <span className="text-[13px] leading-normal text-[#4B5563]">{c.sub}</span>
                    {c.fix ? (
                      <div>
                        <Link href="/broker/calendar" className={btnSmall}>
                          {t.c2fix}
                        </Link>
                      </div>
                    ) : null}
                    {c.conf ? (
                      <div className="flex flex-wrap gap-2">
                        <Link href="/broker/bookings" className={btnSmall}>
                          {t.c3add}
                        </Link>
                        <button
                          type="button"
                          className={btnSmall}
                          onClick={async () => {
                            const r = await confirmBookings();
                            if (r.ok) setData(r.data);
                          }}
                        >
                          {t.c3conf}
                        </button>
                      </div>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap gap-2.5 border-t border-[#E5E7EB] px-5 py-4">
            <button
              type="button"
              onClick={startLive}
              aria-disabled={!data.canGoLive || busy}
              className={`${btn} h-11 text-[15px] flex-1 border-0 ${data.canGoLive ? "bg-[#54821C] text-white" : "cursor-not-allowed bg-[#E5E7EB] text-[#6B7280]"}`}
            >
              {t.goLive}
            </button>
            <button type="button" onClick={() => setDlg(null)} className={`${btn} h-11 text-[15px] border border-[#D1D5DB] bg-white text-[#111827]`}>
              {t.notNow}
            </button>
          </div>
        </Modal>
      ) : null}

      {dlg === "live" ? (
        <Modal label={t.liveTitle} closeLabel={t.close} onClose={liveDone}>
          <div className="flex flex-col gap-3.5 p-5">
            <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{t.liveLead}</p>
            <ul aria-live="polite" className="m-0 flex flex-col gap-2 p-0">
              {rows.map((r) => (
                <li key={r.id} className="flex list-none items-center gap-2.5 rounded-[10px] border border-[#E5E7EB] px-3 py-2.5">
                  <span className={`flex ${r.st === "ok" ? "text-[#15803D]" : r.st === "fail" ? "text-[#B91C1C]" : "text-[#D1D5DB]"}`}>
                    <CircleCheck size={18} />
                  </span>
                  <span className="flex-1 text-[15px] font-semibold">{r.name}</span>
                  <span className={`text-[13px] ${r.st === "fail" ? "text-[#B91C1C]" : "text-[#4B5563]"}`}>{r.st === "ok" ? t.accepted : r.st === "fail" ? t.notAccepted : t.sending}</span>
                </li>
              ))}
            </ul>
            {syncDone && anyOk ? (
              <div className="flex flex-col gap-2.5 rounded-[10px] bg-[#F9FAFB] p-3.5">
                <span className="text-[15px] font-semibold">{t.testTitle}</span>
                <span className="text-[13px] leading-normal text-[#4B5563]">{t.testBody}</span>
                {test === "none" ? (
                  <div>
                    <button type="button" onClick={startTest} className={btnSmall}>
                      {t.testRun}
                    </button>
                  </div>
                ) : test === "failed" ? (
                  <span role="alert" className="text-[13px] text-[#B91C1C]">
                    {t.testFailed}
                  </span>
                ) : (
                  <ol aria-live="polite" className="m-0 flex flex-col gap-1.5 p-0">
                    {[
                      [t.t1, true],
                      [fill(t.t2, { p: testPlats[0] ?? "" }), test === "s2" || test === "s3" || test === "done"],
                      ...(testPlats[1] ? [[fill(t.t2, { p: testPlats[1] }), test === "s3" || test === "done"] as [string, boolean]] : []),
                      [t.t4, test === "done"],
                    ].map(([label, ok], i) => (
                      <li key={i} className="flex list-none gap-2 text-[13px] leading-normal">
                        <span className={`flex ${ok ? "text-[#15803D]" : "text-[#D1D5DB]"}`}>
                          <CircleCheck />
                        </span>
                        {label as string}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2.5 border-t border-[#E5E7EB] px-5 py-4">
            {syncDone ? (
              <button type="button" onClick={liveDone} className={`${btn} h-11 text-[15px] flex-1 border-0 bg-[#54821C] text-white`}>
                {t.liveDone}
              </button>
            ) : (
              <span className="py-3 text-[14px] text-[#4B5563]">{t.keepOpen}</span>
            )}
          </div>
        </Modal>
      ) : null}

      {dlg === "plan" ? <PlanDialog data={data} t={t} onClose={() => setDlg(null)} onDone={(m) => (setDlg(null), say(m))} /> : null}
      {dlg === "call" ? <CallDialog data={data} t={t} onClose={() => setDlg(null)} onBooked={(m) => (setDlg(null), say(m))} /> : null}

      {toast ? (
        <Toast onClose={closeToast} closeLabel={t.close} place="content">
          {toast}
        </Toast>
      ) : null}
    </main>
  );
}

function StageRow({ st, t, onCheck }: { st: StageView; t: (typeof HOME_DICTS)["en"]; onCheck: () => void }) {
  const open = st.status === "current" || st.status === "waiting";
  const num =
    st.status === "done" ? "border-[#54821C] bg-[#54821C] text-white" : open ? "border-[#1D4ED8] bg-white text-[#1D4ED8]" : "border-[#D1D5DB] bg-white text-[#6B7280]";
  return (
    <li className={`flex list-none gap-3.5 rounded-xl px-[18px] py-4 ${open ? "border-[1.5px] border-[#BFDBFE] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.06)]" : "border border-[#E5E7EB] bg-white"}`}>
      <span aria-hidden="true" className={`box-border flex h-8 w-8 flex-none items-center justify-center rounded-full border-2 text-[14px] font-bold ${num}`}>
        {st.status === "done" ? <Check /> : st.n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
          <h3 className="m-0 flex-auto text-[16px] font-bold">{st.title}</h3>
          <span className={`rounded-full px-2.5 py-[3px] text-[12px] font-bold ${PILL[st.status].cls}`}>{t[PILL[st.status].k]}</span>
        </div>
        {open ? (
          <>
            <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{st.desc}</p>
            <ul className="m-0 flex flex-col gap-1.5 p-0">
              {st.items.map((it, i) => (
                <li key={i} className="flex list-none items-start gap-2 text-[14px] leading-normal">
                  <span className={`flex pt-0.5 ${it.ok ? "text-[#15803D]" : "text-[#9CA3AF]"}`}>
                    <CircleCheck />
                  </span>
                  <span className={it.ok ? "text-[#111827]" : "text-[#4B5563]"}>{it.t}</span>
                </li>
              ))}
            </ul>
            {st.prog !== null ? (
              <div role="presentation" className="h-1.5 max-w-[320px] overflow-hidden rounded-full bg-[#E5E7EB]">
                <div className="h-full bg-[#54821C]" style={{ width: `${Math.round(st.prog * 100)}%` }} />
              </div>
            ) : null}
            {st.act ? (
              <div className="flex flex-wrap gap-2.5 pt-1">
                {st.act.href ? (
                  <Link href={st.act.href} className={btnPrimary}>
                    {st.act.label}
                  </Link>
                ) : (
                  <button type="button" onClick={onCheck} className={btnPrimary}>
                    {st.act.label}
                  </button>
                )}
                {st.act2 ? (
                  <Link href={st.act2.href} className={btnSecondary}>
                    {st.act2.label}
                  </Link>
                ) : null}
              </div>
            ) : null}
          </>
        ) : (
          <p className="m-0 text-[13px] leading-normal text-[#6B7280]">{st.desc}</p>
        )}
      </div>
    </li>
  );
}

function Modal({ label, closeLabel, onClose, children, width = "w-[520px]" }: { label: string; closeLabel: string; onClose: () => void; children: React.ReactNode; width?: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-[rgba(17,24,39,0.45)] pt-6 pb-6 min-[900px]:pt-[110px]">
      <section role="dialog" aria-modal="true" aria-label={label} className={`box-border ${width} max-w-[calc(100%-24px)] overflow-hidden rounded-2xl bg-white shadow-[0_24px_60px_rgba(0,0,0,0.3)]`}>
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

// "Choose your plan" (v96): customers pay offline during launch, so the
// dialog sends them to WhatsApp or asks the team to call them back.
function PlanDialog({ data, t, onClose, onDone }: { data: HomeData; t: (typeof HOME_DICTS)["en"]; onClose: () => void; onDone: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [before, after] = t.planTrial.replace("{end}", data.planEnd).split("{p}");
  const wa = data.whatsapp.replace(/\D/g, "").replace(/^0/, "20");
  async function call() {
    setBusy(true);
    const r = await askCallBack();
    setBusy(false);
    if (!r.ok) return setErr(t.failed);
    onDone(t.planCalled);
  }
  return (
    <Modal label={t.planTitle} closeLabel={t.close} onClose={onClose} width="w-[480px]">
      <div className="flex flex-col gap-3.5 p-5">
        <p className="m-0 text-[15px] leading-[1.6]">
          {before}
          <strong>{data.planName}</strong>
          {after}
        </p>
        <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{t.planPay}</p>
        {data.whatsapp ? (
          <div className="flex items-center gap-2.5 rounded-[10px] bg-[#EAF3DE] px-3.5 py-3 text-[#27500A]">
            <Chat size={20} />
            <span dir="ltr" className="text-[18px] font-bold">
              {data.whatsapp}
            </span>
          </div>
        ) : null}
        {err ? (
          <span role="alert" className="text-[13px] text-[#B91C1C]">
            {err}
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2.5 border-t border-[#E5E7EB] px-5 py-4">
        {data.whatsapp ? (
          <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className={`${btn} h-11 flex-1 border-0 bg-[#54821C] text-[15px] text-white`}>
            {t.planWhatsapp}
          </a>
        ) : null}
        <button type="button" onClick={call} disabled={busy} className={`${btn} h-11 border border-[#D1D5DB] bg-white text-[15px] text-[#111827] ${data.whatsapp ? "" : "flex-1"}`}>
          {t.planCall}
        </button>
      </div>
    </Modal>
  );
}

const chip =
  "h-10 cursor-pointer rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-[14px] font-medium text-[#111827] aria-pressed:border-[#54821C] aria-pressed:bg-[#EAF3DE] aria-pressed:font-semibold aria-pressed:text-[#27500A]";

function CallDialog({ data, t, onClose, onBooked }: { data: HomeData; t: (typeof HOME_DICTS)["en"]; onClose: () => void; onBooked: (m: string) => void }) {
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  const [lang, setLang] = useState(data.lang);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function go() {
    if (!day || !time) return setErr(t.pickDayTime);
    setBusy(true);
    const r = await bookSetupCall({ day, time, lang });
    setBusy(false);
    if (!r.ok) return setErr(t.failed);
    onBooked(fill(t.callBooked, { d: data.callDays.find((d) => d.iso === day)?.label ?? day, t: time }));
  }
  return (
    <Modal label={t.bookCallTitle} closeLabel={t.close} onClose={onClose}>
      <div className="flex flex-col gap-3.5 p-5">
        <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{t.bookCallLead}</p>
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="pb-2 text-[14px] font-semibold">{t.day}</legend>
          <div className="flex flex-wrap gap-2">
            {data.callDays.map((d) => (
              <button key={d.iso} type="button" aria-pressed={day === d.iso} onClick={() => (setDay(d.iso), setErr(""))} className={chip}>
                {d.label}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="pb-2 text-[14px] font-semibold">{t.time}</legend>
          <div className="flex flex-wrap gap-2">
            {["10:00", "11:30", "14:00", "16:30", "19:00"].map((x) => (
              <button key={x} type="button" dir="ltr" aria-pressed={time === x} onClick={() => (setTime(x), setErr(""))} className={chip}>
                {x}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="pb-2 text-[14px] font-semibold">{t.callLang}</legend>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["ar", "العربية"],
                ["en", "English"],
              ] as const
            ).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={lang === k} onClick={() => setLang(k)} className={chip}>
                {l}
              </button>
            ))}
          </div>
        </fieldset>
        {err ? (
          <span role="alert" className="text-[13px] text-[#B91C1C]">
            {err}
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2.5 border-t border-[#E5E7EB] px-5 py-4">
        <button type="button" onClick={go} disabled={busy} className={`${btn} h-11 text-[15px] flex-1 border-0 bg-[#54821C] text-white`}>
          {t.bookCall}
        </button>
        <button type="button" onClick={onClose} className={`${btn} h-11 text-[15px] border border-[#D1D5DB] bg-white text-[#111827]`}>
          {t.cancel}
        </button>
      </div>
    </Modal>
  );
}

function TileBox({ tile, size = 30 }: { tile: Tile; size?: number }) {
  return (
    <span
      aria-label={tile.name}
      className={`flex flex-none items-center justify-center font-bold text-white ${size === 30 ? "h-[30px] w-[30px] rounded-lg text-[13px]" : "h-[26px] w-[26px] rounded-[7px] text-[12px]"}`}
      style={{ background: tile.color }}
    >
      {tile.ini}
    </span>
  );
}

const PAY: Record<"paid" | "unpaid", string> = { paid: "bg-[#DCFCE7] text-[#15803D]", unpaid: "bg-[#FEE2E2] text-[#B91C1C]" };

function People({ title, list, t }: { title: string; list: Row[]; t: (typeof HOME_DICTS)["en"] }) {
  return (
    <section className={`${card} flex min-w-0 flex-col gap-3 p-[18px]`}>
      <h2 className={h2}>{title}</h2>
      <ul className="m-0 flex flex-col p-0">
        {list.length ? (
          list.map((r) => (
            <li key={r.id} className="flex list-none items-center gap-3 border-t border-[#F3F4F6] py-2.5">
              <TileBox tile={r.tile} />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-[14px] font-semibold">{r.guest}</span>
                <span className="truncate text-[13px] text-[#6B7280]">{r.unit}</span>
              </div>
              <span dir="ltr" className="text-[14px] font-semibold">
                {r.time}
              </span>
              {r.pay ? <span className={`whitespace-nowrap rounded-full px-2 py-[3px] text-[12px] font-bold ${PAY[r.pay]}`}>{r.pay === "paid" ? t.paid : t.unpaid}</span> : null}
            </li>
          ))
        ) : (
          <li className="list-none border-t border-[#F3F4F6] py-2.5 text-[14px] text-[#6B7280]">{t.noneToday}</li>
        )}
      </ul>
      <Link href="/broker/bookings" className="text-[14px] font-semibold text-[#3B6D11] no-underline">
        {t.allBookings}
      </Link>
    </section>
  );
}

function Dashboard({ data, t, att, revs }: { data: HomeData; t: (typeof HOME_DICTS)["en"]; att: HomeAttention | null; revs: HomeReviewsCard | null }) {
  const title = data.hostel ? t.outlookHostel : t.outlook;
  return (
    <>
      {data.first10 ? (
        <div role="note" className="flex items-start gap-2.5 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3.5 text-[14px] leading-[1.6] text-[#1E3A8A]">
          <span className="flex pt-0.5">
            <Chat />
          </span>
          <span className="flex-1">{data.first10}</span>
        </div>
      ) : null}
      {att && <Attention att={att} />}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
        {data.tiles.map((x) => (
          <div key={x.k} className={`${card} flex flex-col gap-1 p-4`}>
            <span className="text-[13px] text-[#4B5563]">{x.k}</span>
            <span className="text-[26px] font-bold">{x.v}</span>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-3.5 max-[360px]:grid-cols-1">
        <People title={t.arriving} list={data.arrivals} t={t} />
        <People title={t.departing} list={data.departures} t={t} />
        <section className={`${card} flex flex-col gap-2.5 p-[18px]`}>
          <h2 className={h2}>{t.activity}</h2>
          {data.acts.map((a) => (
            <Link key={a.k} href="/broker/bookings" className="flex items-center gap-2.5 border-t border-[#F3F4F6] py-2.5 text-[#111827] no-underline">
              <span className="flex-1 text-[14px]">{a.k}</span>
              <span className="text-[18px] font-bold" style={{ color: a.color }}>
                {a.v}
              </span>
              <span className="flex text-[#9CA3AF]">
                <Chevron />
              </span>
            </Link>
          ))}
        </section>
      </div>
      <section className={`${card} flex flex-col gap-3.5 p-[18px]`}>
        <h2 className={h2}>{title}</h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
          {data.kpis.map((k) => (
            <div key={k.k} className="flex flex-col gap-0.5 rounded-[10px] bg-[#F9FAFB] p-3">
              <span className="text-[13px] text-[#4B5563]">{k.k}</span>
              <span className="text-[20px] font-bold">{k.v}</span>
            </div>
          ))}
        </div>
        <div role="img" aria-label={title} className="flex h-[150px] items-end gap-1.5 pt-[18px]">
          {data.bars.map((b, i) => (
            <div key={i} title={`${b.v}%`} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
              <div className="w-full max-w-[34px] rounded-t" style={{ background: b.color, height: `${b.v}%` }} />
              <span className={`text-[12px] ${b.today ? "font-bold text-[#111827]" : "text-[#6B7280]"}`}>{b.label}</span>
            </div>
          ))}
        </div>
      </section>
      <section className={`${card} flex flex-col gap-2.5 p-[18px]`}>
        <div className="flex items-center gap-2.5">
          <h2 className={`${h2} flex-1`}>{t.syncTitle}</h2>
          <Link href="/broker/channels" className="text-[14px] font-semibold text-[#3B6D11] no-underline">
            {t.channels}
          </Link>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {data.sync.map((p) => {
            // Alerts (design v104): the status turns red when something's wrong.
            const bad = att?.problems[p.tile.name];
            return (
              <div key={p.tile.name} className="flex items-center gap-2.5 rounded-[10px] border border-[#E5E7EB] px-3.5 py-2.5">
                <TileBox tile={p.tile} size={26} />
                <span className="text-[14px] font-semibold">{p.tile.name}</span>
                {bad ? (
                  <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#B91C1C]">
                    <WarnIcon size={14} />
                    {bad}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[13px] text-[#15803D]">
                    <CircleCheck size={14} />
                    {p.st}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>
      {revs && <ReviewsCard revs={revs} />}
    </>
  );
}

// Reviews (design v105): each platform's average, and a link to what's
// waiting for a reply or a guest review.
function ReviewsCard({ revs }: { revs: HomeReviewsCard }) {
  return (
    <section className={`${card} flex flex-col gap-2.5 p-[18px]`}>
      <div className="flex items-center gap-2.5">
        <h2 className={`${h2} flex-1`}>{revs.title}</h2>
        <Link href="/broker/reviews" className="text-[14px] font-semibold text-[#3B6D11] no-underline">
          {revs.all}
        </Link>
      </div>
      <div className="flex flex-wrap gap-2.5">
        {revs.cards.map((c) => (
          <div key={c.plat} className="flex items-center gap-2 rounded-[10px] border border-[#E5E7EB] px-3.5 py-2.5">
            <span aria-hidden="true" className="flex h-[26px] w-[26px] items-center justify-center rounded-[7px] text-[12px] font-bold text-white" style={{ background: c.color }}>
              {c.ini}
            </span>
            <span className="text-[14px] font-semibold">{c.plat}</span>
            <span dir="ltr" className="text-[15px] font-extrabold">
              {c.avg}
            </span>
          </div>
        ))}
      </div>
      {revs.line && (
        <Link href="/broker/reviews" className="flex items-center gap-2 rounded-lg bg-[#FFFBEB] px-3 py-2.5 text-[14px] font-semibold text-[#92400E] no-underline">
          <WarnIcon size={16} />
          {revs.line}
        </Link>
      )}
    </section>
  );
}

// "Needs attention" (design v104): the open urgent alerts with one fix each,
// or the all-clear line when nothing is open.
function Attention({ att }: { att: HomeAttention }) {
  if (!att.items.length) {
    return (
      <div role="status" className="flex items-center gap-2.5 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-[14px] text-[#166534]">
        <CircleCheck size={18} />
        <span>{att.none}</span>
      </div>
    );
  }
  return (
    <section aria-labelledby="attH" className="flex flex-col gap-3 rounded-xl border border-s-4 border-[#FECACA] border-s-[#DC2626] bg-white p-[18px]">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="flex text-[#B91C1C]">
          <WarnIcon size={20} />
        </span>
        <h2 id="attH" className="m-0 flex-1 text-[17px] font-bold">
          {att.title}
        </h2>
        <Link href="/broker/alerts" className="text-[14px] font-semibold text-[#3B6D11] no-underline">
          {att.all}
        </Link>
      </div>
      <ul className="m-0 flex list-none flex-col p-0">
        {att.items.map((x) => (
          <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-[#F3F4F6] py-2.5">
            <span aria-hidden="true" className="flex h-[26px] w-[26px] flex-none items-center justify-center rounded-[7px] text-[12px] font-bold text-white" style={{ background: x.tile.color }}>
              {x.tile.ini}
            </span>
            <span className="flex flex-[1_1_240px] flex-col gap-0.5">
              <span className="text-[14px] font-semibold">{x.t}</span>
              <span className="text-[13px] text-[#6B7280]">{x.sub}</span>
            </span>
            <Link
              href={`/broker/alerts?open=${encodeURIComponent(x.id)}`}
              className="inline-flex h-9 items-center justify-center whitespace-nowrap rounded-lg bg-[#54821C] px-3 text-[13px] font-semibold text-white no-underline"
            >
              {x.fix}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function WarnIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </svg>
  );
}
