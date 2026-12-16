import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireBroker } from "@/lib/broker-auth";
import { getLang } from "@/lib/lang";
import { TEAM_DICTS } from "@/lib/team-i18n";
import { allows } from "@/lib/team-rules";
import { receiptFor } from "@/lib/team-data";
import { PrintButton } from "./PrintButton";

export const metadata: Metadata = { title: "Omnirent · Receipt" };

// A printable receipt for one payment (the design's "PDF" button). The
// browser's print dialog saves it as a PDF. Only people whose role includes
// Plan and billing can open it, and only for their own company.
export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const current = await requireBroker();
  if (!allows(current.access.areas, "bill", "view")) notFound();
  const lang = await getLang();
  const t = TEAM_DICTS[lang];
  const r = await receiptFor(current.broker.id, (await params).id, lang);
  if (!r) notFound();
  const rows: [string, string][] = [
    [t.receiptPaidOn, r.paidOn],
    [t.receiptPlan, `${r.plan} · ${r.units}`],
    [t.receiptPeriod, `${r.months} · ${r.period}`],
    [t.receiptMethod, r.method],
    [t.receiptRef, r.ref || "–"],
  ];
  return (
    <main lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} className="mx-auto flex w-full max-w-[640px] flex-col gap-5 bg-white p-8 print:p-0">
      <div className="flex items-center justify-between gap-4">
        <span dir="ltr" className="text-[22px] font-bold tracking-[-0.02em]">
          <span className="text-[#27500A]">Omni</span>
          <span className="text-[#639922]">rent</span>
        </span>
        <span className="text-[14px] text-[#6B7280]" dir="ltr">
          #{r.number}
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[24px] font-bold">{t.receipt}</h1>
        <span className="text-[15px] text-[#4B5563]">{r.company}</span>
      </div>
      <dl className="m-0 flex flex-col rounded-xl border border-[#E5E7EB]">
        {rows.map(([k, v], i) => (
          <div key={k} className={`flex gap-4 px-4 py-3 ${i ? "border-t border-[#F3F4F6]" : ""}`}>
            <dt className="w-32 flex-none text-[14px] text-[#6B7280]">{k}</dt>
            <dd className="m-0 text-[15px]">{v}</dd>
          </div>
        ))}
        <div className="flex gap-4 border-t border-[#E5E7EB] bg-[#F7FBF2] px-4 py-3">
          <dt className="w-32 flex-none text-[14px] font-semibold text-[#3B6D11]">{t.receiptAmount}</dt>
          <dd className="m-0 text-[18px] font-extrabold">{r.amount}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-2 print:hidden">
        <PrintButton label={t.receiptPrint} />
        <a href="/broker/settings?tab=billing" className="inline-flex h-11 items-center rounded-lg border border-[#D1D5DB] bg-white px-4 text-[15px] font-semibold text-[#111827] no-underline">
          {t.receiptBack}
        </a>
      </div>
    </main>
  );
}
