"use client";

// Ops › Alerts (Claude Design Ops_Alerts, v104): every customer's open
// problems, oldest first, with the WhatsApp and email status, who's on it,
// "Call the owner now" after 2 hours with nobody on it, notes, closing it
// for Ops only, and "Receive it again" for bookings we didn't receive.

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { OpsCard, OpsData } from "@/lib/alert-data";
import { ALERT_DICTS, type AlertLang } from "@/lib/alert-i18n";
import { OPS_FILTERS, fill, num, opsSearch, type OpsFilter } from "@/lib/alert-rules";
import { opsAddNote, opsMarkHandled, opsReceiveBooking, opsTakeAlert } from "@/app/actions/alerts";
import { Toast } from "@/components/ops/Overlay";
import { B, CheckCircle, LevelBadge, Modal, Spinner, Subject, Tile, WarnIcon } from "@/components/alerts/ui";

type Dlg = { k: "note" | "handled"; o: OpsCard; text: string; err: string };
type Answer = { ok: boolean; toast?: string; field?: string; data?: OpsData; error?: string };

const WA_STYLE: Record<string, string> = {
  read: "bg-[#DCFCE7] text-[#15803D]",
  delivered: "bg-[#FEF3C7] text-[#92400E]",
  sent: "bg-[#FEF3C7] text-[#92400E]",
  failed: "bg-[#FEE2E2] text-[#B91C1C]",
};
const BAR: Record<string, string> = { urgent: "border-s-[#DC2626]", important: "border-s-[#F59E0B]", ops: "border-s-[#7C3AED]" };
const pill = "whitespace-nowrap rounded-full px-2 py-[3px] text-[12px] font-bold";

// canAct false (design v106 "View"): the list shows, but take, note, handled
// and receive-again are hidden.
export function OpsAlertsView({ lang, initial, canAct = true }: { lang: AlertLang; initial: OpsData; canAct?: boolean }) {
  const t = ALERT_DICTS[lang];
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [flt, setFlt] = useState<OpsFilter>("all");
  const [q, setQ] = useState("");
  const [dlg, setDlg] = useState<Dlg | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const closeToast = useCallback(() => setToast(""), []);
  const closeDlg = useCallback(() => setDlg(null), []);

  async function run(id: string, fn: () => Promise<Answer>): Promise<Answer | null> {
    setBusy(id);
    try {
      const r = await fn();
      if (r.error === "signedOut") {
        router.push("/login");
        return null;
      }
      if (r.data) setData(r.data);
      if (r.toast && !r.field) setToast(r.toast);
      return r;
    } catch {
      setToast(t.tFailed);
      return null;
    } finally {
      setBusy(null);
    }
  }

  const lvLabel: Record<string, string> = { urgent: t.urgent, important: t.important, ops: t.opsOnly };
  const match = (f: OpsFilter, o: OpsCard) =>
    f === "urgent" ? o.level === "urgent" : f === "late" ? o.overThirty : f === "failed" ? o.waStatus === "failed" : f === "ops" ? o.level === "ops" : true;
  const shown = useMemo(() => data.open.filter((o) => match(flt, o) && opsSearch(q, o)), [data.open, flt, q]);
  const fLabel: Record<OpsFilter, string> = { all: t.fAll, urgent: t.fUrgent, late: t.fLate, failed: t.fFailed, ops: t.fOps, fixed: t.fFixed };

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <h1 className="m-0 text-[28px] font-bold max-[899px]:text-[22px]">{t.title}</h1>
        <p className="m-0 text-[15px] leading-[1.6] text-[#4B5563]">{t.opsIntro}</p>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3 max-[899px]:grid-cols-2 max-[899px]:gap-2">
        {(
          [
            [t.sUrgent, data.stats.urgent, "border-t-[#DC2626]"],
            [t.sLate, data.stats.late, "border-t-[#B91C1C]"],
            [t.sFailed, data.stats.failed, "border-t-[#F59E0B]"],
            [t.sOps, data.stats.ops, "border-t-[#7C3AED]"],
          ] as const
        ).map(([label, n, top]) => (
          <div key={label} className={`flex flex-col gap-0.5 rounded-xl border border-t-[3px] border-[#E5E7EB] bg-white px-4 py-3.5 ${top}`}>
            <span className="text-[13px] text-[#4B5563]">{label}</span>
            <span className="text-[26px] font-extrabold max-[899px]:text-[22px]">{num(n)}</span>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div role="group" aria-label={t.levelGroup} className="flex flex-[1_1_400px] flex-wrap gap-2">
          {OPS_FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={flt === f}
              onClick={() => setFlt(f)}
              className="h-9 cursor-pointer rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-[14px] font-medium text-[#111827] aria-pressed:border-[#54821C] aria-pressed:bg-[#EAF3DE] aria-pressed:font-semibold aria-pressed:text-[#27500A]"
            >
              {fLabel[f]}
              {f === "fixed" ? "" : ` (${num(data.open.filter((o) => match(f, o)).length)})`}
            </button>
          ))}
        </div>
        <div className="flex-[0_1_260px] max-[899px]:flex-[1_1_100%]">
          <label htmlFor="oq" className="sr-only">
            {t.search}
          </label>
          <input
            id="oq"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t.searchHint}
            className="h-10 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-[15px] text-[#111827]"
          />
        </div>
      </div>

      {flt !== "fixed" ? (
        data.open.length === 0 ? (
          <div className="flex flex-col items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-white px-6 py-10 text-center">
            <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D]">
              <CheckCircle size={26} />
            </span>
            <h2 className="m-0 text-[19px] font-bold">{t.opsAllClearTitle}</h2>
            <p className="m-0 text-[15px] text-[#4B5563]">{t.opsAllClearBody}</p>
          </div>
        ) : shown.length === 0 ? (
          <div className="rounded-[10px] border border-dashed border-[#D1D5DB] p-6 text-center text-[14px] text-[#4B5563]">{t.opsNoMatch}</div>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {shown.map((o) => (
              <li key={o.id} className={`flex flex-col gap-2.5 rounded-xl border border-s-4 border-[#E5E7EB] bg-white p-4 ${BAR[o.level] ?? ""}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <LevelBadge level={o.level} label={lvLabel[o.level] ?? o.level} />
                  <span className="text-[15px] font-bold">{o.account}</span>
                  <span className="text-[13px] text-[#6B7280]">{[o.owner, o.property].filter(Boolean).map((x) => `· ${x}`).join(" ")}</span>
                  <span className="flex-1" />
                  <span className={`text-[13px] ${o.overThirty ? "font-bold text-[#B91C1C]" : "text-[#6B7280]"}`}>{o.open}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Tile ini={o.tile.ini} color={o.tile.color} />
                  <span className="text-[13px] font-semibold">{o.tile.name}</span>
                  <h3 className="m-0 text-[15px] font-bold">{o.t}</h3>
                </div>
                {o.d && <p className="m-0 text-[14px] leading-[1.6] text-[#374151]">{o.d}</p>}
                <div className="flex flex-wrap items-center gap-1.5">
                  {o.showWa && <span className={`${pill} ${WA_STYLE[o.waStatus] ?? "bg-[#F3F4F6] text-[#374151]"}`}>{o.wa}</span>}
                  {o.showEmail && <span className={`${pill} bg-[#F3F4F6] text-[#374151]`}>{o.email}</span>}
                  {o.reminded && <span className={`${pill} bg-[#FFFBEB] text-[#92400E]`}>{t.remSent}</span>}
                  <span className={`text-[13px] ${o.who !== t.noOne ? "font-semibold text-[#27500A]" : "text-[#6B7280]"}`}>· {o.who}</span>
                </div>
                {o.late && (
                  <div role="note" className="flex items-center gap-2 rounded-lg bg-[#FEF2F2] px-2.5 py-2 text-[14px] font-semibold text-[#991B1B]">
                    <WarnIcon />
                    <span>{t.late}</span>
                  </div>
                )}
                {o.notes.length > 0 && (
                  <ul className="m-0 flex list-none flex-col gap-1 p-0">
                    {o.notes.map((n, i) => (
                      <li key={i} className="rounded-md bg-[#F9FAFB] px-2.5 py-1.5 text-[13px] text-[#374151]">
                        {n}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {o.kind === "missed" ? (
                    canAct && (
                    <button
                      type="button"
                      disabled={busy === o.id}
                      aria-busy={busy === o.id}
                      aria-label={fill(t.aRetry, { a: o.account })}
                      onClick={() => run(o.id, () => opsReceiveBooking(o.id))}
                      className={B.sPrimary}
                    >
                      {busy === o.id ? (
                        <>
                          <Spinner />
                          {t.receiving}
                        </>
                      ) : (
                        t.kinds.missed.fix
                      )}
                    </button>
                    )
                  ) : (
                    o.waHref && (
                      <>
                        <a href={o.waHref} target="_blank" rel="noopener noreferrer" aria-label={fill(t.aWa, { n: o.owner })} className={B.sPrimary}>
                          <IcoWa />
                          {t.waBtn}
                        </a>
                        <a href={o.telHref} aria-label={fill(t.aCall, { n: o.owner })} className={B.sSecondary}>
                          <IcoCall />
                          {t.callBtn}
                        </a>
                      </>
                    )
                  )}
                  {canAct && (
                    <>
                      <button type="button" disabled={busy === o.id} aria-pressed={o.mine} aria-label={fill(t.aAssign, { a: o.account })} onClick={() => run(o.id, () => opsTakeAlert(o.id))} className={B.sSecondary}>
                        <IcoUser />
                        {o.mine ? t.notMe : t.imOnIt}
                      </button>
                      <button type="button" aria-label={fill(t.aNote, { a: o.account })} onClick={() => setDlg({ k: "note", o, text: "", err: "" })} className={B.sSecondary}>
                        <IcoNote />
                        {t.note}
                      </button>
                      {o.level !== "ops" && (
                        <button type="button" aria-label={fill(t.aHandled, { a: o.account })} onClick={() => setDlg({ k: "handled", o, text: "", err: "" })} className={B.sSecondary}>
                          <IcoCheck />
                          {t.markHandled}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )
      ) : data.fixed.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-[#D1D5DB] p-6 text-center text-[14px] text-[#4B5563]">{t.opsNoMatch}</div>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {data.fixed
            .filter((r) => !q.trim() || r.t.toLowerCase().includes(q.trim().toLowerCase()))
            .map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-[#E5E7EB] bg-white px-4 py-3.5">
                <span className="flex text-[#15803D]">
                  <CheckCircle />
                </span>
                <span className="flex flex-[1_1_260px] flex-col gap-0.5">
                  <span className="text-[15px] font-semibold">{r.t}</span>
                  <span className="text-[13px] text-[#6B7280]">{r.by}</span>
                </span>
              </li>
            ))}
        </ul>
      )}

      {dlg && (
        <Modal
          title={dlg.k === "note" ? t.addNote : t.handledTitle}
          closeLabel={t.close}
          onClose={closeDlg}
          width={500}
          footer={
            <>
              <button
                type="button"
                disabled={busy === dlg.o.id}
                className={`${B.primary} flex-1`}
                onClick={async () => {
                  const text = dlg.text.trim();
                  if (!text) return setDlg({ ...dlg, err: dlg.k === "note" ? t.writeNote : t.sayWhat });
                  const r = await run(dlg.o.id, () => (dlg.k === "note" ? opsAddNote(dlg.o.id, text) : opsMarkHandled(dlg.o.id, text)));
                  if (r?.field) return setDlg({ ...dlg, err: r.field });
                  if (r?.ok) setDlg(null);
                }}
              >
                {busy === dlg.o.id && <Spinner />}
                {dlg.k === "note" ? t.add : t.closeAlert}
              </button>
              <button type="button" onClick={closeDlg} className={B.secondary}>
                {t.cancel}
              </button>
            </>
          }
        >
          <Subject top={dlg.o.account} title={dlg.o.t} />
          {dlg.k === "handled" && <p className="m-0 text-[14px] leading-[1.6] text-[#374151]">{t.handledHint}</p>}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="onote" className="text-[14px] font-semibold">
              {dlg.k === "note" ? t.noteLabel : t.whatDid}
            </label>
            <textarea
              id="onote"
              rows={3}
              value={dlg.text}
              maxLength={1000}
              aria-invalid={Boolean(dlg.err)}
              aria-describedby={dlg.err ? "onote-err" : undefined}
              onChange={(e) => setDlg({ ...dlg, text: e.target.value, err: "" })}
              className={`w-full resize-y rounded-lg bg-white px-3 py-2.5 text-[15px] text-[#111827] ${dlg.err ? "border-[1.5px] border-[#DC2626]" : "border border-[#D1D5DB]"}`}
            />
            {dlg.err && (
              <span id="onote-err" role="alert" className="text-[13px] text-[#B91C1C]">
                {dlg.err}
              </span>
            )}
          </div>
        </Modal>
      )}

      {toast && (
        <Toast onClose={closeToast} closeLabel={t.close}>
          {toast}
        </Toast>
      )}
    </>
  );
}

// Small 15px button icons from the design (Ops_Alerts).
function Ico({ d }: { d: React.ReactNode }) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      {d}
    </svg>
  );
}
const IcoWa = () => <Ico d={<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />} />;
const IcoCall = () => (
  <Ico d={<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />} />
);
const IcoUser = () => (
  <Ico
    d={
      <>
        <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
      </>
    }
  />
);
const IcoNote = () => (
  <Ico
    d={
      <>
        <path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z" />
        <path d="M15 3v6h6" />
      </>
    }
  />
);
const IcoCheck = () => <Ico d={<path d="M20 6 9 17l-5-5" />} />;
