"use client";

// Ops › Leads (Claude Design Ops_Leads, v98): people who asked to be
// contacted on the landing page, or verified their mobile in sign-up and
// didn't finish. Tabs by status, source filter and search, the lead drawer
// (WhatsApp, status, owner, notes) and archiving a lead (Claude Design
// LeadArchive, v108; Ossama chose archive only, so no delete-for-good button).

import { useCallback, useEffect, useMemo, useState } from "react";
import { Toast } from "@/components/ops/Overlay";
import { LEADS_DICTS, type LeadsDict, type LeadsLang } from "@/lib/leads-i18n";
import {
  PICKABLE,
  TABS,
  answer,
  checkNote,
  counts,
  dayText,
  displayName,
  fill,
  inTab,
  isStale,
  matches,
  noteText,
  num,
  prettyMobile,
  removedOn,
  sourceLabel,
  statusLabel,
  whatText,
  whatsappLink,
  whenText,
  type LeadSource,
  type LeadStatus,
  type LeadTab,
  type LeadView,
} from "@/lib/leads-rules";
import { addLeadNote, archiveLeadAction, restoreLeadAction, setLeadOwner, setLeadStatus, type LeadsPage } from "@/app/actions/leads";

const btn = "inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 font-semibold disabled:cursor-not-allowed disabled:opacity-60";
const secondary = `${btn} h-11 border border-[#D1D5DB] bg-white text-[15px] text-[#111827]`;
const pill = "inline-block whitespace-nowrap rounded-full px-2 py-[3px] text-[12px] font-bold";
const card = "rounded-xl border border-[#E5E7EB] bg-white";
const input = "box-border h-11 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-[15px] text-[#111827]";
const chip =
  "h-10 cursor-pointer rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-[14px] font-medium text-[#111827] aria-pressed:border-[#54821C] aria-pressed:bg-[#EAF3DE] aria-pressed:font-semibold aria-pressed:text-[#27500A]";

const ST_STYLE: Record<LeadStatus, string> = {
  new: "bg-[#DBEAFE] text-[#1D4ED8]",
  contacted: "bg-[#FEF3C7] text-[#92400E]",
  converted: "bg-[#DCFCE7] text-[#15803D]",
  lost: "bg-[#F3F4F6] text-[#4B5563]",
};

function Svg({ size = 18, children }: { size?: number; children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      {children}
    </svg>
  );
}
const SearchIcon = () => (
  <Svg>
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3" />
  </Svg>
);
const CircleCheck = ({ size = 18 }: { size?: number }) => (
  <Svg size={size}>
    <circle cx="12" cy="12" r="10" />
    <path d="m9 12 2 2 4-4" />
  </Svg>
);
const Clock = () => (
  <Svg>
    <circle cx="12" cy="12" r="10" />
    <path d="M12 6v6l4 2" />
  </Svg>
);
const XIcon = () => (
  <Svg size={20}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </Svg>
);
const Chat = () => (
  <Svg>
    <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
  </Svg>
);
const InfoIcon = () => (
  <Svg size={16}>
    <circle cx="12" cy="12" r="10" />
    <path d="M12 16v-4" />
    <path d="M12 8h.01" />
  </Svg>
);

// canAct false (design v106 "View"): leads and notes show; status, owner,
// new notes, archive and restore are hidden or off.
export function LeadsView({ lang, me, initial, canAct = true }: { lang: LeadsLang; me: string; initial: LeadsPage; canAct?: boolean }) {
  const t = LEADS_DICTS[lang];
  const [data, setData] = useState(initial);
  useEffect(() => setData(initial), [initial]);
  const [tab, setTab] = useState<LeadTab>("new");
  const [src, setSrc] = useState<"all" | LeadSource>("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  // The lead whose archive the toast's Undo takes back.
  const [undoId, setUndoId] = useState<string | null>(null);
  const closeToast = useCallback(() => {
    setToast("");
    setUndoId(null);
  }, []);

  const now = useMemo(() => new Date(data.now), [data.now]);
  const all = data.leads;
  const match = (l: LeadView) => (src === "all" || l.source === src) && matches(l, q);
  const c = counts(all, now);
  const shown = all.filter((l) => inTab(tab, l) && match(l));
  const ownerName = (id: string | null) => data.owners.find((o) => o.id === id)?.name ?? null;
  const tabLabels: Record<LeadTab, string> = { new: t.tabNew, contacted: t.tabContacted, converted: t.tabConverted, lost: t.tabLost, all: t.tabAll, archived: t.tabArchived };
  const staleText = c.stale === 1 ? t.staleOne : c.stale ? fill(t.staleMany, { n: num(c.stale) }) : "";
  const openOne = all.find((l) => l.id === open) ?? null;

  const apply = (r: { ok: true; data: LeadsPage } | { ok: false }, ok: string, fail = t.failed) => {
    setUndoId(null);
    if (r.ok) {
      setData(r.data);
      if (ok) setToast(ok);
      return true;
    }
    setToast(fail);
    return false;
  };
  const undo = async () => {
    const id = undoId;
    if (!id) return;
    apply(await restoreLeadAction({ id }), t.undone, t.restoreFail);
  };

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <h1 className="m-0 text-[22px] font-bold min-[900px]:text-[28px]">{t.title}</h1>
        <p className="m-0 text-[15px] leading-[1.6] text-[#4B5563]">{t.lead}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 min-[900px]:grid-cols-4">
        {(
          [
            [t.kNew, c.fresh, "text-[#1D4ED8]"],
            [t.kStale, c.stale, "text-[#B45309]"],
            [t.kWeek, c.week, ""],
            [t.kConv, c.converted, "text-[#15803D]"],
          ] as const
        ).map(([k, v, tone]) => (
          <div key={k} className={`${card} flex flex-col gap-1 px-4 py-3.5`}>
            <span className="text-[13px] text-[#4B5563]">{k}</span>
            <span className={`text-[24px] font-bold ${tone}`}>{num(v)}</span>
          </div>
        ))}
      </div>

      {staleText ? (
        <div role="note" className="flex items-start gap-2.5 rounded-[10px] border border-[#FCD34D] bg-[#FFFBEB] px-3.5 py-3 text-[14px] leading-normal text-[#92400E]">
          <Clock />
          <span>{staleText}</span>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
        <div role="tablist" className="flex min-w-0 flex-[1_1_420px] gap-5 overflow-x-auto border-b border-[#E5E7EB]">
          {TABS.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`flex h-11 cursor-pointer items-center gap-2 whitespace-nowrap border-0 border-b-2 bg-transparent px-0.5 text-[15px] ${tab === k ? "border-[#54821C] font-bold text-[#111827]" : "border-transparent font-medium text-[#4B5563]"}`}
            >
              {tabLabels[k]}
              <span className="rounded-full bg-[#F3F4F6] px-2 py-px text-[12px] font-bold text-[#374151]">{num(all.filter((l) => inTab(k, l) && match(l)).length)}</span>
            </button>
          ))}
        </div>
        <select aria-label={t.source} value={src} onChange={(e) => setSrc(e.target.value as "all" | LeadSource)} className="box-border h-10 w-[190px] rounded-lg border border-[#D1D5DB] bg-white px-3 text-[14px] text-[#111827] max-[899px]:w-full">
          <option value="all">{t.allSources}</option>
          <option value="landing">{t.srcForm}</option>
          <option value="signup">{t.srcSignup}</option>
        </select>
        <label className="relative flex w-[260px] items-center max-[899px]:w-full">
          <span className="absolute start-3 flex text-[#6B7280]">
            <SearchIcon />
          </span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label={t.search} placeholder={t.search} className={`${input} h-10 ps-10 pe-3 text-[14px]`} />
        </label>
      </div>

      {tab === "archived" ? (
        <div role="note" className="flex gap-2 text-[14px] leading-[1.6] text-[#4B5563]">
          <span className="flex pt-0.5">
            <InfoIcon />
          </span>
          <span>{t.archNote}</span>
        </div>
      ) : null}

      {shown.length ? (
        <ul className="m-0 flex flex-col gap-2.5 p-0">
          {shown.map((l) => {
            const who = ownerName(l.ownerId);
            const name = displayName(l, t);
            const sub = l.message || (l.source === "signup" ? t.stoppedAfterCode : "");
            return (
              <li key={l.id} className={`${card} grid list-none gap-x-4 gap-y-2 p-3.5 min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_auto]`}>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <button type="button" onClick={() => setOpen(l.id)} aria-label={fill(t.open, { n: name })} className="cursor-pointer self-start border-0 bg-transparent p-0 text-start text-[15px] font-bold text-[#3B6D11] underline">
                    {name}
                  </button>
                  <span dir="ltr" className="self-start whitespace-nowrap text-[14px] text-[#374151]">
                    {prettyMobile(l.mobile)}
                  </span>
                  {l.email ? <span className="truncate text-[12px] text-[#6B7280]">{l.email}</span> : null}
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  {whatText(l, lang) ? <span className="text-[14px] text-[#111827]">{whatText(l, lang)}</span> : null}
                  {sub ? <span className="text-[13px] text-[#4B5563]">{sub}</span> : null}
                  <span className="text-[12px] text-[#6B7280]">
                    {sourceLabel(l.source, t)} · {whenText(l.at, now, lang)}
                  </span>
                  {l.archivedAt ? <span className="text-[12px] text-[#6B7280]">{fill(t.removedOnShort, { d: dayText(removedOn(l.at), lang) })}</span> : null}
                </div>
                <div className="flex flex-wrap items-start gap-1.5 min-[900px]:flex-col min-[900px]:items-end">
                  <span className={`${pill} ${ST_STYLE[l.status]}`}>{statusLabel(l.status, t)}</span>
                  {isStale(l, now) ? <span className={`${pill} bg-[#FEF3C7] text-[#92400E]`}>{t.overDay}</span> : null}
                  <span className={`text-[13px] ${who ? "text-[#111827]" : "text-[#B91C1C]"}`}>{who ?? t.unassigned}</span>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className={`${card} flex flex-col items-center gap-2.5 border-dashed px-6 py-11 text-center`}>
          <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#EAF3DE] text-[#3B6D11]">
            <CircleCheck size={24} />
          </span>
          <h2 className="m-0 text-[19px] font-bold">{all.length === 0 ? t.emptyNoneTitle : tab === "archived" && !q ? t.archEmptyTitle : t.emptyTitle}</h2>
          <p className="m-0 max-w-[460px] text-[15px] leading-[1.6] text-[#4B5563]">
            {all.length === 0 ? t.emptyNone : q ? t.emptySearch : tab === "archived" ? t.archEmpty : t.emptyTab}
          </p>
        </div>
      )}

      {openOne ? (
        <LeadDrawer
          key={openOne.id}
          t={t}
          lang={lang}
          l={openOne}
          now={now}
          owners={data.owners}
          onClose={() => setOpen(null)}
          onStatus={async (status) => apply(await setLeadStatus({ id: openOne.id, status }), t.saved)}
          onOwner={async (ownerId) => apply(await setLeadOwner({ id: openOne.id, ownerId }), t.saved)}
          onNote={async (text) => apply(await addLeadNote({ id: openOne.id, text }), t.noteSaved)}
          onArchive={async () => {
            const id = openOne.id;
            if (apply(await archiveLeadAction({ id }), t.archived, t.archFail)) {
              setOpen(null);
              setUndoId(id);
            }
          }}
          onRestore={async () => {
            if (apply(await restoreLeadAction({ id: openOne.id }), fill(t.restored, { s: statusLabel(openOne.status, t) }), t.restoreFail)) setOpen(null);
          }}
          me={me}
          canAct={canAct}
        />
      ) : null}

      {toast ? (
        <Toast key={toast} onClose={closeToast} closeLabel={t.close} place="content">
          <span className="flex flex-wrap items-center gap-x-3">
            <span>{toast}</span>
            {undoId ? (
              <button type="button" onClick={undo} className="cursor-pointer border-0 bg-transparent p-0 text-[14px] font-bold text-[#A3E635]">
                {t.undo}
              </button>
            ) : null}
          </span>
        </Toast>
      ) : null}
    </>
  );
}

function useEscape(onClose: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
}

function LeadDrawer({
  t,
  lang,
  l,
  now,
  owners,
  onClose,
  onStatus,
  onOwner,
  onNote,
  onArchive,
  onRestore,
  canAct,
}: {
  canAct: boolean;
  t: LeadsDict;
  lang: LeadsLang;
  l: LeadView;
  now: Date;
  owners: { id: string; name: string }[];
  me: string;
  onClose: () => void;
  onStatus: (s: LeadStatus) => Promise<boolean>;
  onOwner: (id: string | null) => Promise<boolean>;
  onNote: (text: string) => Promise<boolean>;
  onArchive: () => Promise<void>;
  onRestore: () => Promise<void>;
}) {
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  useEscape(ask ? () => setAsk(false) : onClose);
  const name = displayName(l, t);
  const archived = !!l.archivedAt;
  const removed = dayText(removedOn(l.at), lang);
  // The archive shows in the history as "Archived by {b}." while archived.
  const notes = [...l.notes, ...(l.archivedAt ? [{ at: l.archivedAt, by: l.archivedBy, kind: "note" as const, text: fill(t.archivedBy, { b: l.archivedBy || t.system }) }] : [])]
    .sort((a, b) => a.at.localeCompare(b.at))
    .reverse();
  const run = async (f: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await f();
    } finally {
      setBusy(false);
    }
  };
  const rows: [string, React.ReactNode][] = [
    [t.mobile, <span key="m" dir="ltr">{prettyMobile(l.mobile)}</span>],
    ...(l.email ? ([[t.email, l.email]] as [string, React.ReactNode][]) : []),
    [t.source, `${sourceLabel(l.source, t)} · ${whenText(l.at, now, lang)}`],
    ...(l.type ? ([[t.type, [l.type, l.units].filter(Boolean).map((v) => answer(v, lang)).join(" · ")]] as [string, React.ReactNode][]) : []),
    ...(l.city ? ([[t.city, answer(l.city, lang)]] as [string, React.ReactNode][]) : []),
    ...(l.platforms.length ? ([[t.listsOn, l.platforms.map((p) => answer(p, lang)).join(", ")]] as [string, React.ReactNode][]) : []),
    ...(l.lang ? ([[t.language, l.lang === "en" ? t.langEn : t.langAr]] as [string, React.ReactNode][]) : []),
    [t.removedOn, removed],
  ];

  return (
    <div className="fixed inset-0 z-[45] flex justify-end bg-[rgba(17,24,39,0.35)]" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={name}
        onClick={(e) => e.stopPropagation()}
        className="box-border flex h-full w-[480px] max-w-full flex-col bg-white shadow-[-8px_0_30px_rgba(0,0,0,0.15)] rtl:shadow-[8px_0_30px_rgba(0,0,0,0.15)]"
      >
        <div className="flex items-start gap-3 border-b border-[#E5E7EB] px-5 py-[18px]">
          <div className="flex flex-1 flex-col items-start gap-1">
            <h2 className="m-0 text-[20px] font-bold">{name}</h2>
            <span className={`${pill} ${ST_STYLE[l.status]}`}>{statusLabel(l.status, t)}</span>
          </div>
          <button type="button" onClick={onClose} aria-label={t.close} className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-[#4B5563]">
            <XIcon />
          </button>
        </div>
        <div className="flex flex-1 flex-col gap-[18px] overflow-y-auto px-5 py-[18px]">
          {archived ? (
            <div role="note" className="flex gap-2.5 rounded-[10px] border border-[#D1D5DB] bg-[#F3F4F6] px-3.5 py-3 text-[14px] leading-[1.6] text-[#374151]">
              <span className="flex pt-0.5">
                <InfoIcon />
              </span>
              <span>{fill(t.archTxt, { d: dayText(l.archivedAt!, lang), b: l.archivedBy || t.system, x: removed })}</span>
            </div>
          ) : null}
          <a href={whatsappLink(l.mobile)} target="_blank" rel="noopener noreferrer" className={`${btn} h-11 bg-[#54821C] text-[15px] text-white no-underline`}>
            <Chat />
            {t.whatsapp}
          </a>
          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[14px]">
            {rows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-[#6B7280]">{k}</dt>
                <dd className="m-0 text-[#111827]">{v}</dd>
              </div>
            ))}
          </dl>
          {l.source === "signup" && !l.message ? (
            <div className="rounded-[10px] bg-[#EFF6FF] px-3.5 py-3 text-[14px] text-[#1D4ED8]">{t.stoppedAfterCode}</div>
          ) : null}
          {l.message ? <blockquote className="m-0 rounded-e-[10px] border-s-[3px] border-[#C0DD97] bg-[#F9FAFB] px-3.5 py-3 text-[14px] leading-[1.6] text-[#111827]">{l.message}</blockquote> : null}
          {l.status === "converted" && l.account ? (
            <div className="rounded-[10px] bg-[#DCFCE7] px-3.5 py-3 text-[14px] text-[#15803D]">
              {t.signedUpWith}{" "}
              <a href={`/onboarding?account=${encodeURIComponent(l.account.id)}`} className="font-bold text-[#27500A] underline">
                {l.account.name}
              </a>
            </div>
          ) : null}

          {canAct && !archived && l.status !== "converted" ? (
            <div className="flex flex-col gap-2">
              <span className="text-[14px] font-semibold">{t.status}</span>
              <div className="flex flex-wrap gap-2">
                {PICKABLE.map((s) => (
                  <button key={s} type="button" aria-pressed={l.status === s} disabled={busy} onClick={() => run(() => onStatus(s))} className={chip}>
                    {statusLabel(s, t)}
                  </button>
                ))}
              </div>
              <span className="text-[13px] text-[#6B7280]">{t.statusHint}</span>
            </div>
          ) : null}

          <label className="flex flex-col gap-2">
            <span className="text-[14px] font-semibold">{t.owner}</span>
            <select value={l.ownerId ?? ""} disabled={busy || !canAct || archived} onChange={(e) => run(() => onOwner(e.target.value || null))} className={input}>
              <option value="">{t.unassigned}</option>
              {owners.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>

          {canAct && !archived && (
          <div className="flex flex-col gap-2">
            <label htmlFor="lead-note" className="text-[14px] font-semibold">
              {t.addNote}
            </label>
            <textarea
              id="lead-note"
              rows={3}
              value={note}
              maxLength={2000}
              aria-invalid={!!err}
              aria-describedby={err ? "lead-note-err" : undefined}
              onChange={(e) => {
                setNote(e.target.value);
                setErr("");
              }}
              className="box-border w-full rounded-lg border border-[#D1D5DB] bg-white p-3 text-[15px] text-[#111827] aria-[invalid=true]:border-[#DC2626]"
            />
            {err ? (
              <span id="lead-note-err" className="text-[13px] text-[#B91C1C]">
                {err}
              </span>
            ) : null}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const e = checkNote(note, t);
                if (e) return setErr(e);
                run(async () => {
                  if (await onNote(note.trim())) setNote("");
                });
              }}
              className={`${btn} h-9 self-start border border-[#D1D5DB] bg-white px-3 text-[13px] text-[#111827]`}
            >
              {t.saveNote}
            </button>
          </div>
          )}

          <div className="flex flex-col gap-2">
            <span className="text-[14px] font-semibold">{t.notes}</span>
            {notes.length ? (
              <ul className="m-0 flex flex-col gap-2 p-0">
                {notes.map((n, i) => (
                  <li key={i} className="list-none rounded-[10px] bg-[#F9FAFB] px-3 py-2.5">
                    <div className="text-[12px] text-[#6B7280]">
                      {whenText(n.at, now, lang)} · {n.by || t.system}
                    </div>
                    <div className="text-[14px] leading-[1.6] text-[#111827]">{noteText(n, t)}</div>
                  </li>
                ))}
              </ul>
            ) : (
              <span className="text-[14px] text-[#6B7280]">{t.noNotes}</span>
            )}
          </div>
        </div>
        {canAct && (
          <div className="border-t border-[#E5E7EB] px-5 py-4">
            {archived ? (
              <button type="button" disabled={busy} onClick={() => run(onRestore)} className={`${btn} h-10 bg-[#54821C] px-4 text-[14px] text-white`}>
                {t.restore}
              </button>
            ) : (
              <button type="button" onClick={() => setAsk(true)} className={`${btn} h-10 border border-[#D1D5DB] bg-white px-4 text-[14px] text-[#111827]`}>
                {t.archive}
              </button>
            )}
          </div>
        )}
      </section>

      {ask ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(17,24,39,0.45)] p-4" onClick={(e) => (e.stopPropagation(), setAsk(false))}>
          <section role="alertdialog" aria-modal="true" aria-label={t.archTitle} onClick={(e) => e.stopPropagation()} className="flex w-full max-w-[460px] flex-col rounded-2xl bg-white shadow-[0_20px_50px_rgba(0,0,0,0.25)]">
            <div className="flex items-start gap-3 border-b border-[#E5E7EB] px-5 py-4">
              <h2 className="m-0 flex-1 text-[18px] font-bold">{t.archTitle}</h2>
              <button type="button" onClick={() => setAsk(false)} aria-label={t.close} className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-[#4B5563]">
                <XIcon />
              </button>
            </div>
            <div className="flex flex-col gap-3 px-5 py-4 text-[14px] leading-[1.6]">
              <strong>{name}</strong>
              <p className="m-0 text-[#374151]">{fill(t.archBody, { x: removed })}</p>
            </div>
            <div className="flex gap-3 border-t border-[#E5E7EB] px-5 py-4">
              <button type="button" disabled={busy} onClick={() => run(onArchive)} className={`${btn} h-11 flex-1 bg-[#54821C] text-[15px] text-white`}>
                {t.archive}
              </button>
              <button type="button" onClick={() => setAsk(false)} className={secondary}>
                {t.cancel}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
