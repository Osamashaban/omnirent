"use client";

import { useState } from "react";
import { renameUnits } from "@/app/actions/unit-names";
import { Toast } from "@/components/ops/Overlay";
import { Chevron, Pencil } from "@/components/ops/icons";
import type { Lang } from "@/lib/i18n";
import { aptsOf, checkNames, MAX_FLOOR, MAX_NAME, namesFor, rangeList, type UnitName } from "@/lib/unit-names";
import { V110_DICTS } from "@/lib/v110-i18n";

type Stay = { apt: number; splitApt: number | null; arrival: string; departure: string };

// Design v110 (board UnitNames, "Property page · Units"): the identical
// units of one unit type, each with its name, floor or door and next
// booking, renamed in place.
export function UnitRows({
  lang,
  unitTypeId,
  base,
  count,
  stored,
  stays,
  canEdit,
}: {
  lang: Lang;
  unitTypeId: string;
  base: string;
  count: number;
  stored: UnitName[];
  stays: Stay[];
  canEdit: boolean;
}) {
  const v = V110_DICTS[lang].names;
  const [names, setNames] = useState(() => namesFor(stored, count, base).map((d, i) => (stored[i]?.n.trim() ? stored[i] : d)));
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState<UnitName>({ n: "", f: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const start = (i: number) => {
    setEditing(i);
    setDraft(names[i]);
    setError(null);
  };
  const save = async () => {
    if (editing === null) return;
    const list = names.map((x, i) => (i === editing ? { n: draft.n.trim(), f: draft.f.trim() } : x));
    const errs = checkNames(list);
    if (errs[editing]) {
      setError(errs[editing] === "taken" ? v.errTaken : v.errName);
      return;
    }
    setBusy(true);
    try {
      const r = await renameUnits(unitTypeId, list);
      if (r.ok) {
        setNames(r.names);
        setToast(v.renamed(r.names[editing].n));
        setEditing(null);
      } else if ("errors" in r) {
        setError(r.errors[editing] === "taken" ? v.errTaken : v.errName);
      } else {
        setError(v.renameFailed);
      }
    } catch {
      setError(v.renameFailed);
    } finally {
      setBusy(false);
    }
  };

  const th = "px-4 py-2.5 text-start text-[13px] font-semibold text-[#4B5563]";
  const td = "px-4 py-3 align-middle text-[14px]";
  const input = "h-10 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-[14px] outline-none focus:border-[#54821C] focus:ring-2 focus:ring-[#54821C]/25 aria-[invalid=true]:border-[#DC2626]";
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse">
          <thead>
            <tr className="bg-[#F9FAFB]">
              <th className={th}>{base}</th>
              <th className={th}>{v.colFloor}</th>
              <th className={th}>{v.colNext}</th>
              <th className="w-32" />
            </tr>
          </thead>
          <tbody>
            {names.map((x, i) => {
              const next = stays.filter((s) => aptsOf(s).includes(i + 1)).slice(0, 2);
              const id = `unit-${unitTypeId}-${i}`;
              return editing === i ? (
                <tr key={i} className="border-t border-[#E5E7EB]">
                  <td className={td}>
                    <label htmlFor={id} className="sr-only">
                      {v.nameLabel(v.unitN(base, i + 1))}
                    </label>
                    <input id={id} value={draft.n} maxLength={MAX_NAME} autoFocus aria-invalid={error ? true : undefined} onChange={(e) => setDraft({ ...draft, n: e.target.value })} className={input} />
                    {error && <span className="mt-1 block text-[13px] text-[#B91C1C]">{error}</span>}
                  </td>
                  <td className={td}>
                    <label htmlFor={`${id}-f`} className="sr-only">
                      {v.colFloor}
                    </label>
                    <input id={`${id}-f`} value={draft.f} maxLength={MAX_FLOOR} onChange={(e) => setDraft({ ...draft, f: e.target.value })} className={input} />
                  </td>
                  <td className={`${td} text-[#374151]`}>{next.length ? rangeList(next, lang) : v.none}</td>
                  <td className={`${td} whitespace-nowrap text-end`}>
                    <button type="button" onClick={() => setEditing(null)} className="me-2 h-9 cursor-pointer rounded-lg border border-[#D1D5DB] bg-white px-3 text-[14px] font-semibold">
                      {v.cancel}
                    </button>
                    <button type="button" disabled={busy} onClick={save} className="h-9 cursor-pointer rounded-lg bg-[#54821C] px-3 text-[14px] font-semibold text-white disabled:opacity-60">
                      {v.save}
                    </button>
                  </td>
                </tr>
              ) : (
                <tr key={i} className="border-t border-[#E5E7EB]">
                  <td className={`${td} font-semibold`}>{x.n}</td>
                  <td className={`${td} text-[#374151]`}>{x.f || "-"}</td>
                  <td className={`${td} text-[#374151]`}>{next.length ? rangeList(next, lang) : v.none}</td>
                  <td className={`${td} text-end`}>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => start(i)}
                        aria-label={`${v.rename} ${x.n}`}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3 text-[14px] font-semibold"
                      >
                        <Pencil size={15} />
                        {v.rename}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {toast && (
        <Toast onClose={() => setToast(null)} closeLabel={v.cancel} place="content">
          {toast}
        </Toast>
      )}
    </>
  );
}

// A unit type card that opens and closes (the first one starts open).
export function UnitCard({ title, sub, open, action, children }: { title: string; sub: React.ReactNode; open: boolean; action?: React.ReactNode; children?: React.ReactNode }) {
  const [isOpen, setOpen] = useState(open);
  return (
    <section className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
      <div className="flex items-center gap-3 px-4 py-3.5">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="m-0 text-[16px] font-bold">{title}</h2>
          <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-[#4B5563]">{sub}</div>
        </div>
        {action}
        {children && (
          <button
            type="button"
            aria-expanded={isOpen}
            aria-label={title}
            onClick={() => setOpen(!isOpen)}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#4B5563] hover:bg-[#F3F4F6]"
          >
            <Chevron className={isOpen ? "rotate-180" : ""} />
          </button>
        )}
      </div>
      {children && isOpen && <div className="border-t border-[#E5E7EB]">{children}</div>}
    </section>
  );
}
