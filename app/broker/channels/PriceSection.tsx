"use client";

// Design v111 ChanPrice: "Price on this platform". Same price, or higher or
// lower by a percent or a fixed amount per night; a different value per unit
// type; and a longer min stay on this platform only.

import { useState } from "react";
import { V111_DICTS } from "@/lib/v111-i18n";
import { accountOf } from "@/lib/channel-rules";
import { guestPrice, readPriceInput, type PlatformPrice, type PriceErrors, type PriceKind, type PriceMode } from "@/lib/platform-price-rules";
import type { Platform } from "@/lib/channel-catalog";
import { savePrice } from "@/app/actions/channels";
import { btn, fieldClass } from "./parts";
import type { Ctx } from "./types";

const num = (n: number, lang: string) => n.toLocaleString(lang === "ar" ? "ar-EG" : "en-US");

export function PriceSection({ ctx, p, onCancel }: { ctx: Ctx; p: Platform; onCancel?: () => void }) {
  const v = V111_DICTS[ctx.lang];
  const { data } = ctx;
  const acc = accountOf(data, p.id);
  const startMode = (acc?.priceMode ?? "same") as PriceMode;
  const startKind: PriceKind = acc?.priceKind === "fixed" ? "fixed" : "pct";
  const [kind, setKind] = useState<"same" | PriceKind>(startMode === "same" ? "same" : startKind);
  const [dir, setDir] = useState<"up" | "down">(startMode === "down" ? "down" : "up");
  const startVal = startMode === "same" ? 0 : startKind === "fixed" ? (acc?.priceAmount ?? 0) : (acc?.pricePct ?? 0);
  const [val, setVal] = useState(startVal ? String(startVal) : "");
  // The unit types linked to this platform, each once.
  const typeIds = [...new Set(data.links.filter((l) => l.platform === p.id).map((l) => l.unitTypeId))];
  const units = typeIds.map((id) => data.units.find((u) => u.id === id)).filter((u): u is NonNullable<typeof u> => !!u);
  const [tv, setTv] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      typeIds.map((id) => {
        const link = data.links.find((l) => l.platform === p.id && l.unitTypeId === id && l.priceValue !== null);
        return [id, link?.priceValue ? String(link.priceValue) : ""];
      }),
    ),
  );
  const [ms, setMs] = useState(acc?.minStay ? String(acc.minStay) : "");
  const [errors, setErrors] = useState<PriceErrors>({});
  const general = Math.max(1, ...units.map((u) => u.minStay));
  const currencyOf = (unitId: string) => data.props.find((x) => x.id === data.units.find((u) => u.id === unitId)?.propertyId)?.currency ?? "";
  const cur = units[0] ? currencyOf(units[0].id) : (data.props[0]?.currency ?? "");

  const mode: PriceMode = kind === "same" ? "same" : dir;
  const valueNum = Number(val) || 0;
  const price: PlatformPrice = { mode, kind: kind === "fixed" ? "fixed" : "pct", pct: kind === "pct" ? valueNum : 0, amount: kind === "fixed" ? valueNum : 0 };
  const typeVal = (id: string) => (tv[id] && /^\d+$/.test(tv[id]) ? Number(tv[id]) : null);

  const input = () => ({ mode, kind: kind === "fixed" ? "fixed" : "pct", value: kind === "same" ? "" : val, types: kind === "same" ? {} : tv, minStay: ms });

  const save = async () => {
    const check = readPriceInput(input(), typeIds, general);
    if (!check.ok) {
      setErrors(check.errors);
      return ctx.say(v.fixRed);
    }
    setErrors({});
    const r = await ctx.run(() => savePrice({ platform: p.id, ...input() }));
    if (r) ctx.say(v.priceSaved(p.name));
  };

  const ex = units[0];
  const exBase = ex?.price ?? 0;

  const seg = (on: boolean) => (on ? "bg-white text-[#111827] shadow-[0_1px_2px_rgba(0,0,0,0.1)]" : "bg-transparent text-[#4B5563]");
  const dirCls = (on: boolean) => (on ? "border border-[#54821C] bg-[#F7FBF1] text-[#27500A]" : "border border-[#D1D5DB] bg-white text-[#111827]");
  const red = "border-[#DC2626]";

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-[#E5E7EB] bg-white p-4 min-[900px]:p-[22px]">
      <div>
        <h2 className="m-0 text-[18px] font-bold">{v.priceTitle(p.name)}</h2>
        <p className="m-0 mt-1 text-[14px] leading-[1.6] text-[#4B5563]">{v.priceIntro}</p>
      </div>
      <div role="radiogroup" aria-label={v.priceTitle(p.name)} className="flex gap-0.5 rounded-lg bg-[#F3F4F6] p-[3px]">
        {(
          [
            ["same", v.samePrice],
            ["pct", v.percent],
            ["fixed", v.fixed],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => {
              setKind(k);
              setErrors({});
              if (k !== kind) setVal(k === "same" ? "" : k === "fixed" ? "100" : "15");
            }}
            className={`h-9 flex-1 cursor-pointer rounded-md border-0 text-[14px] font-semibold ${seg(kind === k)}`}
          >
            {label}
          </button>
        ))}
      </div>

      {kind !== "same" && (
        <>
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="flex flex-col gap-1.5">
              <span id="price-dir" className="text-[14px] font-medium">
                {v.direction}
              </span>
              <div role="radiogroup" aria-labelledby="price-dir" className="flex gap-1.5">
                {(
                  [
                    ["up", v.higher],
                    ["down", v.lower],
                  ] as const
                ).map(([d, label]) => (
                  <button key={d} type="button" role="radio" aria-checked={dir === d} onClick={() => setDir(d)} className={`h-10 cursor-pointer rounded-lg px-3.5 text-[14px] font-semibold ${dirCls(dir === d)}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="price-val" className="text-[14px] font-medium">
                {kind === "fixed" ? v.amountLabel(cur) : v.pctLabel}
              </label>
              <input
                id="price-val"
                dir="ltr"
                inputMode="numeric"
                value={val}
                onChange={(e) => (setVal(e.target.value), setErrors((x) => ({ ...x, value: undefined })))}
                aria-invalid={!!errors.value}
                className={`${fieldClass} w-[140px] ${errors.value ? red : ""}`}
              />
            </div>
          </div>
          {errors.value && (
            <span role="alert" className="text-[13px] text-[#B91C1C]">
              {kind === "fixed" ? v.amountErr(cur) : v.pctErr}
            </span>
          )}

          {units.length > 0 && (
            <div className="flex flex-col gap-1">
              <h3 className="m-0 text-[15px] font-bold">{v.typesT}</h3>
              <span className="text-[13px] text-[#6B7280]">{v.typesSub}</span>
              {units.map((u) => {
                const c = currencyOf(u.id);
                const bad = errors.types?.includes(u.id);
                return (
                  <div key={u.id} className="grid grid-cols-[1.4fr_1fr_1.2fr] items-center gap-x-3 gap-y-2 border-t border-[#F3F4F6] py-2.5">
                    <div className="flex min-w-0 flex-col">
                      <strong className="text-[14px]">{u.name}</strong>
                      <span className="text-[13px] text-[#6B7280]">{v.yourPrice(c, num(u.price, ctx.lang))}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        aria-label={u.name}
                        aria-invalid={!!bad}
                        dir="ltr"
                        inputMode="numeric"
                        value={tv[u.id] ?? ""}
                        placeholder={val}
                        onChange={(e) => setTv((x) => ({ ...x, [u.id]: e.target.value }))}
                        className={`${fieldClass} ${bad ? red : ""}`}
                      />
                      <span className="text-[13px] text-[#6B7280]">{kind === "fixed" ? c : "%"}</span>
                    </div>
                    <span className="text-[13px] font-semibold">{v.onPlatform(p.name, c, num(guestPrice(u.price, price, typeVal(u.id)), ctx.lang))}</span>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      <div className="flex flex-col gap-1.5 border-t border-[#F3F4F6] pt-1">
        <label htmlFor="price-ms" className="pt-3 text-[14px] font-medium">
          {v.minStayT(p.name)}
        </label>
        <div className="flex items-center gap-2">
          <input
            id="price-ms"
            dir="ltr"
            inputMode="numeric"
            value={ms}
            onChange={(e) => (setMs(e.target.value), setErrors((x) => ({ ...x, minStay: undefined })))}
            aria-invalid={!!errors.minStay}
            className={`${fieldClass} w-[90px] ${errors.minStay ? red : ""}`}
          />
          <span className="text-[14px] text-[#4B5563]">{v.nights}</span>
        </div>
        <span className={`text-[13px] ${errors.minStay ? "text-[#B91C1C]" : "text-[#6B7280]"}`}>{errors.minStay ? v.minStayErr(general) : v.minStayHelp(general)}</span>
      </div>

      {ex && (
        <div role="status" className="rounded-[10px] border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-3 text-[14px] leading-[1.6]">
          <strong>{v.exampleLabel}</strong> {v.example(ex.name, currencyOf(ex.id), num(exBase, ctx.lang), num(guestPrice(exBase, price, kind === "same" ? null : typeVal(ex.id)), ctx.lang), p.name)}
        </div>
      )}

      {!ctx.readOnly && (
        <div className="flex justify-end gap-2">
          {onCancel && (
            <button type="button" onClick={onCancel} className={`${btn.smallSecondary} h-10 px-4 text-[14px]`}>
              {v.cancel}
            </button>
          )}
          <button type="button" onClick={save} disabled={ctx.busy} className={`${btn.smallPrimary} h-10 px-4 text-[14px]`}>
            {v.save}
          </button>
        </div>
      )}
    </section>
  );
}
