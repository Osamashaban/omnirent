"use client";

// Design v111 ChanIcal: calendar links for platforms we don't connect
// directly. One row per apartment: paste the platform's link (saved when the
// field loses focus) and copy the Omnirent link to paste on the platform.

import { useState } from "react";
import { AlertCircle } from "@/components/ops/icons";
import { V111_DICTS } from "@/lib/v111-i18n";
import { addCalendarLinks, removeCalendarLink, setCalendarLink } from "@/app/actions/channels";
import { LinkIcon, btn, fieldClass } from "./parts";
import type { Ctx } from "./types";

export function IcalSection({ ctx }: { ctx: Ctx }) {
  const v = V111_DICTS[ctx.lang];
  const { data } = ctx;
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [badUrl, setBadUrl] = useState<Record<string, boolean>>({});

  const unitName = (id: string) => {
    const u = data.units.find((x) => x.id === id);
    if (!u) return "";
    const prop = data.props.find((x) => x.id === u.propertyId);
    return prop && prop.name !== u.name ? `${prop.name} · ${u.name}` : u.name;
  };

  const nameBad = tried && !name.trim();
  const aptsBad = tried && picked.length === 0;

  const create = async () => {
    setTried(true);
    if (!name.trim() || picked.length === 0) return;
    const r = await ctx.run(() => addCalendarLinks({ platform: name, unitTypeIds: picked }));
    if (!r) return;
    ctx.say(v.icalCreated);
    setAdding(false);
    setName("");
    setPicked([]);
    setTried(false);
  };

  const save = async (id: string, current: string) => {
    const url = (drafts[id] ?? current).trim();
    if (url === current) return;
    const r = await ctx.run(() => setCalendarLink({ id, url }));
    if (!r) return;
    setBadUrl((b) => ({ ...b, [id]: r.result === "invalid" }));
    if (r.result === "invalid") return ctx.say(v.icalBadUrl);
    setDrafts((d) => {
      const n = { ...d };
      delete n[id];
      return n;
    });
    if (r.result === "ok") ctx.say(v.icalSaved);
  };

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      ctx.say(v.icalCopied);
    } catch {
      // Clipboard blocked: the field stays selectable.
    }
  };

  const remove = async (id: string, unitTypeId: string) => {
    const r = await ctx.run(() => removeCalendarLink({ id }));
    if (r) ctx.say(v.icalRemoved(unitName(unitTypeId)));
  };

  const statusOf = (k: (typeof data.ical)[number]) => {
    if (badUrl[k.id]) return { text: v.icalBadUrl, cls: "text-[#B91C1C]" };
    if (!k.importUrl) return { text: v.icalNone, cls: "text-[#6B7280]" };
    if (k.status === "bad") return { text: v.icalBad, cls: "text-[#B91C1C]" };
    if (!k.checkedAt) return { text: v.loading, cls: "text-[#6B7280]" };
    const min = Math.max(0, Math.floor((Date.now() - new Date(k.checkedAt).getTime()) / 60000));
    return { text: v.icalChecked(min, k.nights), cls: "text-[#3B6D11]" };
  };

  return (
    <>
      <section className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2.5 p-4">
          <div>
            <h2 className="m-0 text-[17px] font-bold">{v.icalTitle}</h2>
            <span className="text-[13px] text-[#6B7280]">{v.icalSub}</span>
          </div>
          {!ctx.readOnly && (
            <button type="button" onClick={() => setAdding(true)} className={`${btn.smallSecondary} h-10 px-4 text-[14px]`}>
              <LinkIcon />
              {v.icalAdd}
            </button>
          )}
        </div>
        <div className="px-4 pb-3.5">
          <div role="note" className="flex gap-2.5 rounded-[10px] border border-[#FCD34D] bg-[#FFFBEB] px-3.5 py-3 text-[14px] leading-[1.6] text-[#78350F]">
            <span className="flex pt-0.5">
              <AlertCircle size={16} />
            </span>
            <span>{v.icalWarn}</span>
          </div>
        </div>
        {data.ical.length === 0 ? (
          <div className="flex flex-col items-center gap-1.5 border-t border-[#F3F4F6] px-5 py-[30px] text-center">
            <span className="text-[#9CA3AF]">
              <LinkIcon size={22} />
            </span>
            <strong>{v.icalEmptyT}</strong>
            <span className="max-w-[440px] text-[14px] text-[#6B7280]">{v.icalEmpty}</span>
          </div>
        ) : (
          data.ical.map((k) => {
            const st = statusOf(k);
            const inId = `ical-in-${k.id}`;
            return (
              <div key={k.id} className="grid grid-cols-1 items-start gap-3 border-t border-[#F3F4F6] px-4 py-3.5 min-[900px]:grid-cols-[1.1fr_1.5fr_1.5fr]">
                <div className="flex flex-col gap-0.5">
                  <strong className="text-[15px]">{unitName(k.unitTypeId)}</strong>
                  <span className="text-[13px] text-[#6B7280]">{k.platform}</span>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={inId} className="text-[13px] text-[#6B7280]">
                    {v.icalIn}
                  </label>
                  <input
                    id={inId}
                    dir="ltr"
                    value={drafts[k.id] ?? k.importUrl}
                    placeholder="https://"
                    readOnly={ctx.readOnly}
                    aria-invalid={!!badUrl[k.id] || k.status === "bad"}
                    onChange={(e) => setDrafts((d) => ({ ...d, [k.id]: e.target.value }))}
                    onBlur={() => save(k.id, k.importUrl)}
                    className={`${fieldClass} ${badUrl[k.id] || k.status === "bad" ? "border-[#DC2626]" : ""}`}
                  />
                  <span className={`flex items-center gap-1.5 text-[13px] ${st.cls}`}>{st.text}</span>
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="text-[13px] text-[#6B7280]">{v.icalOut}</span>
                  <div className="flex gap-1.5">
                    <input readOnly dir="ltr" aria-label={v.icalOutLabel} value={k.exportUrl} onFocus={(e) => e.target.select()} className={fieldClass} />
                    <button type="button" onClick={() => copy(k.exportUrl)} className={`${btn.smallSecondary} h-11 flex-none px-4 text-[14px]`}>
                      {v.copy}
                    </button>
                  </div>
                  {!ctx.readOnly && (
                    <button type="button" onClick={() => remove(k.id, k.unitTypeId)} disabled={ctx.busy} className="cursor-pointer self-start border-0 bg-transparent p-0 text-[14px] text-[#B91C1C]">
                      {v.removeLink}
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </section>

      {adding && !ctx.readOnly && (
        <section className="flex flex-col gap-3 rounded-xl border border-[#E5E7EB] bg-white p-[18px]">
          <h2 className="m-0 text-[17px] font-bold">{v.icalAddTitle}</h2>
          <div className="grid grid-cols-1 gap-3 min-[900px]:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="ical-pn" className="text-[14px] font-medium">
                {v.platformName} *
              </label>
              <input
                id="ical-pn"
                value={name}
                maxLength={60}
                onChange={(e) => setName(e.target.value)}
                placeholder={v.platformPh}
                aria-invalid={nameBad}
                className={`${fieldClass} ${nameBad ? "border-[#DC2626]" : ""}`}
              />
              {nameBad && (
                <span role="alert" className="text-[13px] text-[#B91C1C]">
                  {v.platformNameErr}
                </span>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <span id="ical-apl" className="text-[14px] font-medium">
                {v.aptsOnPlatform} *
              </span>
              <div role="group" aria-labelledby="ical-apl" className="flex flex-wrap gap-1.5">
                {data.units.map((u) => {
                  const on = picked.includes(u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      onClick={() => setPicked((p) => (on ? p.filter((x) => x !== u.id) : [...p, u.id]))}
                      className={`h-9 cursor-pointer rounded-full px-3 text-[14px] ${on ? "border border-[#54821C] bg-[#EAF3DE] font-semibold text-[#27500A]" : "border border-[#D1D5DB] bg-white text-[#374151]"}`}
                    >
                      {unitName(u.id)}
                    </button>
                  );
                })}
              </div>
              {aptsBad && (
                <span role="alert" className="text-[13px] text-[#B91C1C]">
                  {v.aptsErr}
                </span>
              )}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setAdding(false); setTried(false); }} className={`${btn.smallSecondary} h-10 px-4 text-[14px]`}>
              {v.cancel}
            </button>
            <button type="button" onClick={create} disabled={ctx.busy} className={`${btn.smallPrimary} h-10 px-4 text-[14px]`}>
              {v.createLinks}
            </button>
          </div>
        </section>
      )}
    </>
  );
}
