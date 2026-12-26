"use client";

// An owner's account after the free trial ends without a payment (Claude
// Design AccountPaused): the red banner at the top of every page, the
// "Sync paused" card on Home, locked buttons that explain why, the "Your
// account is read-only" and "Choose your plan" dialogs, and the green
// "Payment received" notice once Ops records the payment.

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { askCallBack } from "@/app/actions/home";
import { dismissPaidNotice } from "@/app/actions/pause";
import { PAUSE_DICTS, fill } from "@/lib/pause-rules";
import type { PauseView } from "@/lib/pause-view";
import { Toast } from "@/components/ops/Overlay";
import { X } from "@/components/ops/icons";
import { Chat, Phone } from "./booking-icons";

type Ctx = { view: PauseView | null; openLocked: () => void; openPlan: () => void };
const PauseContext = createContext<Ctx>({ view: null, openLocked: () => {}, openPlan: () => {} });

export function usePause() {
  const c = useContext(PauseContext);
  return { paused: !!c.view?.paused, view: c.view, openLocked: c.openLocked, openPlan: c.openPlan };
}

const btn =
  "box-border inline-flex h-10 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 text-[14px] font-semibold no-underline max-[899px]:h-11";
const primary = `${btn} border-0 bg-[#54821C] text-white hover:bg-[#466D17] hover:text-white`;
const secondary = `${btn} border border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F9FAFB] hover:text-[#111827]`;

function PauseIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <line x1="10" x2="10" y1="15" y2="9" />
      <line x1="14" x2="14" y1="15" y2="9" />
    </svg>
  );
}

function LockIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

function WhatsAppLink({ href, label, className }: { href: string; label: string; className: string }) {
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      <Chat size={16} />
      {label}
    </a>
  );
}

// Dialog frame: centred card on desktop, a sheet from the bottom on phones,
// as in the designs.
function Dialog({ labelId, onClose, children }: { labelId: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(17,24,39,0.45)] p-6 max-[899px]:items-end max-[899px]:p-0"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelId}
        className="box-border flex w-[480px] max-w-full flex-col gap-4 rounded-2xl bg-white p-6 shadow-[0_20px_50px_rgba(0,0,0,0.25)] max-[899px]:w-full max-[899px]:rounded-b-none max-[899px]:px-5 max-[899px]:pb-6 max-[899px]:pt-5"
      >
        {children}
      </div>
    </div>
  );
}

export function PauseProvider({ view, children }: { view: PauseView | null; children: React.ReactNode }) {
  const [dlg, setDlg] = useState<"locked" | "plan" | null>(null);
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const openLocked = useCallback(() => setDlg("locked"), []);
  const openPlan = useCallback(() => {
    setErr(false);
    setDlg("plan");
  }, []);
  const close = useCallback(() => setDlg(null), []);
  const closeToast = useCallback(() => setToast(""), []);
  const t = PAUSE_DICTS[view?.lang ?? "en"];

  async function callBack() {
    if (busy) return;
    setBusy(true);
    setErr(false);
    try {
      const r = await askCallBack();
      if (!r.ok) throw new Error("failed");
      setDlg(null);
      setToast(t.calledBack);
    } catch {
      setErr(true);
    }
    setBusy(false);
  }

  return (
    <PauseContext.Provider value={{ view, openLocked, openPlan }}>
      {children}
      {view && dlg === "locked" && (
        <Dialog labelId="pz_lt" onClose={close}>
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-[#FEE2E2] text-[#B91C1C]">
              <LockIcon size={18} />
            </span>
            <h2 id="pz_lt" className="m-0 text-[18px] font-bold">
              {t.lockedTitle}
            </h2>
          </div>
          <p className="m-0 text-[15px] leading-[1.7] text-[#4B5563]">{t.lockedBody}</p>
          <div className="flex flex-wrap justify-end gap-2 max-[899px]:flex-col-reverse">
            <button type="button" onClick={close} className={secondary}>
              {t.close}
            </button>
            <button type="button" onClick={openPlan} className={primary}>
              {t.choosePlan}
            </button>
          </div>
        </Dialog>
      )}
      {view && dlg === "plan" && (
        <Dialog labelId="pz_pt" onClose={close}>
          <div className="flex items-center justify-between gap-2.5">
            <h2 id="pz_pt" className="m-0 text-[18px] font-bold">
              {t.planTitle}
            </h2>
            <button type="button" onClick={close} aria-label={t.close} className="flex h-8 w-8 cursor-pointer items-center justify-center border-0 bg-transparent text-[#111827] max-[899px]:h-11 max-[899px]:w-11">
              <X size={18} />
            </button>
          </div>
          <div className="rounded-[10px] bg-[#F9FAFB] px-3.5 py-3 text-[14px] leading-[1.7]">
            {view.planName && (
              <div>
                {t.trialPlan} <strong>{view.planName}</strong>
              </div>
            )}
            <div className="text-[#B91C1C]">{fill(t.trialEnded, { d: view.trialEndFull })}</div>
          </div>
          <div className="flex flex-col gap-1.5">
            <strong className="text-[14px]">{t.waysToPay}</strong>
            <span className="text-[14px] leading-[1.8] text-[#374151]">{t.methods}</span>
            <span className="text-[13px] text-[#6B7280]">{t.payNote}</span>
          </div>
          {err && (
            <span role="alert" className="text-[13px] text-[#B91C1C]">
              {t.failed}
            </span>
          )}
          <div className="flex flex-wrap gap-2 max-[899px]:flex-col">
            <WhatsAppLink href={view.whatsapp} label={t.whatsapp} className={`${primary} flex-1`} />
            <button type="button" onClick={callBack} disabled={busy} aria-busy={busy} className={`${secondary} flex-1 disabled:opacity-70`}>
              <Phone size={16} />
              {t.callBack}
            </button>
          </div>
        </Dialog>
      )}
      {toast && (
        <Toast onClose={closeToast} closeLabel={t.close}>
          {toast}
        </Toast>
      )}
    </PauseContext.Provider>
  );
}

// Top of every page: the red "trial ended" banner while paused, or the green
// "Payment received" notice for a few days after paying.
// inset: for pages whose body has no side padding on phones.
export function PauseBanner({ inset = false }: { inset?: boolean }) {
  const { view, openPlan } = usePause();
  const mx = inset ? "max-[899px]:mx-4" : "";
  const [hidden, setHidden] = useState(false);
  if (!view || hidden) return null;
  const t = PAUSE_DICTS[view.lang];
  if (view.paused) {
    return (
      <div role="alert" className={`${mx} flex flex-wrap items-start gap-x-4 gap-y-3 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-5 py-4 text-[#7F1D1D] max-[899px]:px-4`}>
        <span className="flex pt-0.5 text-[#B91C1C]">
          <PauseIcon />
        </span>
        <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-1 max-[899px]:flex-[1_1_0]">
          <strong className="text-[15px]">{fill(t.bannerTitle, { d: view.trialEnd })}</strong>
          <span className="text-[14px] leading-[1.6]">{fill(t.bannerBody, { n: view.days })}</span>
        </div>
        <div className="flex flex-wrap gap-2 max-[899px]:w-full">
          <button type="button" onClick={openPlan} className={`${primary} max-[899px]:flex-1`}>
            {t.choosePlan}
          </button>
          <WhatsAppLink href={view.whatsapp} label={t.whatsapp} className={`${secondary} max-[899px]:flex-1`} />
        </div>
      </div>
    );
  }
  if (!view.paid) return null;
  const paid = view.paid;
  return (
    <div role="status" className={`${mx} flex items-start gap-3 rounded-xl border border-[#86EFAC] bg-[#F0FDF4] px-5 py-4 text-[#14532D] max-[899px]:px-4`}>
      <span className="flex pt-0.5 text-[#15803D]">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <strong className="text-[15px]">{t.paidTitle}</strong>
        <span className="text-[14px] leading-[1.6]">{fill(t.paidBody, { p: paid.plan, d: paid.until })}</span>
      </div>
      <button
        type="button"
        aria-label={t.dismiss}
        onClick={() => {
          setHidden(true);
          dismissPaidNotice(paid.id).catch(() => undefined);
        }}
        className="flex h-8 w-8 flex-none cursor-pointer items-center justify-center border-0 bg-transparent text-[#14532D] max-[899px]:h-11 max-[899px]:w-11"
      >
        <X size={18} />
      </button>
    </div>
  );
}

// Home: what stops and what still works while paused.
export function PausedCard() {
  const { view, openPlan } = usePause();
  if (!view?.paused) return null;
  const t = PAUSE_DICTS[view.lang];
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-[#FCA5A5] bg-white p-6 max-[899px]:p-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="inline-flex h-[26px] items-center gap-1.5 rounded-full bg-[#FEE2E2] px-2.5 text-[13px] font-bold text-[#B91C1C]">
          <PauseIcon size={14} />
          {t.syncPaused}
        </span>
        <h2 className="m-0 text-[20px] font-bold leading-[1.4]">{t.cardTitle}</h2>
      </div>
      <div className="grid grid-cols-2 gap-3.5 max-[899px]:grid-cols-1">
        <div className="rounded-[10px] bg-[#FEF2F2] p-3.5">
          <strong className="text-[14px] text-[#7F1D1D]">{t.pausedNow}</strong>
          <ul className="m-0 mt-2 list-disc ps-[18px] text-[14px] leading-[1.8] text-[#374151]">
            {t.pausedList.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-[10px] bg-[#F0FDF4] p-3.5">
          <strong className="text-[14px] text-[#14532D]">{t.stillWorks}</strong>
          <ul className="m-0 mt-2 list-disc ps-[18px] text-[14px] leading-[1.8] text-[#374151]">
            {t.stillList.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      </div>
      <p className="m-0 text-[14px] leading-[1.7] text-[#4B5563]">{t.cardPay}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={openPlan} className={primary}>
          {t.choosePlan}
        </button>
        <WhatsAppLink href={view.whatsapp} label={t.whatsapp} className={secondary} />
      </div>
    </section>
  );
}

// A grey button with a lock in place of an action the pause stops; pressing
// it says why. Renders nothing when the account isn't paused.
export function LockedButton({ label, className = "" }: { label: string; className?: string }) {
  const { paused, openLocked } = usePause();
  if (!paused) return null;
  return (
    <button
      type="button"
      onClick={openLocked}
      className={`box-border inline-flex h-10 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#E5E7EB] bg-[#F3F4F6] px-4 text-[14px] font-semibold text-[#6B7280] max-[899px]:h-11 ${className}`}
    >
      <LockIcon />
      {label}
    </button>
  );
}

// A short line under a page's table, e.g. the bookings note.
export function PausedNote({ text }: { text: "guestNote" | "calHint" }) {
  const { view } = usePause();
  if (!view?.paused) return null;
  return <p className="m-0 text-[13px] text-[#6B7280]">{PAUSE_DICTS[view.lang][text]}</p>;
}
