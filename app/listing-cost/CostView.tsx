import Link from "next/link";
import { LISTING_COST_DICTS, type ListingCostLang } from "@/lib/listing-cost-i18n";
import { costNote, money, PLATFORM_FEE, type CostRow } from "@/lib/listing-cost-rules";
import type { ListingCostPage } from "@/lib/listing-cost-data";
import { Download, Info, Receipt } from "@/components/ops/icons";

// Ops › Listing cost (Claude Design CostList, CostEmpty, CostPhone; v106).
// Read only: a month picker, four totals, one row per property and the
// footnote with Channex's prices. The month picker and Export CSV are plain
// links, so the page needs no browser code.
export function CostView({ lang, data, months }: { lang: ListingCostLang; data: ListingCostPage; months: string[] }) {
  const t = LISTING_COST_DICTS[lang];
  const { rows, totals, month } = data;
  const th = "whitespace-nowrap border-b border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3 text-start text-[12px] font-semibold text-[#4B5563]";
  const td = "border-b border-[#F3F4F6] px-4 py-3 align-middle text-[14px]";

  const header = (
    <div className="hidden flex-wrap items-end gap-4 min-[900px]:flex">
      <div className="flex min-w-[260px] flex-1 flex-col gap-1.5">
        <h1 className="m-0 text-[28px] font-bold">{t.title}</h1>
        <p className="m-0 text-[15px] text-[#4B5563]">{t.lead}</p>
      </div>
      <MonthPicker t={t} months={months} month={month} />
      <a
        href={`/listing-cost/export?month=${month}`}
        className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#D1D5DB] bg-white px-[18px] text-[15px] font-semibold text-[#111827] no-underline"
      >
        <Download />
        {t.exportCsv}
      </a>
    </div>
  );

  if (rows.length === 0) {
    return (
      <div className="flex flex-col gap-5">
        {header}
        <div className="min-[900px]:hidden">
          <MonthPicker t={t} months={months} month={month} />
        </div>
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-[#D1D5DB] bg-white px-6 py-12 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#EAF3DE] text-[#3B6D11]">
            <Receipt size={26} />
          </span>
          <h2 className="m-0 text-[20px] font-bold">{t.emptyTitle}</h2>
          <p className="m-0 max-w-[460px] text-[15px] leading-[1.7] text-[#4B5563]">{t.emptyBody}</p>
        </div>
      </div>
    );
  }

  const kpis = [
    { label: t.kTotal, value: money(totals.total), sub: t.kTotalSub },
    { label: t.kListings, value: money(totals.listings), sub: t.kListingsSub(totals.billedCount, totals.notBilledCount) },
    { label: t.kFee, value: money(PLATFORM_FEE), sub: t.kFeeSub },
    {
      label: t.kUnits,
      value: totals.billedProperties ? `${totals.billedUnits} + ${totals.billedProperties}` : String(totals.billedUnits),
      sub: totals.billedProperties ? t.kUnitsSubBoth : t.kUnitsSub,
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      {header}

      {/* Desktop */}
      <div className="hidden grid-cols-4 gap-3 min-[900px]:grid">
        {kpis.map((k) => (
          <div key={k.label} className="flex flex-col gap-1.5 rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
            <span className="text-[13px] text-[#6B7280]">{k.label}</span>
            <span dir="ltr" className="text-start text-[24px] font-bold">
              {k.value}
            </span>
            <span className="text-[13px] text-[#6B7280]">{k.sub}</span>
          </div>
        ))}
      </div>

      <div className="hidden overflow-x-auto rounded-xl border border-[#E5E7EB] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)] min-[900px]:block">
        <table className="w-full min-w-[1040px] border-collapse">
          <thead>
            <tr>
              <th className={th}>{t.colProperty}</th>
              <th className={th}>{t.colType}</th>
              <th className={th}>{t.colBilling}</th>
              <th className={th}>{t.colSetup}</th>
              <th className={th}>{t.colUnits}</th>
              <th className={th}>{t.colRates}</th>
              <th className={th}>{t.colMonthly}</th>
              <th className={th}>{t.colStatus}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <CostTableRow key={r.id} r={r} t={t} td={td} />
            ))}
          </tbody>
        </table>
        <div className="flex justify-between px-4 py-3.5 text-[14px] font-semibold">
          <span>{t.listingsTotal}</span>
          <span dir="ltr" className="text-[16px] font-bold">
            {money(totals.listings)}
          </span>
        </div>
      </div>

      {/* Phone */}
      <div className="flex flex-col gap-3 min-[900px]:hidden">
        <MonthPicker t={t} months={months} month={month} />
        <div className="flex flex-col gap-1.5 rounded-xl border border-[#E5E7EB] bg-white p-4">
          <span className="text-[13px] text-[#6B7280]">{t.phoneTotal(t.month(month))}</span>
          <span dir="ltr" className="text-start text-[28px] font-bold">
            {money(totals.total)}
          </span>
          <span className="text-[13px] text-[#6B7280]">{t.phoneTotalSub(money(totals.listings), `$${PLATFORM_FEE}`)}</span>
        </div>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-white p-3">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span dir="auto" className="text-start text-[15px] font-bold">
                  {r.name}
                </span>
                <span className="text-[13px] text-[#6B7280]">
                  {r.type} · {r.setup}
                </span>
              </div>
              <span dir="ltr" className="text-[16px] font-bold tabular-nums">
                {money(r.cost)}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div role="status" className="flex gap-3 rounded-[10px] border border-[#BFDBFE] bg-[#DBEAFE] px-4 py-3.5">
        <span className="flex text-[#1D4ED8]">
          <Info size={20} />
        </span>
        <span className="text-[13px] leading-[1.6] text-[#374151]">{t.footnote}</span>
      </div>
    </div>
  );
}

function CostTableRow({ r, t, td }: { r: CostRow; t: (typeof LISTING_COST_DICTS)["en"]; td: string }) {
  const note = costNote(r, t);
  return (
    <tr>
      <td className={td}>
        <span dir="auto" className="font-semibold">
          {r.name}
        </span>
      </td>
      <td className={td}>
        <div className="flex flex-col gap-1">
          <span>{r.type}</span>
          {r.channexType && (
            <span dir="ltr" className="whitespace-nowrap text-start text-[12px] text-[#6B7280]">
              Channex: {r.channexType}
            </span>
          )}
        </div>
      </td>
      <td className={td}>
        <span
          className={`inline-flex h-6 items-center whitespace-nowrap rounded-md px-2.5 text-[12px] font-semibold ${
            r.billing === "unit" ? "bg-[#EAF3DE] text-[#27500A]" : "bg-[#DBEAFE] text-[#1D4ED8]"
          }`}
        >
          {r.billing === "unit" ? t.perUnit : t.perProperty}
        </span>
      </td>
      <td className={`${td} text-[#4B5563]`}>{r.setup}</td>
      <td className={`${td} text-[#4B5563]`}>{r.units}</td>
      <td className={`${td} whitespace-nowrap text-[#4B5563]`}>{r.rates === null ? "-" : t.rates(r.rates)}</td>
      <td className={td}>
        <div className="flex flex-col gap-0.5">
          <span dir="ltr" className="text-start font-bold">
            {money(r.cost)}
          </span>
          {note.text && <span className={`text-[12px] ${note.warn ? "text-[#B45309]" : "text-[#6B7280]"}`}>{note.text}</span>}
        </div>
      </td>
      <td className={td}>
        <span
          className={`inline-flex h-6 items-center whitespace-nowrap rounded-md px-2.5 text-[12px] font-semibold ${
            r.billed ? "bg-[#DCFCE7] text-[#15803D]" : "bg-[#F3F4F6] text-[#4B5563]"
          }`}
        >
          {r.billed ? t.billed : t.notBilled}
        </span>
      </td>
    </tr>
  );
}

function MonthPicker({ t, months, month }: { t: (typeof LISTING_COST_DICTS)["en"]; months: string[]; month: string }) {
  return (
    <div role="radiogroup" aria-label={t.monthLabel} className="flex gap-1.5">
      {months.map((m) => {
        const on = m === month;
        return (
          <Link
            key={m}
            href={`/listing-cost?month=${m}`}
            role="radio"
            aria-checked={on}
            className={`inline-flex h-10 items-center whitespace-nowrap rounded-full px-3 text-[13px] font-semibold no-underline ${
              on ? "border-[1.5px] border-[#54821C] bg-[#EAF3DE] text-[#27500A]" : "border border-[#D1D5DB] bg-white text-[#374151]"
            }`}
          >
            {t.month(m)}
          </Link>
        );
      })}
    </div>
  );
}
