"use client";

import { currencyLabel, firstIncompleteStep, formatMoney, isHostelForm, parseNumber, pricedUnits, type StepContext } from "@/lib/property-rules";
import { V110_DICTS } from "@/lib/v110-i18n";
import { hostelLines } from "./StepHostelRooms";
import { CheckCircle } from "@/components/ops/icons";
import { AlertTriangle } from "@/components/broker/property-icons";
import type { StepProps } from "./types";
import { openChecks, reviewChecks, type ReviewCheck } from "@/lib/review-checks";

// Step 8: what will be published, grouped as in the design, each with an
// Edit link back to its step.
export function StepReview({ form, p, lang, options, goTo, photos, ctx, reviewOk = [], setReviewOk, openRooms }: StepProps & { ctx: StepContext; reviewOk?: string[]; setReviewOk?: (ok: string[]) => void }) {
  // Design v110 hostel form: Rooms and beds instead of Units and Rates.
  const hostel = isHostelForm(form);
  const v = V110_DICTS[lang].hostel;
  const rooms = options.hostelRooms ?? [];
  const hl = hostelLines(rooms, lang, form.currency);
  const name = (x?: { nameAr: string; nameEn: string }) => (x ? (lang === "ar" ? x.nameAr : x.nameEn) : "");
  const type = options.types.find((t) => t.id === form.typeId);
  const country = options.countries.find((c) => c.id === form.countryId);
  const city = country?.cities.find((c) => c.id === form.cityId);
  const priced = pricedUnits(form);
  const prices = priced.map(({ unit }) => parseNumber(unit.rate.price)).filter((n): n is number => n !== null && n > 0);
  const derived = priced.filter(({ unit }) => unit.rate.derived);
  const rateCount = priced.length + derived.length;
  const unitTypes = priced.length;
  const minStays = [...new Set(priced.map(({ unit }) => unit.rate.minStay))];
  const sep = lang === "ar" ? "، " : ", ";
  const incomplete = firstIncompleteStep(form, ctx);
  const money = (n: number) => formatMoney(n, form.currency, lang);
  const pricesText = prices.length
    ? lang === "ar"
      ? `${prices.map((n) => n.toLocaleString("en-US")).join(" / ")} ${currencyLabel(form.currency, lang)}`
      : `${form.currency} ${prices.map((n) => n.toLocaleString("en-US")).join(" / ")}`
    : "-";
  const firstDerived = derived[0]?.unit.rate;

  const unitSections: { title: string; step: number; rows: [string, string][] }[] = hostel
    ? [{ title: v.roomsTitle, step: 3, rows: [[hl.total, ""] as [string, string], ...hl.lines.map((l) => [l, ""] as [string, string])] }]
    : [
        {
          title: p.units,
          step: 3,
          rows: priced.map(({ key, unit }) => [
            key === "whole" ? p.wholeApartment : unit.name || "-",
            form.rentMode === "WHOLE" ? p.unitLine(Number(unit.count) || 1, Number(unit.adults) || 0) : p.roomLine(Number(unit.adults) || 0),
          ]),
        },
        {
          title: p.rates,
          step: 4,
          rows: [
            [p.standard, pricesText],
            ...(firstDerived
              ? [[firstDerived.derivedName || p.nonRefundable, firstDerived.adjustment === "decrease_amount" ? p.amountOff(money(parseNumber(firstDerived.adjustValue) ?? 0)) : p.percentOff(firstDerived.adjustValue)] as [string, string]]
              : []),
            [p.colMinStay, minStays.length === 1 ? p.nightsCount(Number(minStays[0]) || 1) : minStays.join(" / ")],
          ],
        },
      ];
  const sections: { title: string; step: number; rows: [string, string][] }[] = [
    {
      title: p.basics,
      step: 1,
      rows: [
        [p.type, name(type) || "-"],
        [p.publicTitle, form.titleEn || "-"],
        [p.contact, form.email || "-"],
      ],
    },
    {
      title: p.location,
      step: 2,
      rows: [
        [p.countryCity, [name(country), name(city)].filter(Boolean).join(" · ") || "-"],
        [p.compound, form.compound || "-"],
        [p.timezone, country?.timezone ?? "-"],
      ],
    },
    ...unitSections,
    {
      title: p.policiesTitle,
      step: 5,
      rows: [
        [p.cancellation, p.policies[form.cancellationPolicy]?.[0] ?? "-"],
        [p.checkInOut, `${form.checkInTime} / ${form.checkOutTime}`],
        [p.petsSmokingShort, `${p.petsPolicies[form.petsPolicy] ?? "-"} · ${p.smokingPolicies[form.smokingPolicy] ?? "-"}`],
      ],
    },
    {
      title: p.content,
      step: 7,
      rows: [
        [p.photosRow, p.photoCount(photos.length)],
        [p.descriptionShort, form.descriptionEn ? (form.descriptionAr ? p.englishArabic : p.englishOnly) : "-"],
        [p.steps[5], form.taxes.length ? form.taxes.map((t) => t.name).join(sep) : p.none],
      ],
    },
  ];

  // Design v106: warnings to accept, errors to fix, links to confirm.
  const checks = reviewChecks(form, photos.length, ctx.hostelHold);
  const open = openChecks(checks, reviewOk);
  const checkText = (c: ReviewCheck) =>
    c.id === "price" ? p.rv.price(money(c.v.w), money(c.v.r)) : c.id === "nr" ? p.rv.nr(c.v.p) : c.id === "cap" ? p.rv.cap(c.v.c, c.v.r) : c.id === "max" ? p.rv.max(c.v.m, c.v.h) : c.id === "photos" ? p.rv.photos : p.rv.links(c.v.n);
  const accept = (id: string) => setReviewOk?.([...new Set([...reviewOk, id])]);

  return (
    <>
      {checks.length > 0 && (
        <section aria-labelledby="rv-title" className="flex flex-col gap-3 rounded-xl border border-[#E5E7EB] bg-white p-5">
          <h2 id="rv-title" className={`m-0 text-[16px] font-bold ${open.length ? "text-[#92400E]" : "text-[#15803D]"}`}>
            {open.length ? p.rv.open(open.length) : p.rv.ready}
          </h2>
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {checks.map((c) => {
              const isOpen = open.includes(c);
              const meant = !isOpen && c.kind === "warn";
              const tag = meant ? p.rv.intended : !isOpen ? p.rv.done : c.kind === "error" ? p.rv.mustFix : c.kind === "confirm" ? p.rv.needsConfirm : p.rv.warning;
              const tone = meant ? "bg-[#F3F4F6] text-[#374151]" : !isOpen ? "bg-[#DCFCE7] text-[#15803D]" : c.kind === "error" ? "bg-[#FEE2E2] text-[#B91C1C]" : "bg-[#FEF3C7] text-[#92400E]";
              return (
                <li key={c.id} className="flex flex-col gap-2 rounded-lg border border-[#F3F4F6] p-3">
                  <div className="flex flex-wrap items-start gap-2">
                    <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-[12px] font-bold ${tone}`}>{tag}</span>
                    <span className="min-w-0 flex-1 text-[14px] leading-[1.6]">{checkText(c)}</span>
                  </div>
                  {isOpen && (
                    <div className="flex flex-wrap gap-2">
                      {c.kind === "confirm" ? (
                        <button type="button" onClick={() => accept(c.id)} className="inline-flex h-9 cursor-pointer items-center rounded-lg border-0 bg-[#54821C] px-3 text-[14px] font-semibold text-white hover:bg-[#466D17]">
                          {p.rv.confirmLinks}
                        </button>
                      ) : (
                        <button type="button" onClick={() => goTo(c.step)} aria-label={`${p.rv.fix}: ${checkText(c)}`} className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-[#D1D5DB] bg-white px-3 text-[14px] font-semibold text-[#111827]">
                          {p.rv.fix}
                        </button>
                      )}
                      {c.kind === "warn" && (
                        <button type="button" onClick={() => accept(c.id)} className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-[#D1D5DB] bg-white px-3 text-[14px] font-semibold text-[#374151]">
                          {p.rv.meant}
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {hostel && !rooms.length ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-4 py-3.5 text-[14px] text-[#B91C1C]">
          <AlertTriangle className="flex-none" />
          <span className="min-w-0 flex-1">
            {v.publishBlocked}{" "}
            <button type="button" onClick={openRooms} className="cursor-pointer border-0 bg-transparent p-0 font-semibold text-[#B91C1C] underline">
              {v.open}
            </button>
          </span>
        </div>
      ) : incomplete === null ? (
        <>
          <div className="flex gap-3 rounded-xl border border-[#BBF7D0] bg-[#DCFCE7] px-4 py-3.5">
            <CheckCircle size={20} className="mt-0.5 flex-none text-[#15803D]" />
            <div className="flex flex-col gap-0.5">
              <span className="text-[14px] font-semibold text-[#15803D]">{p.readyToPublish}</span>
              {!hostel && <span className="text-[13px] text-[#1F2937]">{p.readyBody(unitTypes, rateCount)}</span>}
            </div>
          </div>
          <div className="flex gap-3 rounded-xl border border-[#FDE68A] bg-[#FEF3C7] px-4 py-3.5">
            <AlertTriangle className="mt-0.5 flex-none text-[#B45309]" />
            <div className="flex flex-col gap-0.5">
              <span className="text-[14px] font-semibold text-[#B45309]">{p.lockedAfterSync}</span>
              <span className="text-[13px] text-[#1F2937]">{p.lockedBody(currencyLabel(form.currency, lang))}</span>
            </div>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-4 py-3.5">
          <AlertTriangle className="flex-none text-[#B91C1C]" />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-[14px] font-semibold text-[#B91C1C]">{p.notReady}</span>
            <span className="text-[13px] text-[#1F2937]">{p.notReadyBody(hostel ? v.steps[[1, 2, 3, 5, 6, 7, 8].indexOf(incomplete)] ?? p.steps[incomplete - 1] : p.steps[incomplete - 1])}</span>
          </div>
          <button type="button" onClick={() => goTo(incomplete)} className="cursor-pointer text-[14px] font-semibold text-[#B91C1C] underline">
            {p.goToStep}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 min-[1100px]:grid-cols-2">
        {sections.map((s) => (
          <section key={s.title} className="flex flex-col gap-3 rounded-xl border border-[#E5E7EB] bg-white p-5">
            <div className="flex items-center gap-2">
              <CheckCircle size={18} className="text-[#3B6D11]" />
              <h2 className="m-0 flex-1 text-[16px] font-bold">{s.title}</h2>
              <button type="button" onClick={() => goTo(s.step)} className="cursor-pointer text-[14px] font-semibold text-[#3B6D11] underline">
                {p.edit}
              </button>
            </div>
            <dl className="m-0 grid grid-cols-[minmax(110px,40%)_1fr] gap-x-4 gap-y-1.5 text-[14px]">
              {s.rows.map(([k, val], i) => (
                <div key={i} className="contents">
                  {val === "" ? (
                    <dd className={`col-span-2 m-0 break-words ${i === 0 ? "font-semibold" : ""} ${!rooms.length && hostel ? "text-[#B91C1C]" : ""}`}>{k}</dd>
                  ) : (
                    <>
                      <dt className="text-[#4B5563]">{k}</dt>
                      <dd className="m-0 break-words font-semibold">{val}</dd>
                    </>
                  )}
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </>
  );
}
