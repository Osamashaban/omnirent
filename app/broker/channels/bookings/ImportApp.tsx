"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { finishExisting, fixExisting, pullExisting, reloadImport, skipExisting } from "@/app/actions/import-bookings";
import { Dialog, Toast } from "@/components/ops/Overlay";
import { AlertCircle, Check, CheckCircle, Plus, Refresh, Spinner } from "@/components/ops/icons";
import { PauseBanner } from "@/components/broker/Paused";
import type { Lang } from "@/lib/i18n";
import type { ImportData, ImportRowView } from "@/lib/import-data";
import type { ImportStatus } from "@/lib/import-rules";
import { formatMoney } from "@/lib/property-rules";
import { shortRange } from "@/lib/unit-names";
import { V110_DICTS } from "@/lib/v110-i18n";

type T = (typeof V110_DICTS)["en"]["imp"];

const card = "rounded-xl border border-[#E5E7EB] bg-white";
const btn = "inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 text-[15px] font-semibold no-underline disabled:cursor-default disabled:opacity-60";
const btnPrimary = `${btn} border-0 bg-[#54821C] text-white`;
const btnLine = `${btn} border border-[#D1D5DB] bg-white text-[#111827]`;
const btnSmall = "inline-flex h-9 cursor-pointer items-center justify-center rounded-lg px-3 text-[14px] font-semibold";

const TONE: Record<ImportStatus, string> = {
  ok: "bg-[#DCFCE7] text-[#15803D]",
  fixed: "bg-[#DCFCE7] text-[#15803D]",
  clash: "bg-[#FEE2E2] text-[#B91C1C]",
  closed: "bg-[#FEF3C7] text-[#92400E]",
  unlinked: "bg-[#FEF3C7] text-[#92400E]",
  skipped: "bg-[#F3F4F6] text-[#4B5563]",
};
const EDGE: Partial<Record<ImportStatus, string>> = { clash: "border-s-[3px] border-s-[#DC2626]", closed: "border-s-[3px] border-s-[#F59E0B]", unlinked: "border-s-[3px] border-s-[#F59E0B]" };

const nightsOf = (a: string, d: string) => Math.max(0, Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000));

function names(list: string[], lang: Lang): string {
  if (list.length < 2) return list.join("");
  return lang === "ar" ? `${list.slice(0, -1).join("، ")} و${list[list.length - 1]}` : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

// "Bookings you already have" (design v110, board ImportBookings).
export function ImportApp({ lang, initial }: { lang: Lang; initial: ImportData }) {
  const t = V110_DICTS[lang].imp;
  const [data, setData] = useState(initial);
  const [picked, setPicked] = useState<string[]>(() => initial.platforms.filter((p) => p.state === "pull").map((p) => p.id));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [note, setNote] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [fixing, setFixing] = useState<ImportRowView | null>(null);

  const run = useCallback(
    async (fn: () => Promise<{ ok: true; data: ImportData } | { ok: false; error: string }>, done?: string) => {
      setBusy(true);
      try {
        const r = await fn();
        if (r.ok) {
          setData(r.data);
          if (done) setToast(done);
          return true;
        }
        if (r.error === "signedOut") window.location.href = "/broker/login";
        else setToast(t.failed);
        return false;
      } catch {
        setToast(t.failed);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [t.failed],
  );

  // While the platforms send the bookings, look again every few seconds.
  useEffect(() => {
    if (data.stage !== "pulling") return;
    const id = window.setInterval(async () => {
      const r = await reloadImport().catch(() => null);
      if (r?.ok) setData(r.data);
    }, 6000);
    return () => window.clearInterval(id);
  }, [data.stage]);

  const pull = async () => {
    if (!picked.length) {
      setNote(t.pickOne);
      return;
    }
    setNote("");
    setFailed(false);
    setBusy(true);
    try {
      const r = await pullExisting(picked);
      if (r.ok) setData(r.data);
      else if (r.error === "signedOut") window.location.href = "/broker/login";
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const from = names(
    (data.pulledFrom.length ? data.pulledFrom : picked).map((id) => data.platforms.find((p) => p.id === id)?.name ?? id),
    lang,
  );

  return (
    <main className="flex w-full min-w-0 max-w-[1280px] flex-1 flex-col gap-4 p-4 min-[900px]:gap-5 min-[900px]:px-9 min-[900px]:pt-6 min-[900px]:pb-9">
      <PauseBanner />
      <div className="flex flex-col gap-2">
        <span className="text-[13px] text-[#4B5563]">
          <Link href="/broker/channels" className="text-[#4B5563] no-underline hover:underline">
            {t.crumb.split(" / ")[0]}
          </Link>
          {" / "}
          {t.crumb.split(" / ")[1]}
        </span>
        <h1 className="m-0 text-[26px] font-bold min-[900px]:text-[28px]">{t.title}</h1>
        <p className="m-0 max-w-[740px] text-[15px] leading-[1.6] text-[#4B5563]">{t.intro}</p>
      </div>

      {failed ? (
        <Center icon={<AlertCircle size={26} />} tone="bg-[#FEE2E2] text-[#B91C1C]" title={t.errorTitle} body={t.errorBody}>
          <Link href="/broker/bookings?new=1" className={btnLine}>
            {t.addByHand}
          </Link>
          <button type="button" disabled={busy} onClick={pull} className={btnPrimary}>
            <Refresh size={16} />
            {t.tryAgain}
          </button>
        </Center>
      ) : data.stage === "start" ? (
        <Start t={t} data={data} picked={picked} setPicked={setPicked} busy={busy} note={note} onPull={pull} onNone={() => run(finishExisting)} />
      ) : data.stage === "pulling" ? (
        <Center icon={<Spinner size={26} className="animate-spin" />} tone="bg-[#EAF3DE] text-[#3B6D11]" title={t.pulling(from)} body={t.pullingBody} />
      ) : data.stage === "none" ? (
        <Center icon={<Check size={26} />} tone="bg-[#F3F4F6] text-[#4B5563]" title={t.emptyTitle} body={t.emptyBody(from)}>
          <Link href="/broker/bookings?new=1" className={btnLine}>
            {t.addByHand}
          </Link>
          <button type="button" disabled={busy} onClick={() => run(finishExisting)} className={btnPrimary}>
            {t.noneYet}
          </button>
        </Center>
      ) : data.stage === "saved" ? (
        data.savedCount > 0 ? (
          <Center icon={<CheckCircle size={26} />} tone="bg-[#DCFCE7] text-[#15803D]" title={t.savedTitle(t.bookingsN(data.savedCount))} body={t.savedBody}>
            <Link href="/broker" className={btnLine}>
              {t.backHome}
            </Link>
            <Link href="/broker/calendar" className={btnPrimary}>
              {t.openCalendar}
            </Link>
          </Center>
        ) : (
          <Center icon={<CheckCircle size={26} />} tone="bg-[#DCFCE7] text-[#15803D]" title={t.noneTitle} body={t.noneBody}>
            <Link href="/broker" className={btnPrimary}>
              {t.backHome}
            </Link>
          </Center>
        )
      ) : (
        <Review t={t} lang={lang} data={data} busy={busy} onFix={setFixing} run={run} setToast={setToast} />
      )}

      {fixing && (
        <FixDialog
          t={t}
          lang={lang}
          row={fixing}
          units={data.units}
          busy={busy}
          onClose={() => setFixing(null)}
          onFix={async (fix, done) => {
            const ok = await run(() => fixExisting(fixing.id, fix), done);
            if (ok) setFixing(null);
          }}
        />
      )}
      {toast && (
        <Toast onClose={() => setToast(null)} closeLabel={t.cancel} place="content">
          {toast}
        </Toast>
      )}
    </main>
  );
}

function Center({ icon, tone, title, body, children }: { icon: React.ReactNode; tone: string; title: string; body: string; children?: React.ReactNode }) {
  return (
    <section className={`${card} flex flex-col items-center gap-3 px-6 py-12 text-center`}>
      <span className={`flex h-14 w-14 items-center justify-center rounded-full ${tone}`}>{icon}</span>
      <h2 className="m-0 text-[20px] font-bold">{title}</h2>
      <p className="m-0 max-w-[520px] text-[15px] leading-[1.6] text-[#4B5563]">{body}</p>
      {children && <div className="mt-1 flex flex-wrap justify-center gap-2.5">{children}</div>}
    </section>
  );
}

function Tile({ p, dim }: { p: { ini: string; color: string }; dim?: boolean }) {
  return (
    <span aria-hidden="true" className={`flex h-8 w-8 flex-none items-center justify-center rounded-lg text-[14px] font-bold text-white ${dim ? "opacity-60" : ""}`} style={{ background: p.color }}>
      {p.ini}
    </span>
  );
}

function Start({
  t,
  data,
  picked,
  setPicked,
  busy,
  note,
  onPull,
  onNone,
}: {
  t: T;
  data: ImportData;
  picked: string[];
  setPicked: (v: string[]) => void;
  busy: boolean;
  note: string;
  onPull: () => void;
  onNone: () => void;
}) {
  const sub = { pull: t.connected, hand: t.handOnly, waiting: t.waiting, off: t.notConnected };
  const canPull = data.platforms.some((p) => p.state === "pull");
  return (
    <div className="grid grid-cols-1 items-start gap-4 min-[1000px]:grid-cols-[1.5fr_1fr]">
      <section className={`${card} flex flex-col gap-4 p-5`}>
        <div className="flex gap-3">
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-[#EAF3DE] text-[#3B6D11]">
            <Refresh size={20} />
          </span>
          <div className="flex flex-col gap-1">
            <h2 className="m-0 text-[18px] font-bold">{t.pullTitle}</h2>
            <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{t.pullBody}</p>
          </div>
        </div>
        <ul className="m-0 flex flex-col overflow-hidden rounded-lg border border-[#E5E7EB] p-0">
          {data.platforms.map((p) => {
            const on = picked.includes(p.id);
            const can = p.state === "pull";
            return (
              <li key={p.id} className="list-none border-t border-[#E5E7EB] first:border-t-0">
                <label className={`flex items-center gap-3 px-3.5 py-3 ${can ? "cursor-pointer" : "cursor-default"}`}>
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={!can}
                    onChange={() => setPicked(on ? picked.filter((x) => x !== p.id) : [...picked, p.id])}
                    className="h-5 w-5 flex-none accent-[#54821C]"
                  />
                  <Tile p={p} dim={!can} />
                  <span className="flex flex-col">
                    <span className={`text-[15px] font-semibold ${can ? "" : "text-[#6B7280]"}`}>{p.name}</span>
                    <span className="text-[13px] text-[#4B5563]">{sub[p.state]}</span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        {note && (
          <p role="alert" className="m-0 text-[13px] text-[#B91C1C]">
            {note}
          </p>
        )}
        <div>
          <button type="button" disabled={busy || !canPull} onClick={onPull} className={btnPrimary}>
            {busy ? <Spinner size={16} className="animate-spin" /> : <Refresh size={16} />}
            {t.pull}
          </button>
        </div>
      </section>
      <div className="flex flex-col gap-3">
        <section className={`${card} flex flex-col gap-4 p-5`}>
          <div className="flex gap-3">
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-[#F3F4F6] text-[#374151]">
              <Plus size={20} />
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="m-0 text-[18px] font-bold">{t.handTitle}</h2>
              <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{t.handBody}</p>
            </div>
          </div>
          <div>
            <Link href="/broker/bookings?new=1" className={btnLine}>
              <Plus size={16} />
              {t.add}
            </Link>
          </div>
        </section>
        <button type="button" disabled={busy} onClick={onNone} className="w-fit cursor-pointer border-0 bg-transparent p-0 text-[14px] font-semibold text-[#3B6D11] underline">
          {t.noneYet}
        </button>
      </div>
    </div>
  );
}

function Review({
  t,
  lang,
  data,
  busy,
  onFix,
  run,
  setToast,
}: {
  t: T;
  lang: Lang;
  data: ImportData;
  busy: boolean;
  onFix: (r: ImportRowView) => void;
  run: (fn: () => Promise<{ ok: true; data: ImportData } | { ok: false; error: string }>, done?: string) => Promise<boolean>;
  setToast: (s: string) => void;
}) {
  const c = data.counts;
  const msg = (r: ImportRowView) =>
    r.status === "clash" && r.clash
      ? t.msgClash(r.clash.guest, r.clash.apt, shortRange(r.clash.arrival, r.clash.departure, lang))
      : r.status === "closed"
        ? t.msgClosed
        : r.status === "unlinked"
          ? t.msgUnlinked(r.platform.name)
          : r.status === "skipped"
            ? t.msgSkipped
            : "";
  const save = () => {
    if (c.look > 0) {
      setToast(t.fixFirst(t.bookingsN(c.look)));
      return;
    }
    void run(finishExisting);
  };
  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        <h2 className="m-0 text-[18px] font-bold">{t.found(c.total)}</h2>
        <span className="rounded-full bg-[#DCFCE7] px-2.5 py-1 text-[12px] font-semibold text-[#15803D]">{t.ready(c.ready)}</span>
        {c.look > 0 && <span className="rounded-full bg-[#FEF3C7] px-2.5 py-1 text-[12px] font-semibold text-[#92400E]">{t.needLook(c.look)}</span>}
      </div>
      <div className={`${card} overflow-x-auto`}>
        <table className="w-full min-w-[920px] border-collapse">
          <thead>
            <tr className="bg-[#F9FAFB]">
              {[t.colGuest, t.colDates, t.colApt, t.colPlatform, t.colTotal, t.colStatus].map((h) => (
                <th key={h} className="px-3.5 py-2.5 text-start text-[13px] font-semibold text-[#4B5563]">
                  {h}
                </th>
              ))}
              <th className="px-3.5 py-2.5">
                <span className="sr-only">{t.colActions}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => {
              const m = msg(r);
              const look = r.status === "clash" || r.status === "closed" || r.status === "unlinked";
              const cell = `px-3.5 align-middle text-[14px] ${m ? "pt-3 pb-1" : "py-3"}`;
              return (
                <RowPair key={r.id} edge={EDGE[r.status] ?? ""} dim={r.status === "skipped"} msg={m} tone={r.status === "clash" ? "text-[#B91C1C]" : r.status === "skipped" ? "text-[#4B5563]" : "text-[#92400E]"}>
                  <td className={`${cell} font-semibold ${EDGE[r.status] ?? ""}`}>{r.guest}</td>
                  <td className={cell}>
                    {shortRange(r.arrival, r.departure, lang)} · {t.nights(nightsOf(r.arrival, r.departure))}
                  </td>
                  <td className={cell}>{r.unitTypeId ? <span dir="auto">{r.where}</span> : t.notLinked("")}</td>
                  <td className={cell}>
                    <span className="inline-flex items-center gap-2">
                      <Tile p={r.platform} />
                      {r.platform.name}
                    </span>
                  </td>
                  <td className={`${cell} tabular-nums`}>{formatMoney(r.total, r.currency, lang)}</td>
                  <td className={cell}>
                    <span className={`inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-[12px] font-semibold ${TONE[r.status]}`}>{t.st[r.status]}</span>
                  </td>
                  <td className={`${cell} whitespace-nowrap text-end`}>
                    {look && (
                      <button type="button" disabled={busy} onClick={() => onFix(r)} className={`${btnSmall} me-2 border-0 bg-[#54821C] text-white`}>
                        {t.fix}
                      </button>
                    )}
                    {r.status === "skipped" ? (
                      <button type="button" disabled={busy} onClick={() => run(() => skipExisting(r.id, false))} className={`${btnSmall} border border-[#D1D5DB] bg-white`}>
                        {t.undo}
                      </button>
                    ) : (
                      <button type="button" disabled={busy} onClick={() => run(() => skipExisting(r.id, true))} className={`${btnSmall} border border-[#D1D5DB] bg-white`}>
                        {t.skip}
                      </button>
                    )}
                  </td>
                </RowPair>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/broker/bookings?new=1" className={btnLine}>
          <Plus size={16} />
          {t.addHandRow}
        </Link>
        <button type="button" disabled={busy} onClick={save} className={btnPrimary}>
          {t.saveN(t.bookingsN(c.ready))}
        </button>
      </div>
    </>
  );
}

function RowPair({ edge, dim, msg, tone, children }: { edge: string; dim: boolean; msg: string; tone: string; children: React.ReactNode }) {
  return (
    <>
      <tr className={`border-t border-[#E5E7EB] ${dim ? "opacity-60" : ""}`}>{children}</tr>
      {msg && (
        <tr className={dim ? "opacity-80" : ""}>
          <td colSpan={7} className={`px-3.5 pb-3 text-[13px] ${tone} ${edge}`}>
            {msg}
          </td>
        </tr>
      )}
    </>
  );
}

function FixDialog({
  t,
  lang,
  row,
  units,
  busy,
  onClose,
  onFix,
}: {
  t: T;
  lang: Lang;
  row: ImportRowView;
  units: ImportData["units"];
  busy: boolean;
  onClose: () => void;
  onFix: (fix: { kind: "move"; apt: number } | { kind: "keep" } | { kind: "closed" } | { kind: "link"; unitTypeId: string }, done: string) => void;
}) {
  const [pick, setPick] = useState<string>("");
  const [err, setErr] = useState("");
  const range = shortRange(row.arrival, row.departure, lang);
  const title = row.status === "clash" ? t.clashTitle : row.status === "closed" ? t.closedTitle : t.unlinkedTitle;
  const option = (value: string, label: string, sub?: string, disabled?: boolean) => (
    <label
      key={value}
      className={`flex items-start gap-3 rounded-[10px] border px-3.5 py-3 ${disabled ? "cursor-not-allowed border-[#E5E7EB] opacity-55" : pick === value ? "cursor-pointer border-[1.5px] border-[#54821C] bg-[#F7FBF1]" : "cursor-pointer border-[#D1D5DB]"}`}
    >
      <input type="radio" name="fix" value={value} checked={pick === value} disabled={disabled} onChange={() => (setPick(value), setErr(""))} className="mt-1 accent-[#54821C]" />
      <span className="flex flex-col gap-0.5">
        <span className="text-[14px] font-semibold">{label}</span>
        {sub && <span className="text-[13px] text-[#4B5563]">{sub}</span>}
      </span>
    </label>
  );
  const go = () => {
    if (row.status === "closed") return onFix({ kind: "closed" }, t.fixedToast);
    if (!pick) return setErr(t.pickWhat);
    if (row.status === "clash") return pick === "keep" ? onFix({ kind: "keep" }, t.keepToast) : onFix({ kind: "move", apt: Number(pick) }, t.fixedToast);
    onFix({ kind: "link", unitTypeId: pick }, t.fixedToast);
  };
  return (
    <Dialog
      title={title}
      onClose={onClose}
      actions={
        <>
          <button type="button" onClick={onClose} className={btnLine}>
            {t.cancel}
          </button>
          <button type="button" disabled={busy} onClick={go} className={btnPrimary}>
            {row.status === "closed" ? t.closedSave : t.save}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <p className="m-0">
          {row.status === "clash" && row.clash
            ? t.clashBody(row.clash.apt, row.clash.guest, shortRange(row.clash.arrival, row.clash.departure, lang), row.platform.name)
            : row.status === "closed"
              ? t.closedBody(range, row.platform.name)
              : t.unlinkedBody("", row.platform.name)}
        </p>
        {row.status === "clash" && (
          <div role="radiogroup" aria-label={t.freeNights} className="flex flex-col gap-2 text-[#111827]">
            {row.apts
              .filter((a) => a.apt !== row.apt)
              .map((a) => option(String(a.apt), a.label, a.free ? t.freeNights : undefined, !a.free))}
            {option("keep", t.keep(row.aptLabel), t.keepSub)}
          </div>
        )}
        {row.status === "closed" && (
          <div className="flex flex-col gap-0.5 rounded-[10px] bg-[#F9FAFB] px-3.5 py-3 text-[14px] text-[#111827]">
            <span className="font-semibold">{t.closedSave}</span>
            <span className="text-[13px] text-[#4B5563]">{t.closedSaveSub}</span>
          </div>
        )}
        {row.status === "unlinked" && (
          <div role="radiogroup" aria-label={t.unlinkedTitle} className="flex max-h-[320px] flex-col gap-2 overflow-y-auto text-[#111827]">
            {units.map((u) => option(u.id, u.label))}
          </div>
        )}
        {err && (
          <p role="alert" className="m-0 text-[13px] text-[#B91C1C]">
            {err}
          </p>
        )}
      </div>
    </Dialog>
  );
}
