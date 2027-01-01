"use client";

// Design v111 (ChanPrice "Close one platform"): close the chosen nights on
// some platforms only. The nights stay open on the platforms not picked.

import { useState } from "react";
import { closeOnPlatforms } from "@/app/actions/calendar";
import { V111_DICTS } from "@/lib/v111-i18n";
import type { Lang } from "@/lib/i18n";

export function CloseDialog({
  lang,
  typeIds,
  from,
  to,
  text,
  platforms,
  failedText,
  onClose,
  onDone,
}: {
  lang: Lang;
  typeIds: string[];
  from: string;
  to: string;
  // "Oct 22 to 24 · Zamalek 7B"
  text: [string, string];
  platforms: { id: string; name: string }[];
  failedText: string;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const v = V111_DICTS[lang];
  const [picked, setPicked] = useState<string[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const names = platforms.filter((p) => picked.includes(p.id)).map((p) => p.name);

  const save = async () => {
    if (!picked.length) return setErr(v.closeErr);
    if (platforms.length > 1 && picked.length >= platforms.length) return setErr(v.closeAll);
    setBusy(true);
    setErr("");
    const r = await closeOnPlatforms({ typeIds, from, to, platforms: picked }).catch(() => ({ ok: false as const, error: "failed" as const }));
    setBusy(false);
    if (r.ok) return onDone(v.closedDone(text[0]));
    if (r.error === "signedOut") return window.location.reload();
    setErr(r.error === "all" ? v.closeAll : r.error === "none" ? v.closeErr : failedText);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-[rgba(17,24,39,0.45)] px-4 pt-[160px] max-[899px]:items-end max-[899px]:px-0 max-[899px]:pt-16" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={names.length ? v.closeOnly(names.join(", ")) : v.closeBtn}
        onClick={(e) => e.stopPropagation()}
        className="flex w-[480px] max-w-full flex-col gap-3 rounded-2xl bg-white p-[22px] shadow-[0_20px_50px_rgba(0,0,0,0.25)] max-[899px]:w-full max-[899px]:rounded-b-none"
      >
        <h2 className="m-0 text-[18px] font-bold">{names.length ? v.closeOnly(names.join(", ")) : v.closeBtn}</h2>
        <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{v.closeTxt(text[0], text[1])}</p>
        <div role="group" aria-label={v.platformsLabel} className="flex flex-col gap-2">
          {platforms.map((p) => {
            const on = picked.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => {
                  setPicked((x) => (on ? x.filter((y) => y !== p.id) : [...x, p.id]));
                  setErr("");
                }}
                className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-[10px] px-3.5 text-start text-[15px] font-semibold text-[#111827] ${on ? "border border-[#FCA5A5] bg-[#FEF2F2]" : "border border-[#E5E7EB] bg-white"}`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-5 w-5 flex-none items-center justify-center rounded text-[13px] ${on ? "border border-[#B91C1C] bg-[#B91C1C] text-white" : "border border-[#D1D5DB] bg-white text-transparent"}`}
                >
                  ✓
                </span>
                <span className="flex-1">{p.name}</span>
                <span className={`text-[13px] font-medium ${on ? "text-[#B91C1C]" : "text-[#6B7280]"}`}>{on ? v.willClose : v.staysOpen}</span>
              </button>
            );
          })}
        </div>
        {err && (
          <span role="alert" className="text-[13px] text-[#B91C1C]">
            {err}
          </span>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="inline-flex h-10 cursor-pointer items-center rounded-lg border border-[#D1D5DB] bg-white px-4 text-[14px] font-semibold text-[#111827]">
            {v.cancel}
          </button>
          <button type="button" onClick={save} disabled={busy} className="inline-flex h-10 cursor-pointer items-center rounded-lg border-0 bg-[#B91C1C] px-4 text-[14px] font-semibold text-white disabled:opacity-70">
            {v.closeChosen}
          </button>
        </div>
      </section>
    </div>
  );
}
