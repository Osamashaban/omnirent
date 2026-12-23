"use client";

import { useEffect, useRef, useState } from "react";
import { ROOMS_DICTS } from "@/lib/rooms-i18n";

// "Couldn't load your rooms", as on the design, inside the app frame. The
// language is taken from the frame around it.
export default function RoomsError({ reset }: { error: Error; reset: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [lang, setLang] = useState<"ar" | "en">("en");
  useEffect(() => {
    if (box.current?.closest("[lang]")?.getAttribute("lang") === "ar") setLang("ar");
  }, []);
  const t = ROOMS_DICTS[lang];
  return (
    <main className="flex w-full max-w-[1280px] flex-col gap-4 px-4 py-4 min-[900px]:px-9 min-[900px]:py-6">
      <div ref={box} className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-[#E5E7EB] bg-white px-6 py-12 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#FEE2E2] text-[#B91C1C]">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" x2="12" y1="8" y2="12" />
            <line x1="12" x2="12.01" y1="16" y2="16" />
          </svg>
        </span>
        <h1 className="m-0 text-[20px] font-bold">{t.errTitle}</h1>
        <p className="m-0 text-[15px] text-[#4B5563]">{t.errBody}</p>
        <button type="button" onClick={reset} className="inline-flex h-11 cursor-pointer items-center justify-center rounded-lg border border-[#D1D5DB] bg-white px-4 text-[15px] font-semibold text-[#111827]">
          {t.retry}
        </button>
      </div>
    </main>
  );
}
