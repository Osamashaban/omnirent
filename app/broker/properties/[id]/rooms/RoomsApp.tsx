"use client";

// The hostel Rooms and beds page (Claude Design App_Hostel_Rooms, v95): the
// totals, the rooms table (cards on a phone), and the add, edit and delete
// dialogs. Changes are saved straight away and, for a published property,
// sent to the platforms.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Toast } from "@/components/ops/Overlay";
import { ROOMS_DICTS } from "@/lib/rooms-i18n";
import { checkRoom, fill, formTexts, num, MAX_ROOM_TYPES, type RoomErrors, type RoomForm, type RoomRow } from "@/lib/rooms-rules";
import type { RoomsData } from "@/lib/rooms-data";
import { deleteHostelRoom, reloadRooms, saveHostelRoom } from "@/app/actions/rooms";
import { PauseBanner } from "@/components/broker/Paused";
import { renameUnits } from "@/app/actions/unit-names";
import { checkNames, MAX_NAME } from "@/lib/unit-names";
import { V110_DICTS } from "@/lib/v110-i18n";
import type { RoomsLang } from "@/lib/rooms-i18n";

const card = "rounded-xl border border-[#E5E7EB] bg-white";
const btn =
  "inline-flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 text-[15px] font-semibold no-underline disabled:cursor-not-allowed disabled:opacity-60";
const btnPrimary = `${btn} border-0 bg-[#54821C] text-white`;
const btnSecondary = `${btn} border border-[#D1D5DB] bg-white text-[#111827]`;
const pill = "w-fit whitespace-nowrap rounded-full px-2 py-[3px] text-[12px] font-bold";
const input =
  "box-border h-11 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-[15px] text-[#111827] [font-family:inherit] aria-invalid:border-[#B91C1C]";

function Svg({ size = 16, children }: { size?: number; children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      {children}
    </svg>
  );
}
const Plus = () => (
  <Svg size={18}>
    <path d="M5 12h14" />
    <path d="M12 5v14" />
  </Svg>
);
const Alert = ({ size = 18 }: { size?: number }) => (
  <Svg size={size}>
    <circle cx="12" cy="12" r="10" />
    <line x1="12" x2="12" y1="8" y2="12" />
    <line x1="12" x2="12.01" y1="16" y2="16" />
  </Svg>
);
const Pencil = () => (
  <Svg size={15}>
    <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" />
  </Svg>
);
const Trash = () => (
  <Svg>
    <path d="M3 6h18" />
    <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
    <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
  </Svg>
);
const Bed = () => (
  <Svg size={26}>
    <path d="M2 4v16" />
    <path d="M2 8h18a2 2 0 0 1 2 2v10" />
    <path d="M2 17h20" />
    <path d="M6 8v9" />
  </Svg>
);
const XIcon = () => (
  <Svg size={20}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </Svg>
);
const Lock = () => (
  <Svg size={14}>
    <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </Svg>
);
const Chevron = () => (
  <span className="flex rtl:-scale-x-100">
    <Svg>
      <path d="m15 18-6-6 6-6" />
    </Svg>
  </span>
);

const KIND_STYLE = { dorm: "bg-[#EAF3DE] text-[#27500A]", private: "bg-[#EFF6FF] text-[#1D4ED8]" };
const MATCH_STYLE = { ok: "bg-[#DCFCE7] text-[#15803D]", mismatch: "bg-[#FEE2E2] text-[#B91C1C]", none: "bg-[#F3F4F6] text-[#4B5563]" };

type Dlg = { kind: "form"; row: RoomRow | null } | { kind: "del"; row: RoomRow } | null;

const EMPTY: RoomForm = { kind: "dorm", name: "", beds: "6", qty: "1", price: "" };

export function RoomsApp({ initial }: { initial: RoomsData }) {
  const [data, setData] = useState(initial);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [toast, setToast] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const t = ROOMS_DICTS[data.lang];
  const s = data.summary;
  const closeToast = useCallback(() => setToast(""), []);
  const close = useCallback(() => setDlg(null), []);

  useEffect(() => setData(initial), [initial]);

  function add() {
    if (s.full) return setToast(t.full);
    setDlg({ kind: "form", row: null });
  }

  async function retry() {
    const r = await reloadRooms(data.property.id);
    if (r.ok) {
      setData(r.data);
      setLoadFailed(false);
    }
  }

  const done = (next: RoomsData, message: string) => {
    setData(next);
    setDlg(null);
    setToast(message);
  };

  return (
    <main className="flex w-full min-w-0 max-w-[1280px] flex-1 flex-col gap-3.5 p-4 min-[900px]:gap-[18px] min-[900px]:px-9 min-[900px]:pt-6 min-[900px]:pb-9">
      <PauseBanner />
      <div className="flex flex-col gap-2.5">
        <Link href={`/broker/properties/${data.property.id}`} className="inline-flex w-fit items-center gap-1 text-[14px] font-semibold text-[#111827] no-underline">
          <Chevron />
          {data.property.name}
        </Link>
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <div className="flex flex-[1_1_260px] flex-col gap-1.5">
            <h1 className="m-0 text-[22px] font-bold min-[900px]:text-[28px]">{t.title}</h1>
            <p className="m-0 text-[15px] leading-[1.6] text-[#4B5563]">{t.lead}</p>
          </div>
          <button
            type="button"
            onClick={add}
            aria-disabled={s.full}
            className={s.full ? `${btn} border-0 bg-[#E5E7EB] text-[#6B7280]` : btnPrimary}
          >
            <Plus />
            {t.add}
          </button>
        </div>
      </div>

      {loadFailed ? (
        <ErrorBlock t={t} onRetry={retry} />
      ) : data.rows.length === 0 ? (
        <div className={`${card} flex flex-col items-center gap-3 border-dashed px-6 py-12 text-center`}>
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#EAF3DE] text-[#3B6D11]">
            <Bed />
          </span>
          <h2 className="m-0 text-[20px] font-bold">{t.emptyTitle}</h2>
          <p className="m-0 max-w-[460px] text-[15px] leading-[1.6] text-[#4B5563]">{t.emptyBody}</p>
          <button type="button" onClick={add} className={btnPrimary}>
            <Plus />
            {t.add}
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
            <Stat label={t.dormBeds} value={num(s.dormBeds)} />
            <Stat label={t.privRooms} value={num(s.privRooms)} />
            <Stat label={t.types} value={fill(t.typesOf, { n: num(s.types), m: num(MAX_ROOM_TYPES) })} />
          </div>
          {s.mismatched > 0 ? (
            <div role="alert" className="flex items-start gap-2.5 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-3 text-[14px] leading-[1.6] text-[#991B1B]">
              <span className="flex pt-0.5">
                <Alert />
              </span>
              <span>{s.mismatched === 1 ? t.mismatchOne : fill(t.mismatchMany, { n: num(s.mismatched) })}</span>
            </div>
          ) : null}
          <div role="note" className="flex items-start gap-2.5 rounded-[10px] bg-[#EFF6FF] px-3.5 py-3 text-[14px] leading-[1.6] text-[#1E3A8A]">
            <span className="flex pt-0.5">
              <Alert size={16} />
            </span>
            <span>{t.platformNote}</span>
          </div>
          <RoomsTable rows={data.rows} t={t} onEdit={(row) => setDlg({ kind: "form", row })} onDelete={(row) => setDlg({ kind: "del", row })} />
          <RoomCards rows={data.rows} t={t} onEdit={(row) => setDlg({ kind: "form", row })} onDelete={(row) => setDlg({ kind: "del", row })} />
          {data.rows.some((r) => r.names.length > 1) && <RoomNames key={data.rows.map((r) => r.id + r.names.length).join()} rows={data.rows} lang={data.lang} onSaved={setToast} />}
        </>
      )}

      {dlg?.kind === "form" ? (
        <FormDialog
          key={dlg.row?.id ?? "new"}
          data={data}
          row={dlg.row}
          onClose={close}
          onSaved={(next, sent) => done(next, dlg.row ? (sent ? t.saved : t.savedDraft) : t.added)}
          onMissing={() => (setDlg(null), setLoadFailed(true))}
          onFull={() => (setDlg(null), setToast(t.full))}
        />
      ) : null}
      {dlg?.kind === "del" ? (
        <DeleteDialog data={data} row={dlg.row} onClose={close} onDeleted={(next) => done(next, t.deleted)} onFailed={() => setToast(t.failed)} />
      ) : null}
      {toast ? (
        <Toast onClose={closeToast} closeLabel={t.close} place="content">
          {toast}
        </Toast>
      ) : null}
    </main>
  );
}

type T = (typeof ROOMS_DICTS)["en"];

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className={`${card} flex flex-col gap-1 p-4`}>
      <span className="text-[13px] text-[#4B5563]">{label}</span>
      <span className="text-[26px] font-bold">{value}</span>
    </div>
  );
}

function ErrorBlock({ t, onRetry }: { t: T; onRetry: () => void }) {
  return (
    <div className={`${card} flex flex-col items-center gap-3 border-dashed px-6 py-12 text-center`}>
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#FEE2E2] text-[#B91C1C]">
        <Alert size={26} />
      </span>
      <h2 className="m-0 text-[20px] font-bold">{t.errTitle}</h2>
      <p className="m-0 text-[15px] text-[#4B5563]">{t.errBody}</p>
      <button type="button" onClick={onRetry} className={btnSecondary}>
        {t.retry}
      </button>
    </div>
  );
}

type RowsProps = { rows: RoomRow[]; t: T; onEdit: (r: RoomRow) => void; onDelete: (r: RoomRow) => void };

function RoomsTable({ rows, t, onEdit, onDelete }: RowsProps) {
  const th = "px-3 py-3 text-start font-semibold";
  return (
    <div className={`${card} overflow-x-auto max-[899px]:hidden`}>
      <table className="w-full min-w-[900px] border-collapse text-[14px]">
        <thead>
          <tr className="bg-[#F9FAFB] text-[#4B5563]">
            <th scope="col" className={`${th} px-4`}>{t.colName}</th>
            <th scope="col" className={th}>{t.colSize}</th>
            <th scope="col" className={th}>{t.colQty}</th>
            <th scope="col" className={th}>{t.colSells}</th>
            <th scope="col" className={th}>{t.colPrice}</th>
            <th scope="col" className={th}>Hostelworld</th>
            <th scope="col" className={th}>Booking.com</th>
            <th scope="col" className="px-4 py-3">
              <span className="sr-only">{t.colActions}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-[#F3F4F6]">
              <td className="px-4 py-3.5">
                <div className="flex flex-col gap-1">
                  <span className="font-semibold">
                    <bdi>{r.name}</bdi>
                  </span>
                  <span className={`${pill} ${KIND_STYLE[r.kind]}`}>{r.kindLbl}</span>
                </div>
              </td>
              <td className="whitespace-nowrap px-3 py-3.5">{r.size}</td>
              <td className="whitespace-nowrap px-3 py-3.5">{r.qty}</td>
              <td className="px-3 py-3.5 font-semibold">{r.sells}</td>
              <td className="px-3 py-3.5">
                <div className="flex flex-col">
                  <span className="whitespace-nowrap font-semibold">{r.price}</span>
                  <span className="text-[12px] text-[#6B7280]">{r.per}</span>
                </div>
              </td>
              <td className="px-3 py-3.5">
                <span className={`${pill} ${MATCH_STYLE[r.hwState]}`}>{r.hwTxt}</span>
              </td>
              <td className="px-3 py-3.5">
                <span className={`${pill} ${MATCH_STYLE[r.bdcState]}`}>{r.bdcTxt}</span>
              </td>
              <td className="px-4 py-3.5">
                <div className="flex justify-end gap-1.5">
                  <button type="button" onClick={() => onEdit(r)} aria-label={fill(t.editOf, { n: r.name })} className={`${btnSecondary} h-9 px-3 text-[13px]`}>
                    <Pencil />
                    {t.edit}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(r)}
                    aria-label={fill(t.delOf, { n: r.name })}
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#FECACA] bg-white text-[#B91C1C]"
                  >
                    <Trash />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RoomCards({ rows, t, onEdit, onDelete }: RowsProps) {
  return (
    <ul className="m-0 flex flex-col gap-2.5 p-0 min-[900px]:hidden">
      {rows.map((r) => (
        <li key={r.id} className={`${card} flex list-none flex-col gap-2.5 p-3.5`}>
          <div className="flex items-start gap-2">
            <div className="flex flex-1 flex-col gap-1">
              <span className="text-[15px] font-bold">
                <bdi>{r.name}</bdi>
              </span>
              <span className={`${pill} ${KIND_STYLE[r.kind]}`}>{r.kindLbl}</span>
            </div>
            <button
              type="button"
              onClick={() => onEdit(r)}
              aria-label={fill(t.editOf, { n: r.name })}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-[#D1D5DB] bg-white text-[#111827]"
            >
              <Pencil />
            </button>
            <button
              type="button"
              onClick={() => onDelete(r)}
              aria-label={fill(t.delOf, { n: r.name })}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-[#FECACA] bg-white text-[#B91C1C]"
            >
              <Trash />
            </button>
          </div>
          <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-[14px] text-[#374151]">
            <span>
              {r.size} · {r.qty}
            </span>
            <span className="font-semibold">{fill(t.sells, { s: r.sells })}</span>
          </div>
          <div className="text-[14px]">
            <span className="font-bold">{r.price}</span> <span className="text-[13px] text-[#6B7280]">{r.per}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <span className={`${pill} ${MATCH_STYLE[r.hwState]}`}>Hostelworld: {r.hwTxt}</span>
            <span className={`${pill} ${MATCH_STYLE[r.bdcState]}`}>Booking.com: {r.bdcTxt}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

function Modal({ label, closeLabel, onClose, width, children }: { label: string; closeLabel: string; onClose: () => void; width: number; children: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-[rgba(17,24,39,0.45)] pt-4 min-[900px]:pt-[90px]">
      <section
        role="dialog"
        aria-modal="true"
        aria-label={label}
        style={{ width }}
        className="mb-6 box-border max-w-[calc(100%-24px)] overflow-hidden rounded-2xl bg-white shadow-[0_24px_60px_rgba(0,0,0,0.3)]"
      >
        <div className="flex items-start gap-3 border-b border-[#E5E7EB] px-5 py-[18px]">
          <h2 className="m-0 flex-1 text-[18px] font-bold leading-[1.4]">{label}</h2>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-[#4B5563]">
            <XIcon />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[14px] font-semibold">
        {label}
      </label>
      {children}
      {hint ? <span className="text-[13px] leading-normal text-[#6B7280]">{hint}</span> : null}
      {error ? (
        <span role="alert" id={`${id}-err`} className="text-[13px] text-[#B91C1C]">
          {error}
        </span>
      ) : null}
    </div>
  );
}

function FormDialog({
  data,
  row,
  onClose,
  onSaved,
  onMissing,
  onFull,
}: {
  data: RoomsData;
  row: RoomRow | null;
  onClose: () => void;
  onSaved: (next: RoomsData, sent: boolean) => void;
  onMissing: () => void;
  onFull: () => void;
}) {
  const t = ROOMS_DICTS[data.lang];
  const [f, setF] = useState<RoomForm>(row ? row.form : EMPTY);
  const [e, setE] = useState<RoomErrors>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const dorm = f.kind === "dorm";
  const x = formTexts(f, data.property.currency, data.lang, row?.hwNote ?? null);
  const set = (k: keyof RoomForm) => (ev: React.ChangeEvent<HTMLInputElement>) => {
    const v = ev.target.value;
    setF((old) => ({ ...old, [k]: v }));
    setE((old) => {
      const n = { ...old };
      delete n[k as keyof RoomErrors];
      return n;
    });
  };

  async function save() {
    // The same checks run here first, so mistakes show at once; the server
    // checks again.
    const local = checkRoom(f, data.rows.filter((x) => x.id !== row?.id).map((x) => x.name), t).errors;
    if (Object.keys(local).length) return setE(local);
    setBusy(true);
    setFailed(false);
    const r = await saveHostelRoom(data.property.id, row?.id ?? null, f).catch(() => null);
    setBusy(false);
    if (!r) return setFailed(true);
    if (r.ok) return onSaved(r.data, r.sent);
    if ("errors" in r) return setE(r.errors);
    if (r.error === "full") return onFull();
    if (r.error === "notFound") return onMissing();
    if (r.error === "signedOut") return window.location.assign("/broker/login");
    setFailed(true);
  }

  const kinds = [
    { v: "dorm" as const, l: t.dorm, sub: t.dormSub },
    { v: "private" as const, l: t.priv, sub: t.privSub },
  ];
  return (
    <Modal label={row ? t.editTitle : t.addTitle} closeLabel={t.close} onClose={onClose} width={560}>
      <div className="flex flex-col gap-4 p-5 leading-[normal]">
        {row ? (
          <div className="flex flex-col gap-1">
            <span className="text-[14px] font-semibold">{t.type}</span>
            <span className="text-[15px]">{dorm ? t.dormFixed : t.privFixed}</span>
            <span className="text-[13px] text-[#6B7280]">{t.typeLocked}</span>
          </div>
        ) : (
          <fieldset className="m-0 border-0 p-0">
            <legend className="pb-2 text-[14px] font-semibold">{t.type}</legend>
            <div className="grid grid-cols-2 gap-2">
              {kinds.map((k) => (
                <button
                  key={k.v}
                  type="button"
                  aria-pressed={f.kind === k.v}
                  onClick={() => (setF((old) => ({ ...old, kind: k.v })), setE({}))}
                  className="flex cursor-pointer flex-col items-start gap-0.5 rounded-[10px] border border-[#D1D5DB] bg-white p-3 text-start text-[#111827] [font-family:inherit] aria-pressed:border-[#54821C] aria-pressed:bg-[#EAF3DE]"
                >
                  <span className="text-[15px] font-semibold">{k.l}</span>
                  <span className="text-[13px] text-[#4B5563]">{k.sub}</span>
                </button>
              ))}
            </div>
          </fieldset>
        )}
        <Field id="rn" label={t.name} hint={t.nameHint} error={e.name}>
          <input id="rn" value={f.name} onChange={set("name")} maxLength={80} aria-invalid={!!e.name} aria-describedby={e.name ? "rn-err" : undefined} className={input} />
        </Field>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3.5">
          <Field id="rb" label={x.bedsLbl} error={e.beds}>
            <input id="rb" inputMode="numeric" dir="ltr" value={f.beds} onChange={set("beds")} aria-invalid={!!e.beds} className={`${input} text-start`} />
          </Field>
          <Field id="rq" label={x.qtyLbl} error={e.qty}>
            <input id="rq" inputMode="numeric" dir="ltr" value={f.qty} onChange={set("qty")} aria-invalid={!!e.qty} className={`${input} text-start`} />
          </Field>
        </div>
        {x.smallDorm ? <div role="note" className="rounded-lg bg-[#FFFBEB] px-3 py-2.5 text-[13px] leading-normal text-[#92400E]">{t.smallDorm}</div> : null}
        {x.sells ? <div className="rounded-lg bg-[#EAF3DE] px-3 py-2.5 text-[14px] font-semibold text-[#27500A]">{x.sells}</div> : null}
        <Field id="rp" label={x.priceLbl} hint={x.priceHint} error={e.price}>
          <input id="rp" inputMode="decimal" dir="ltr" value={f.price} onChange={set("price")} aria-invalid={!!e.price} className={`${input} text-start`} />
        </Field>
        <div role="note" className="flex gap-2 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2.5 text-[13px] leading-[1.6] text-[#374151]">
          <span className="flex pt-0.5 text-[#6B7280]">
            <Lock />
          </span>
          <span>{x.hwNote}</span>
        </div>
        {failed ? (
          <p role="alert" className="m-0 text-[14px] text-[#B91C1C]">
            {t.failed}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2.5 border-t border-[#E5E7EB] px-5 py-4">
        <button type="button" onClick={save} disabled={busy} className={`${btnPrimary} flex-1`}>
          {t.save}
        </button>
        <button type="button" onClick={onClose} className={btnSecondary}>
          {t.cancel}
        </button>
      </div>
    </Modal>
  );
}

function DeleteDialog({
  data,
  row,
  onClose,
  onDeleted,
  onFailed,
}: {
  data: RoomsData;
  row: RoomRow;
  onClose: () => void;
  onDeleted: (next: RoomsData) => void;
  onFailed: () => void;
}) {
  const t = ROOMS_DICTS[data.lang];
  const [busy, setBusy] = useState(false);
  const [booked, setBooked] = useState(row.upcoming);
  async function go() {
    setBusy(true);
    const r = await deleteHostelRoom(data.property.id, row.id).catch(() => null);
    setBusy(false);
    if (r?.ok) return onDeleted(r.data);
    // A booking arrived since the page loaded.
    if (r && r.error === "booked") return setBooked(Math.max(1, booked));
    onClose();
    onFailed();
  }
  return (
    <Modal label={t.delTitle} closeLabel={t.close} onClose={onClose} width={460}>
      <div className="flex flex-col gap-4 p-5 leading-[normal]">
        <p className="m-0 text-[15px] leading-[1.6]">
          <strong>
            <bdi>{row.name}</bdi>
          </strong>
        </p>
        {booked > 0 ? (
          <div role="alert" className="rounded-[10px] bg-[#FEF2F2] p-3 text-[14px] leading-[1.6] text-[#991B1B]">
            {fill(t.delBlocked, { n: num(booked) })}
          </div>
        ) : (
          <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{t.delBody}</p>
        )}
      </div>
      <div className="flex flex-wrap gap-2.5 border-t border-[#E5E7EB] px-5 py-4">
        {booked > 0 ? null : (
          <button type="button" onClick={go} disabled={busy} className={`${btn} flex-1 border border-[#FECACA] bg-white text-[#B91C1C]`}>
            {t.delete}
          </button>
        )}
        <button type="button" onClick={onClose} className={btnSecondary}>
          {t.close}
        </button>
      </div>
    </Modal>
  );
}

// Design v110 (board UnitNames, "Hostel · rooms"): a name for each identical
// dorm or private room. It shows on bookings and the calendar.
function RoomNames({ rows, lang, onSaved }: { rows: RoomRow[]; lang: RoomsLang; onSaved: (msg: string) => void }) {
  const v = V110_DICTS[lang].names;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-[18px] font-bold">{v.hostelTitle}</h2>
        <p className="m-0 text-[14px] text-[#4B5563]">{v.hostelBody}</p>
      </div>
      {rows
        .filter((r) => r.names.length > 1)
        .map((r) => (
          <RoomNameCard key={r.id} row={r} v={v} onSaved={onSaved} />
        ))}
    </section>
  );
}

function RoomNameCard({ row, v, onSaved }: { row: RoomRow; v: (typeof V110_DICTS)["en"]["names"]; onSaved: (msg: string) => void }) {
  const dorm = row.kind === "dorm";
  const [names, setNames] = useState(row.names);
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const beds = Number(row.form.beds) || 1;
  const save = async () => {
    const errs = checkNames(names);
    setErrors(Object.fromEntries(Object.entries(errs).map(([k, e]) => [k, e === "taken" ? v.errTaken : v.errName])));
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const r = await renameUnits(row.id, names);
      if (r.ok) {
        setNames(r.names);
        onSaved(v.savedNames);
      } else if ("errors" in r) {
        setErrors(Object.fromEntries(Object.entries(r.errors).map(([k, e]) => [k, e === "taken" ? v.errTaken : v.errName])));
      } else onSaved(v.renameFailed);
    } catch {
      onSaved(v.renameFailed);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={`${card} flex flex-col gap-3 p-4`}>
      <div className="flex flex-col gap-0.5">
        <h3 className="m-0 text-[16px] font-bold">{dorm ? v.dormsSub(row.name, names.length) : v.roomsSub(row.name, names.length)}</h3>
        <span className="text-[13px] text-[#4B5563]">{dorm ? v.soldBed(beds * names.length) : v.soldRoom}</span>
      </div>
      <div className="grid grid-cols-1 gap-3 min-[700px]:grid-cols-3">
        {names.map((x, j) => {
          const id = `rn-${row.id}-${j}`;
          return (
            <div key={j} className="flex flex-col gap-1.5">
              <label htmlFor={id} className="text-[13px] text-[#4B5563]">
                {dorm ? v.dormN(j + 1) : v.roomN(j + 1)}
              </label>
              <input
                id={id}
                value={x.n}
                maxLength={MAX_NAME}
                aria-invalid={errors[j] ? true : undefined}
                onChange={(e) => setNames(names.map((y, i) => (i === j ? { ...y, n: e.target.value } : y)))}
                className="h-11 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-[15px] outline-none focus:border-[#54821C] focus:ring-2 focus:ring-[#54821C]/25 aria-[invalid=true]:border-[#DC2626]"
              />
              {errors[j] && <span className="text-[13px] text-[#B91C1C]">{errors[j]}</span>}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-[13px] text-[#4B5563]">{dorm ? v.dormNote : v.roomNote}</span>
        <button type="button" disabled={busy} onClick={save} className={btnPrimary}>
          {v.saveNames}
        </button>
      </div>
    </div>
  );
}
