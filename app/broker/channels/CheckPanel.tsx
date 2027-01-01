"use client";

// Design v111 ChanCheck: the "Check and connect" result inside the guide:
// Booking.com's connection checklist, the platform's refusal with what to
// do, the currency it trades in, and Hotelbeds contracts.

import type { CheckView } from "@/lib/channel-data";
import type { CheckItem } from "@/lib/connect-check-rules";
import { blocked as isBlocked } from "@/lib/connect-check-rules";
import { V111_DICTS } from "@/lib/v111-i18n";
import type { Platform } from "@/lib/channel-catalog";
import { AlertCircle } from "@/components/ops/icons";
import { CheckIcon } from "./parts";
import type { Ctx } from "./types";

const DOT: Record<CheckItem["state"], [string, string]> = {
  ok: ["bg-[#DCFCE7] text-[#15803D]", "✓"],
  no: ["bg-[#FEE2E2] text-[#B91C1C]", "✕"],
  warn: ["bg-[#FEF3C7] text-[#92400E]", "!"],
  na: ["bg-[#F3F4F6] text-[#6B7280]", "–"],
};

// Whether Connect is held back: a required connection is off, the platform
// refused (except "couldn't reach", where Booking.com may still accept a
// little later), or Inntopia has no product linked yet.
export function checkBlocked(p: Platform, c: CheckView): boolean {
  if (c.kind === "list") return isBlocked(c.items);
  if (c.kind === "error") return !(p.id === "bdc" && c.failure === "reach");
  return p.id === "inntopia" && c.products === 0;
}

export function CheckPanel({
  ctx,
  p,
  pid,
  check,
  cur,
  setCur,
  picked,
  setPicked,
  ctErr,
}: {
  ctx: Ctx;
  p: Platform;
  pid: string;
  check: CheckView | "loading";
  cur: string;
  setCur: (c: string) => void;
  picked: string[];
  setPicked: (ids: string[]) => void;
  ctErr: boolean;
}) {
  const v = V111_DICTS[ctx.lang];
  const chip = (i: CheckItem) => (i.state === "na" ? v.chip.unused : v.chip[`${i.required ? "req" : "opt"}-${i.state === "ok" ? "on" : "off"}`]);
  return (
    <div className="flex flex-col gap-3.5">
      {pid && (
        <span dir="ltr" className="self-start text-[13px] text-[#6B7280]">
          {pid}
        </span>
      )}
      {check === "loading" ? (
        <div role="status" className="flex items-center justify-center gap-2.5 py-7 text-[14px] text-[#6B7280]">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#D1D5DB] border-t-[#54821C]" aria-hidden="true" />
          {p.id === "inntopia" ? v.inntopiaChecking : v.checking(p.name)}
        </div>
      ) : check.kind === "list" ? (
        <>
          <span className={`text-[14px] font-semibold ${isBlocked(check.items) ? "text-[#B91C1C]" : "text-[#15803D]"}`}>
            {isBlocked(check.items) ? v.missingN(check.items.filter((i) => i.required && i.state === "no").length) : v.allOn}
          </span>
          <ul className="m-0 flex list-none flex-col gap-0 rounded-[10px] border border-[#E5E7EB] p-0">
            {check.items.map((i) => (
              <li key={i.kind} className="flex gap-3 border-t border-[#F3F4F6] px-3.5 py-3 first:border-t-0">
                <span aria-hidden="true" className={`flex h-6 w-6 flex-none items-center justify-center rounded-full text-[13px] font-bold ${DOT[i.state][0]}`}>
                  {DOT[i.state][1]}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-[14px]">{v.checkItem[i.kind]}</strong>
                    <span className={`rounded-full px-2.5 py-[3px] text-[12px] font-semibold ${DOT[i.state][0]}`}>{chip(i)}</span>
                  </div>
                  {i.state !== "ok" && v.checkFix[i.kind] && <span className="text-[13px] leading-[1.6] text-[#4B5563]">{v.checkFix[i.kind]}</span>}
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : check.kind === "error" ? (
        <>
          <div role="alert" className="flex gap-2.5 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-3 text-[14px] leading-[1.6] text-[#7F1D1D]">
            <span className="mt-0.5 flex text-[#B91C1C]">
              <AlertCircle />
            </span>
            <span>
              <strong>{p.id === "inntopia" && check.failure === "id" ? v.inntopiaWrong : v.failT[check.failure](p.name)}</strong> {check.words ? v.failSays(p.name, check.words) : ""}
            </span>
          </div>
          {!(p.id === "inntopia" && check.failure === "id") && (
            <ol className="m-0 flex flex-col gap-1.5 ps-5 text-[14px] leading-[1.6]">
              <li>{v.failSteps[check.failure](p.name)}</li>
            </ol>
          )}
        </>
      ) : (
        <div role="note" className={`flex gap-2.5 rounded-[10px] px-3.5 py-3 text-[14px] leading-[1.6] ${p.id === "inntopia" && check.products === 0 ? "border border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]" : "border border-[#C0DD97] bg-[#F7FBF1] text-[#27500A]"}`}>
          <span className="mt-0.5 flex">
            <CheckIcon size={18} />
          </span>
          <span>
            {p.id === "inntopia" ? (check.products ? v.inntopiaOk(check.products) : v.inntopiaNoCodes) : check.contracts ? v.okContracts : v.okFound(p.name)}
          </span>
        </div>
      )}

      {check !== "loading" && check.kind !== "error" && check.currency && check.currency !== check.own && (
        <div className="flex flex-col gap-1.5">
          <span id="chk-cur" className="text-[14px] font-medium">
            {v.curLabel}
          </span>
          <div role="radiogroup" aria-labelledby="chk-cur" className="flex gap-1.5">
            {[check.own, check.currency].map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={cur === c}
                onClick={() => setCur(c)}
                className={`h-10 cursor-pointer rounded-lg px-3.5 text-[14px] font-semibold ${cur === c ? "border border-[#54821C] bg-[#F7FBF1] text-[#27500A]" : "border border-[#D1D5DB] bg-white text-[#111827]"}`}
              >
                {c}
              </button>
            ))}
          </div>
          <span className="text-[13px] leading-[1.6] text-[#6B7280]">{v.curNote(p.name, check.currency)}</span>
        </div>
      )}

      {check !== "loading" && check.kind === "ok" && check.contracts && check.contracts.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span id="chk-ct" className="text-[14px] font-medium">
            {v.contractsT}
          </span>
          <span className="text-[13px] text-[#6B7280]">{v.contractsSub}</span>
          <div role="group" aria-labelledby="chk-ct" className="flex flex-col gap-2">
            {check.contracts.map((c) => {
              const on = picked.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => setPicked(on ? picked.filter((x) => x !== c.id) : [...picked, c.id])}
                  className={`flex cursor-pointer items-start gap-3 rounded-[10px] px-3.5 py-3 text-start ${on ? "border border-[#54821C] bg-[#F7FBF1]" : "border border-[#E5E7EB] bg-white"}`}
                >
                  <span aria-hidden="true" className={`mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded text-[12px] ${on ? "border border-[#54821C] bg-[#54821C] text-white" : "border border-[#D1D5DB] bg-white text-transparent"}`}>
                    ✓
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <strong className="text-[14px]">{c.title}</strong>
                    {c.note && <span className="text-[13px] text-[#6B7280]">{c.note}</span>}
                  </span>
                </button>
              );
            })}
          </div>
          {ctErr && (
            <span role="alert" className="text-[13px] text-[#B91C1C]">
              {v.contractsErr}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
