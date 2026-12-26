"use client";

// The broker Alerts page (Claude Design App_Alerts, v104): counts per level,
// Open and Fixed tabs, a level filter, one card per problem with its fix,
// and the Reconnect, Answer the request and Link the room dialogs. Every fix
// goes through a server action that checks the person's role again.

import { HOME_DICTS } from "@/lib/home-i18n";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { AlertCard, AlertsData } from "@/lib/alert-data";
import { ALERT_DICTS, type AlertLang } from "@/lib/alert-i18n";
import { fill, num } from "@/lib/alert-rules";
import { answerAlertRequest, checkAlertConnection, linkAlertRoom, markAlertDone, sendAlertAgain } from "@/app/actions/alerts";
import { Toast } from "@/components/ops/Overlay";
import { B, CheckCircle, ClockIcon, ErrorBox, ExternalIcon, LevelBadge, Modal, Spinner, Subject, Tile, WarnIcon } from "@/components/alerts/ui";
import { PauseBanner } from "@/components/broker/Paused";

type Level = "all" | "urgent" | "important" | "info";
type Dlg = { k: "reconnect"; a: AlertCard; state: "idle" | "busy" | "fail" } | { k: "request"; a: AlertCard; step: "ask" | "decline" } | { k: "link"; a: AlertCard; unit: string; err: string };
type Answer = { ok: boolean; toast?: string; still?: boolean; field?: string; data?: AlertsData; error?: string };

const card = "flex flex-col gap-2.5 rounded-xl border border-[#E5E7EB] bg-white p-4";

// Before go-live no platform is receiving anything, so "All good" must not
// say every platform is connected: it shows Home's not-live line instead.
export function AlertsApp({ lang, initial, openId, live = true }: { lang: AlertLang; initial: AlertsData; openId: string | null; live?: boolean }) {
  const t = ALERT_DICTS[lang];
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [tab, setTab] = useState<"open" | "fixed">("open");
  const [lv, setLv] = useState<Level>("all");
  const [dlg, setDlg] = useState<Dlg | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [focus, setFocus] = useState<string | null>(openId);

  const closeToast = useCallback(() => setToast(""), []);
  const closeDlg = useCallback(() => setDlg(null), []);

  // Signed out while the page was open: back to sign-in.
  const take = useCallback(
    (r: Answer) => {
      if (r.error === "signedOut") {
        router.push("/broker/login");
        return false;
      }
      if (r.data) setData(r.data);
      if (r.toast) setToast(r.toast);
      return r.ok;
    },
    [router],
  );

  // From a WhatsApp message, an email or Home: ?open=<alert> opens its fix.
  useEffect(() => {
    if (!openId) return;
    const a = initial.open.find((x) => x.id === openId);
    if (!a) return;
    document.getElementById(`alert-${a.id}`)?.scrollIntoView({ block: "center" });
    if (a.canFix) start(a, true);
    const tm = setTimeout(() => setFocus(null), 4000);
    return () => clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run(id: string, fn: () => Promise<Answer>) {
    setBusy(id);
    try {
      return take(await fn());
    } catch {
      setToast(t.tFailed);
      return false;
    } finally {
      setBusy(null);
    }
  }

  function start(a: AlertCard, fromLink = false) {
    if (a.action === "reconnect") return setDlg({ k: "reconnect", a, state: "idle" });
    if (a.action === "request") return setDlg({ k: "request", a, step: "ask" });
    if (a.action === "link") return setDlg({ k: "link", a, unit: "", err: "" });
    if (fromLink) return;
    if (a.action === "retry") return void run(a.id, () => sendAlertAgain(a.id));
    if (a.action === "external") return void window.open(a.href, "_blank", "noopener");
    if (a.action === "href") router.push(a.href);
  }

  const open = data.open.filter((a) => lv === "all" || a.level === lv);
  const levels: { k: Level; label: string }[] = [
    { k: "all", label: t.all },
    { k: "urgent", label: `${t.urgent} (${num(data.counts.urgent)})` },
    { k: "important", label: `${t.important} (${num(data.counts.important)})` },
    { k: "info", label: `${t.info} (${num(data.counts.info)})` },
  ];
  const lvLabel = { urgent: t.urgent, important: t.important, info: t.info } as Record<string, string>;

  return (
    <main className="flex w-full min-w-0 max-w-[1100px] flex-1 flex-col gap-[18px] px-4 py-4 min-[900px]:px-9 min-[900px]:pb-9 min-[900px]:pt-6">
      <PauseBanner />
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2.5">
        <div className="flex flex-[1_1_320px] flex-col gap-1.5">
          <h1 className="m-0 text-[28px] font-bold max-[899px]:hidden">{t.title}</h1>
          <p className="m-0 text-[15px] leading-[1.6] text-[#4B5563]">{t.intro}</p>
        </div>
        <a href="/broker/settings?tab=profile" className={B.sSecondary}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          {t.settingsLink}
        </a>
      </div>

      <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3 max-[899px]:grid-cols-3 max-[899px]:gap-2">
            {(
              [
                ["urgent", t.urgent, data.counts.urgent, "border-t-[#DC2626]", "text-[#B91C1C]"],
                ["important", t.important, data.counts.important, "border-t-[#F59E0B]", "text-[#92400E]"],
                ["info", t.info, data.counts.info, "border-t-[#3B82F6]", "text-[#1D4ED8]"],
              ] as const
            ).map(([k, label, n, top, color]) => (
              <div key={k} className={`flex flex-col gap-0.5 rounded-xl border border-t-[3px] border-[#E5E7EB] bg-white px-4 py-3.5 max-[899px]:px-3 ${top}`}>
                <span className="text-[13px] text-[#4B5563]">{label}</span>
                <span className={`text-[26px] font-extrabold max-[899px]:text-[22px] ${color}`}>{num(n)}</span>
              </div>
            ))}
          </div>

          <div role="tablist" aria-label={t.title} className="flex gap-[22px] border-b border-[#E5E7EB]">
            {(
              [
                ["open", fill(t.tabOpen, { n: num(data.open.length) })],
                ["fixed", t.tabFixed],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={`h-11 cursor-pointer whitespace-nowrap border-0 border-b-2 bg-transparent px-0.5 text-[15px] ${tab === k ? "border-b-[#54821C] font-bold text-[#111827]" : "border-b-transparent font-medium text-[#4B5563]"}`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "open" && (
            <>
              <div role="group" aria-label={t.levelGroup} className="flex flex-wrap gap-2">
                {levels.map((l) => (
                  <button
                    key={l.k}
                    type="button"
                    aria-pressed={lv === l.k}
                    onClick={() => setLv(l.k)}
                    className="h-9 cursor-pointer rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-[14px] font-medium text-[#111827] aria-pressed:border-[#54821C] aria-pressed:bg-[#EAF3DE] aria-pressed:font-semibold aria-pressed:text-[#27500A]"
                  >
                    {l.label}
                  </button>
                ))}
              </div>

              {data.open.length === 0 ? (
                <div className="flex flex-col items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-white px-6 py-10 text-center">
                  <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D]">
                    <CheckCircle size={26} />
                  </span>
                  <h2 className="m-0 text-[19px] font-bold">{t.allGoodTitle}</h2>
                  <p className="m-0 max-w-[460px] text-[15px] leading-[1.6] text-[#4B5563]">{live ? t.allGoodBody : HOME_DICTS[lang].notLive}</p>
                </div>
              ) : open.length === 0 ? (
                <div className="rounded-[10px] border border-dashed border-[#D1D5DB] p-6 text-center text-[14px] text-[#4B5563]">{t.noneAtLevel}</div>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-3 p-0">
                  {open.map((a) => (
                    <li
                      key={a.id}
                      id={`alert-${a.id}`}
                      className={`${card} border-s-4 ${a.level === "urgent" ? "border-s-[#DC2626]" : a.level === "important" ? "border-s-[#F59E0B]" : "border-s-[#3B82F6]"} ${focus === a.id ? "ring-2 ring-[#54821C]" : ""}`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <LevelBadge level={a.level} label={lvLabel[a.level]} />
                        <Tile ini={a.tile.ini} color={a.tile.color} />
                        <span className="text-[13px] font-semibold">{a.tile.name}</span>
                        <span className="text-[13px] text-[#6B7280]">
                          {a.property ? `· ${a.property} ` : ""}· {a.when}
                        </span>
                      </div>
                      <h3 className="m-0 text-[16px] font-bold">{a.t}</h3>
                      {a.d && <p className="m-0 text-[14px] leading-[1.6] text-[#374151]">{a.d}</p>}
                      {a.risk && (
                        <div className="flex items-start gap-2 text-[14px] font-semibold leading-[1.5] text-[#991B1B]">
                          <span className="flex pt-0.5">
                            <WarnIcon />
                          </span>
                          <span>{a.risk}</span>
                        </div>
                      )}
                      {a.reminded && (
                        <div className="flex items-center gap-2 rounded-lg bg-[#FFFBEB] px-2.5 py-2 text-[13px] text-[#92400E]">
                          <ClockIcon />
                          <span>{t.reminderSent}</span>
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        {a.canFix && a.action !== "none" && (
                          <button type="button" onClick={() => start(a)} disabled={busy === a.id} aria-busy={busy === a.id} aria-label={`${a.fix} · ${a.property || a.tile.name}`} className={B.sPrimary}>
                            {busy === a.id && a.action === "retry" ? (
                              <>
                                <Spinner />
                                {t.sending}
                              </>
                            ) : (
                              <>
                                {a.fix}
                                {a.action === "external" && <ExternalIcon size={14} />}
                              </>
                            )}
                          </button>
                        )}
                        {a.canDone && (
                          <button type="button" disabled={busy === a.id} onClick={() => run(a.id, () => markAlertDone(a.id))} aria-label={`${a.doneLbl} · ${a.t}`} className={B.sSecondary}>
                            {a.doneLbl}
                          </button>
                        )}
                        <span className="flex-[1_1_200px] text-[12px] text-[#6B7280]">{a.sent}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {tab === "fixed" && (
            <>
              {data.fixed.length === 0 ? (
                <div className="rounded-[10px] border border-dashed border-[#D1D5DB] p-6 text-center text-[14px] text-[#4B5563]">{t.noFixed}</div>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                  {data.fixed.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-[#E5E7EB] bg-white px-4 py-3.5">
                      <span className="flex text-[#15803D]">
                        <CheckCircle />
                      </span>
                      <span className="flex flex-[1_1_260px] flex-col gap-0.5">
                        <span className="text-[15px] font-semibold">{r.t}</span>
                        <span className="text-[13px] text-[#6B7280]">{[r.property, r.by].filter(Boolean).join(" · ")}</span>
                      </span>
                      <LevelBadge level={r.level} label={lvLabel[r.level] ?? r.level} />
                    </li>
                  ))}
                </ul>
              )}
              <p className="m-0 text-[13px] text-[#6B7280]">{t.keptDays}</p>
            </>
          )}
      </>

      {dlg?.k === "reconnect" && (
        <Modal
          title={fill(t.reconnectTitle, { p: dlg.a.tile.name })}
          closeLabel={t.close}
          onClose={closeDlg}
          footer={
            <>
              <button
                type="button"
                aria-busy={dlg.state === "busy"}
                disabled={dlg.state === "busy"}
                className={`${B.primary} flex-1`}
                onClick={async () => {
                  const a = dlg.a;
                  setDlg({ ...dlg, state: "busy" });
                  setBusy(a.id);
                  try {
                    const r = await checkAlertConnection(a.id);
                    if (r.ok) {
                      take(r);
                      setDlg(null);
                    } else if ("still" in r && r.still) {
                      if ("data" in r && r.data) setData(r.data);
                      setDlg({ k: "reconnect", a, state: "fail" });
                    } else {
                      take(r);
                      setDlg({ k: "reconnect", a, state: "idle" });
                    }
                  } catch {
                    setToast(t.tFailed);
                    setDlg({ k: "reconnect", a, state: "idle" });
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                {dlg.state === "busy" ? (
                  <>
                    <Spinner />
                    {t.checking}
                  </>
                ) : (
                  t.checkConnection
                )}
              </button>
              <button type="button" onClick={closeDlg} className={B.secondary}>
                {t.cancel}
              </button>
            </>
          }
        >
          <Subject top={[dlg.a.tile.name, dlg.a.property].filter(Boolean).join(" · ")} title={dlg.a.t} />
          <ol className="m-0 flex flex-col gap-2 ps-5 text-[14px] leading-[1.6]">
            {t.reconnectSteps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <a href="https://admin.booking.com" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#3B6D11]">
            <ExternalIcon />
            {t.openExtranet}
          </a>
          {dlg.state === "fail" && <ErrorBox>{t.stillOff}</ErrorBox>}
        </Modal>
      )}

      {dlg?.k === "request" && (
        <Modal
          title={dlg.a.alt ? t.changeTitle : t.requestTitle}
          closeLabel={t.close}
          onClose={closeDlg}
          width={540}
          footer={
            dlg.step === "ask" ? (
              <>
                <button
                  type="button"
                  disabled={busy === dlg.a.id}
                  className={`${B.primary} flex-1`}
                  onClick={async () => {
                    if (await run(dlg.a.id, () => answerAlertRequest(dlg.a.id, true))) setDlg(null);
                  }}
                >
                  {busy === dlg.a.id && <Spinner />}
                  {t.accept}
                </button>
                <button type="button" disabled={busy === dlg.a.id} onClick={() => setDlg({ ...dlg, step: "decline" })} className={B.secondary}>
                  {t.decline}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busy === dlg.a.id}
                  className={`${B.danger} flex-1`}
                  onClick={async () => {
                    if (await run(dlg.a.id, () => answerAlertRequest(dlg.a.id, false))) setDlg(null);
                  }}
                >
                  {busy === dlg.a.id && <Spinner />}
                  {t.yesDecline}
                </button>
                <button type="button" disabled={busy === dlg.a.id} onClick={() => setDlg({ ...dlg, step: "ask" })} className={B.secondary}>
                  {t.goBack}
                </button>
              </>
            )
          }
        >
          <Subject top={[dlg.a.tile.name, dlg.a.property].filter(Boolean).join(" · ")} title={dlg.a.t} />
          {dlg.a.d && <p className="m-0 text-[14px] leading-[1.6] text-[#374151]">{dlg.a.d}</p>}
          {dlg.step === "ask" ? (
            <p className="m-0 text-[13px] leading-[1.6] text-[#6B7280]">{dlg.a.alt ? t.changeHint : t.requestHint}</p>
          ) : (
            <div role="alert" className="rounded-[10px] border border-[#FCD34D] bg-[#FFFBEB] px-3.5 py-3 text-[14px] leading-[1.6] text-[#92400E]">
              {t.declineWarn}
            </div>
          )}
        </Modal>
      )}

      {dlg?.k === "link" && (
        <Modal
          title={t.linkTitle}
          closeLabel={t.close}
          onClose={closeDlg}
          width={540}
          footer={
            <>
              <button
                type="button"
                disabled={busy === dlg.a.id}
                className={`${B.primary} flex-1`}
                onClick={async () => {
                  if (!dlg.unit) return setDlg({ ...dlg, err: t.chooseUnit });
                  setBusy(dlg.a.id);
                  try {
                    const r = await linkAlertRoom(dlg.a.id, dlg.unit);
                    if ("field" in r && r.field) return setDlg({ ...dlg, err: r.field });
                    if (take(r)) setDlg(null);
                  } catch {
                    setToast(t.tFailed);
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                {busy === dlg.a.id && <Spinner />}
                {t.linkGo}
              </button>
              <button type="button" onClick={closeDlg} className={B.secondary}>
                {t.cancel}
              </button>
            </>
          }
        >
          <Subject top={[dlg.a.tile.name, dlg.a.property].filter(Boolean).join(" · ")} title={dlg.a.t} />
          <p className="m-0 text-[14px] leading-[1.6] text-[#374151]">{dlg.a.room ? fill(t.linkHint, { room: dlg.a.room, p: dlg.a.tile.name }) : t.linkHintNoRoom}</p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="alert-unit" className="text-[14px] font-semibold">
              {t.unit}
            </label>
            <select
              id="alert-unit"
              value={dlg.unit}
              aria-invalid={Boolean(dlg.err)}
              aria-describedby={dlg.err ? "alert-unit-err" : undefined}
              onChange={(e) => setDlg({ ...dlg, unit: e.target.value, err: "" })}
              className={`h-11 w-full rounded-lg bg-white px-3 text-[15px] text-[#111827] ${dlg.err ? "border-[1.5px] border-[#DC2626]" : "border border-[#D1D5DB]"}`}
            >
              <option value="">{t.choose}</option>
              {dlg.a.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {[dlg.a.property, u.name].filter(Boolean).join(" · ")}
                </option>
              ))}
            </select>
            {dlg.err && (
              <span id="alert-unit-err" role="alert" className="text-[13px] text-[#B91C1C]">
                {dlg.err}
              </span>
            )}
          </div>
        </Modal>
      )}

      {toast && (
        <Toast onClose={closeToast} closeLabel={t.close} place="content">
          {toast}
        </Toast>
      )}
    </main>
  );
}
