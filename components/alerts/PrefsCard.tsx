"use client";

// My profile › Alerts (Claude Design v109, board AccSettingsAlerts): email
// always goes for every level; WhatsApp is the person's own switch per row
// (urgent, important, info, payment receipts), off until turned on. On a
// trial or a plan without WhatsApp the column is dimmed and locked.

import { useState } from "react";
import { ALERT_DICTS } from "@/lib/alert-i18n";
import { fill, type AlertPrefs } from "@/lib/alert-rules";
import { saveAlertPref } from "@/app/actions/alerts";

type Lang = "ar" | "en";
type WaKey = "urgWa" | "impWa" | "infWa" | "rcptWa";

function Lock() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

export function AlertPrefsCard({
  lang,
  initial,
  waFrom,
  waPlan,
  onToast,
  onUpgrade,
}: {
  lang: Lang;
  initial: AlertPrefs;
  waFrom: string;
  waPlan: boolean;
  onToast: (s: string) => void;
  onUpgrade: () => void;
}) {
  const t = ALERT_DICTS[lang];
  const [prefs, setPrefs] = useState(initial);
  const [hint1, hint2] = t.profHint.split("{wa}");
  const locked = !waPlan;
  const rows: { l: string; d: string; sub: string; key: WaKey }[] = [
    { l: t.urgent, d: t.lvUrgentDesc, sub: t.lvUrgentSub, key: "urgWa" },
    { l: t.important, d: t.lvImportantDesc, sub: "", key: "impWa" },
    { l: t.info, d: t.lvInfoDesc, sub: "", key: "infWa" },
    { l: t.lvReceipts, d: t.lvReceiptsDesc, sub: "", key: "rcptWa" },
  ];

  async function toggle(label: string, key: WaKey) {
    if (locked) return onToast(t.waPaidToast);
    const before = prefs;
    const on = !prefs[key];
    setPrefs({ ...prefs, [key]: on });
    try {
      const r = await saveAlertPref(key, on);
      if (!r.ok) {
        setPrefs(before);
        if ("error" in r && r.error === "signedOut") return window.location.assign("/broker/login");
        return onToast(r.toast || t.tFailed);
      }
      onToast(fill(on ? t.tWaOn : t.tWaOff, { l: label }));
    } catch {
      setPrefs(before);
      onToast(t.tFailed);
    }
  }

  return (
    <section aria-labelledby="hntf" className="flex flex-col gap-4 rounded-xl border border-[#E5E7EB] bg-white p-5">
      <div className="flex flex-col gap-1">
        <h2 id="hntf" className="m-0 flex items-center gap-2 text-[18px] font-bold">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
            <path d="M10.268 21a2 2 0 0 0 3.464 0" />
            <path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" />
          </svg>
          {t.profTitle}
        </h2>
        <span className="text-[13px] leading-[1.5] text-[#6B7280]">
          {hint1}
          <span dir="ltr" className="whitespace-nowrap">{waFrom}</span>
          {hint2 ?? ""}
        </span>
      </div>
      {locked && (
        <div role="note" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[10px] border border-[#D1D5DB] bg-[#F3F4F6] px-3.5 py-3 text-[14px] leading-[1.6] text-[#374151]">
          <span className="flex">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
              <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </span>
          <span className="flex-1">{t.waPaidNote}</span>
          <button type="button" onClick={onUpgrade} className="cursor-pointer border-0 bg-transparent p-0 text-[14px] font-bold text-[#3B6D11] underline">
            {t.waUpgrade}
          </button>
        </div>
      )}
      <div role="table" aria-label={t.profTitle} className="flex flex-col overflow-hidden rounded-[10px] border border-[#E5E7EB]">
        <div role="row" className="flex gap-3 bg-[#F9FAFB] px-3.5 py-2.5 text-[13px] font-bold text-[#4B5563]">
          <span role="columnheader" className="flex-1">
            {t.colLevel}
          </span>
          <span role="columnheader" className={`w-16 text-center ${locked ? "opacity-45" : ""}`}>
            {t.colWa}
          </span>
          <span role="columnheader" className="w-[104px] text-center">
            {t.colEmail}
          </span>
        </div>
        {rows.map((r) => {
          const on = !locked && prefs[r.key];
          return (
            <div key={r.key} role="row" className="flex items-center gap-3 border-t border-[#F3F4F6] px-3.5 py-3">
              <span role="cell" className="flex flex-1 flex-col gap-0.5">
                <span className="text-[15px] font-semibold">{r.l}</span>
                <span className="text-[13px] leading-[1.5] text-[#6B7280]">{r.d}</span>
                {r.sub && <span className="text-[12px] leading-[1.5] text-[#92400E]">{r.sub}</span>}
              </span>
              <span role="cell" className={`flex w-16 justify-center ${locked ? "opacity-45" : ""}`}>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-disabled={locked}
                  aria-label={fill("{c} · {l}", { c: t.colWa, l: r.l })}
                  onClick={() => toggle(r.l, r.key)}
                  className={`relative h-6 w-11 flex-none cursor-pointer rounded-full border-0 p-0 ${on ? "bg-[#54821C]" : "bg-[#D1D5DB]"}`}
                >
                  <span className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white transition-[inset-inline-start] duration-150 ${on ? "start-[23px]" : "start-[3px]"}`} />
                </button>
              </span>
              <span role="cell" className="flex w-[104px] justify-center">
                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#F3F4F6] px-2 py-[3px] text-[12px] font-bold text-[#374151]">
                  <Lock />
                  {t.alwaysOn}
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
