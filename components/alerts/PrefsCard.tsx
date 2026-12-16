"use client";

// My profile › Alerts (Claude Design v104, board AccSettingsAlerts): which
// alert levels reach this person on WhatsApp and by email. Urgent is always
// on; each other switch saves as soon as it is pressed.

import { useState } from "react";
import { ALERT_DICTS } from "@/lib/alert-i18n";
import { fill, type AlertPrefs, type PrefKey } from "@/lib/alert-rules";
import { saveAlertPref } from "@/app/actions/alerts";

type Lang = "ar" | "en";

function Sw({ on, locked, label, onClick }: { on: boolean; locked: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-disabled={locked}
      aria-label={label}
      onClick={onClick}
      className={`relative h-6 w-11 flex-none rounded-full border-0 p-0 ${on ? "bg-[#54821C]" : "bg-[#D1D5DB]"} ${locked ? "cursor-not-allowed opacity-55" : "cursor-pointer"}`}
    >
      <span className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white transition-[inset-inline-start] duration-150 ${on ? "start-[23px]" : "start-[3px]"}`} />
    </button>
  );
}

export function AlertPrefsCard({ lang, initial, waFrom, onToast }: { lang: Lang; initial: AlertPrefs; waFrom: string; onToast: (s: string) => void }) {
  const t = ALERT_DICTS[lang];
  const [prefs, setPrefs] = useState(initial);
  const [hint1, hint2] = t.profHint.split("{wa}");
  const rows: { l: string; d: string; wa: PrefKey | null; em: PrefKey | null }[] = [
    { l: t.urgent, d: t.lvUrgentDesc, wa: null, em: null },
    { l: t.important, d: t.lvImportantDesc, wa: "impWa", em: "impEmail" },
    { l: t.info, d: t.lvInfoDesc, wa: "infWa", em: "infEmail" },
  ];

  async function toggle(key: PrefKey | null) {
    if (!key) return onToast(t.urgentLocked);
    const before = prefs;
    const on = !prefs[key];
    setPrefs({ ...prefs, [key]: on });
    try {
      const r = await saveAlertPref(key, on);
      if (!r.ok) {
        setPrefs(before);
        if ("error" in r && r.error === "signedOut") return window.location.assign("/broker/login");
      }
      onToast(r.toast || t.tFailed);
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
      <div role="table" aria-label={t.profTitle} className="flex flex-col overflow-hidden rounded-[10px] border border-[#E5E7EB]">
        <div role="row" className="flex gap-3 bg-[#F9FAFB] px-3.5 py-2.5 text-[13px] font-bold text-[#4B5563]">
          <span role="columnheader" className="flex-1">
            {t.colLevel}
          </span>
          <span role="columnheader" className="w-16 text-center">
            {t.colWa}
          </span>
          <span role="columnheader" className="w-16 text-center">
            {t.colEmail}
          </span>
        </div>
        {rows.map((r) => {
          const lock = !r.wa;
          return (
            <div key={r.l} role="row" className="flex items-center gap-3 border-t border-[#F3F4F6] px-3.5 py-3">
              <span role="cell" className="flex flex-1 flex-col gap-0.5">
                <span className="flex items-center gap-1.5 text-[15px] font-semibold">
                  {r.l}
                  {lock && (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#F3F4F6] px-2 py-[3px] text-[12px] font-bold text-[#374151]">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
                        <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                      </svg>
                      {t.alwaysOn}
                    </span>
                  )}
                </span>
                <span className="text-[13px] leading-[1.5] text-[#6B7280]">{r.d}</span>
              </span>
              <span role="cell" className="flex w-16 justify-center">
                <Sw on={lock || prefs[r.wa as PrefKey]} locked={lock} label={fill("{c} · {l}", { c: t.colWa, l: r.l })} onClick={() => toggle(r.wa)} />
              </span>
              <span role="cell" className="flex w-16 justify-center">
                <Sw on={lock || prefs[r.em as PrefKey]} locked={lock} label={fill("{c} · {l}", { c: t.colEmail, l: r.l })} onClick={() => toggle(r.em)} />
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
