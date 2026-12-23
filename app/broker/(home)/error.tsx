"use client";

import { useEffect, useRef, useState } from "react";
import { HOME_DICTS } from "@/lib/home-i18n";

// Shown when Home fails to load, inside the app frame. The language is taken
// from the frame around it.
export default function HomeError({ reset }: { error: Error; reset: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [lang, setLang] = useState<"ar" | "en">("en");
  useEffect(() => {
    if (box.current?.closest("[lang]")?.getAttribute("lang") === "ar") setLang("ar");
  }, []);
  const t = HOME_DICTS[lang];
  return (
    <main className="flex w-full max-w-[1280px] flex-col gap-4 px-4 py-4 min-[900px]:px-9 min-[900px]:py-6">
      <div ref={box} className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-[#E5E7EB] bg-white px-6 py-14 text-center">
        <h1 className="m-0 text-[20px] font-bold">{t.loadErrorTitle}</h1>
        <p className="m-0 max-w-[460px] text-[15px] text-[#4B5563]">{t.loadErrorBody}</p>
        <button type="button" onClick={reset} className="inline-flex h-11 cursor-pointer items-center justify-center rounded-lg border border-[#D1D5DB] bg-white px-4 text-[15px] font-semibold text-[#111827]">
          {t.retry}
        </button>
      </div>
    </main>
  );
}
