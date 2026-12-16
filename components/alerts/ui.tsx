"use client";

// Small pieces shared by the broker Alerts page and Ops › Alerts (Claude
// Design App_Alerts and Ops_Alerts, v104): the level badge, the platform
// tile, the spinner and the dialog frame drawn in the design.

import { useEffect } from "react";
import { Close } from "@/components/broker/booking-icons";

export const LEVEL_STYLE: Record<string, { badge: string; bar: string }> = {
  urgent: { badge: "bg-[#FEE2E2] text-[#B91C1C]", bar: "border-s-[#DC2626]" },
  important: { badge: "bg-[#FEF3C7] text-[#92400E]", bar: "border-s-[#F59E0B]" },
  info: { badge: "bg-[#DBEAFE] text-[#1D4ED8]", bar: "border-s-[#3B82F6]" },
  ops: { badge: "bg-[#EDE9FE] text-[#5B21B6]", bar: "border-s-[#7C3AED]" },
};

export function LevelBadge({ level, label }: { level: string; label: string }) {
  return <span className={`whitespace-nowrap rounded-full px-2 py-[3px] text-[12px] font-bold ${LEVEL_STYLE[level]?.badge ?? ""}`}>{label}</span>;
}

export function Tile({ ini, color, size = 22 }: { ini: string; color: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{ background: color, width: size, height: size, borderRadius: size > 24 ? 7 : 6, fontSize: size > 24 ? 12 : 11 }}
      className="inline-flex flex-none items-center justify-center font-bold text-white"
    >
      {ini}
    </span>
  );
}

export function Spinner() {
  return <span aria-hidden="true" className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/50 border-t-white" />;
}

export const btn =
  "inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg font-semibold no-underline disabled:cursor-not-allowed disabled:opacity-60";
export const B = {
  primary: `${btn} h-11 px-4 text-[15px] bg-[#639922] text-white border-0`,
  secondary: `${btn} h-11 px-4 text-[15px] bg-white text-[#111827] border border-[#D1D5DB]`,
  danger: `${btn} h-11 px-4 text-[15px] bg-[#DC2626] text-white border-0`,
  sPrimary: `${btn} h-9 px-3 text-[13px] bg-[#639922] text-white border-0`,
  sSecondary: `${btn} h-9 px-3 text-[13px] bg-white text-[#111827] border border-[#D1D5DB]`,
};

// The dialog as drawn in the design: a card near the top of the page with a
// title bar, a body and a footer of buttons. Escape and the backdrop close it.
export function Modal({
  title,
  closeLabel,
  onClose,
  children,
  footer,
  width = 560,
}: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: React.ReactNode;
  footer: React.ReactNode;
  width?: number;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[rgba(17,24,39,0.45)] pt-[90px] max-[899px]:pt-6" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        style={{ width }}
        className="mb-6 box-border max-w-[calc(100%-24px)] overflow-hidden rounded-2xl bg-white shadow-[0_24px_60px_rgba(0,0,0,0.3)]"
      >
        <div className="flex items-start gap-3 border-b border-[#E5E7EB] px-5 py-[18px]">
          <h2 className="m-0 flex-1 text-[18px] font-bold leading-[1.4]">{title}</h2>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-[#4B5563]">
            <Close />
          </button>
        </div>
        <div className="flex flex-col gap-4 p-5">{children}</div>
        <div className="flex flex-wrap gap-2.5 border-t border-[#E5E7EB] px-5 py-4">{footer}</div>
      </section>
    </div>
  );
}

// The grey "platform · property / title" box at the top of each dialog.
export function Subject({ top, title }: { top: string; title: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-[10px] border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-3">
      <span className="text-[13px] text-[#6B7280]">{top}</span>
      <span className="text-[15px] font-semibold">{title}</span>
    </div>
  );
}

export function ErrorBox({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="flex gap-2.5 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-3 text-[14px] leading-[1.6] text-[#991B1B]">
      <span className="flex pt-0.5">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" x2="12" y1="8" y2="12" />
          <line x1="12" x2="12.01" y1="16" y2="16" />
        </svg>
      </span>
      <span>{children}</span>
    </div>
  );
}

export function WarnIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </svg>
  );
}

export function ClockIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

export function CheckCircle({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      <circle cx="12" cy="12" r="10" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

export function ExternalIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      <path d="M15 3h6v6" />
      <path d="M10 14 21 3" />
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </svg>
  );
}
