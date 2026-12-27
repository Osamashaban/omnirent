"use client";

// The broker Account settings page (Claude Design App_Account_Settings,
// v102 + v103): tabs for Team, Roles and access, Plan and billing and My
// profile; the member, role, ownership and close dialogs; and the toast.
// Every change goes through a server action that checks the person's role
// again, so a hidden button is never the only guard.

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Lang } from "@/lib/i18n";
import type { MemberView, RoleView, SettingsData } from "@/lib/team-data";
import type { AlertPrefs } from "@/lib/alert-rules";
import { AlertPrefsCard } from "@/components/alerts/PrefsCard";
import { TEAM_DICTS, fill, type TeamDict } from "@/lib/team-i18n";
import { AREAS, LEVELS, allAccess, closeConfirmed, type AccessMap } from "@/lib/team-rules";
import {
  askBillingCall,
  cancelTeamInvite,
  closeTeamAccount,
  deleteTeamRole,
  inviteTeamMember,
  reloadSettings,
  removeTeamMember,
  resendTeamInvite,
  saveMyProfile,
  saveTeamMember,
  saveTeamRole,
  sendMyPasswordLink,
  sendOwnershipCode,
  setTeamMemberActive,
  signOutMyOtherDevices,
  transferTeamOwnership,
} from "@/app/actions/team";
import { setLanguage } from "@/app/actions/auth";
import { Toast } from "@/components/ops/Overlay";
import { Close } from "@/components/broker/booking-icons";
import { NoAccessPanel } from "@/components/broker/NoAccessPanel";
import {
  BanIcon,
  Bin,
  Bubble,
  Building,
  Crown,
  DownloadIcon,
  EyeOff,
  InfoIcon,
  LockIcon,
  Pen,
  PhoneIcon,
  PlusIcon,
  Shield,
  SignOut,
  Swap,
  Team,
  UserPlus,
} from "@/components/broker/team-icons";
import { PauseBanner } from "@/components/broker/Paused";
import { askEmailChange, cancelMyEmailChange, resendEmailChangeLink } from "@/app/actions/email-change";
import { EMAIL_CHANGE_DICTS, checkForm, type FieldErrors } from "@/lib/email-change-rules";
import type { EmailChangeView } from "@/lib/email-change";

type Tab = "team" | "roles" | "billing" | "profile";
type Errors = Record<string, string>;
type ActionResult = { ok: boolean; toast?: string; error?: string; errors?: Errors; data?: SettingsData };

type MemberF = { id: string | null; name: string; mobile: string; email: string; roleId: string; mode: "all" | "some"; propertyIds: string[]; auto: boolean };
type RoleF = { id: string | null; name: string; access: AccessMap; seesMoney: boolean; seesContacts: boolean; count: number };
type Dlg =
  | { k: "member"; f: MemberF }
  | { k: "role"; f: RoleF }
  | { k: "cancel" | "deact" | "remove"; id: string; name: string }
  | { k: "delRole"; id: string; name: string; count: number }
  | { k: "transfer"; to: string; code: string; sent: boolean }
  | { k: "close"; conf: string };

// Buttons and fields as drawn in the design.
const btn =
  "inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg font-semibold no-underline disabled:cursor-not-allowed disabled:opacity-60";
const B = {
  primary: `${btn} h-11 px-4 text-[15px] bg-[#54821C] text-white border-0`,
  secondary: `${btn} h-11 px-4 text-[15px] bg-white text-[#111827] border border-[#D1D5DB]`,
  danger: `${btn} h-11 px-4 text-[15px] bg-white text-[#B91C1C] border border-[#FECACA]`,
  sSecondary: `${btn} h-9 px-3 text-[13px] bg-white text-[#111827] border border-[#D1D5DB]`,
  sDanger: `${btn} h-9 px-3 text-[13px] bg-white text-[#B91C1C] border border-[#FECACA]`,
};
const input = (bad?: boolean) =>
  `h-11 w-full rounded-lg bg-white px-3 text-[15px] text-[#111827] ${bad ? "border-[1.5px] border-[#DC2626]" : "border border-[#D1D5DB]"}`;
const card = "flex flex-col gap-4 rounded-xl border border-[#E5E7EB] bg-white p-4 min-[900px]:p-5";
const chip =
  "h-10 cursor-pointer rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-[14px] font-medium text-[#111827] aria-pressed:border-[#54821C] aria-pressed:bg-[#EAF3DE] aria-pressed:font-semibold aria-pressed:text-[#27500A]";
const badge = "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-[3px] text-[12px] font-bold";
const STATUS: Record<MemberView["status"], string> = {
  ACTIVE: "bg-[#DCFCE7] text-[#15803D]",
  INVITED: "bg-[#DBEAFE] text-[#1D4ED8]",
  DEACTIVATED: "bg-[#F3F4F6] text-[#4B5563]",
};

function Err({ text }: { text?: string }) {
  return text ? (
    <span role="alert" className="text-[13px] text-[#B91C1C]">
      {text}
    </span>
  ) : null;
}

function Hint({ children }: { children: React.ReactNode }) {
  return <span className="text-[13px] leading-[1.5] text-[#6B7280]">{children}</span>;
}

function Switch({ on, onClick, label, title, hint }: { on: boolean; onClick: () => void; label: string; title: string; hint: string }) {
  return (
    <div className="flex items-start gap-3.5 rounded-[10px] border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-3">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={onClick}
        className={`relative mt-0.5 h-6 w-11 flex-none cursor-pointer rounded-full border-0 p-0 ${on ? "bg-[#54821C]" : "bg-[#D1D5DB]"}`}
      >
        <span className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white transition-[inset-inline-start] ${on ? "start-[23px]" : "start-[3px]"}`} />
      </button>
      <div className="flex flex-col gap-0.5">
        <span className="text-[15px] font-semibold">{title}</span>
        <Hint>{hint}</Hint>
      </div>
    </div>
  );
}

// The design's dialog: a card near the top of the screen, with a footer whose
// first button fills the row.
function Dialog({ title, width, onClose, closeLabel, footer, children }: { title: string; width: number; onClose: () => void; closeLabel: string; footer: React.ReactNode; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-[rgba(17,24,39,0.45)] pt-4 min-[900px]:pt-[90px]" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        style={{ width }}
        className="mb-6 max-w-[calc(100%-24px)] overflow-hidden rounded-2xl bg-white shadow-[0_24px_60px_rgba(0,0,0,0.3)]"
      >
        <div className="flex items-start gap-3 border-b border-[#E5E7EB] px-5 py-[18px]">
          <h2 className="m-0 flex-1 text-[18px] font-bold leading-[1.4]">{title}</h2>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-[#4B5563]">
            <Close />
          </button>
        </div>
        <div className="flex flex-col gap-4 p-5">{children}</div>
        <div className="flex flex-wrap gap-2.5 border-t border-[#E5E7EB] px-5 py-4 [&>*:first-child:not(:only-child)]:flex-1">{footer}</div>
      </section>
    </div>
  );
}

export function SettingsApp({
  lang,
  initial,
  startTab,
  alertPrefs,
  waFrom,
  waPlan,
  emailChange,
}: {
  lang: Lang;
  initial: SettingsData;
  startTab: Tab;
  alertPrefs: AlertPrefs;
  waFrom: string;
  waPlan: boolean;
  emailChange: EmailChangeView;
}) {
  const t: TeamDict = TEAM_DICTS[lang];
  const router = useRouter();
  const path = usePathname();
  const [data, setData] = useState(initial);
  const [tab, setTab] = useState<Tab>(startTab);
  const [dlg, setDlg] = useState<Dlg | null>(null);
  const [errs, setErrs] = useState<Errors>({});
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [closed, setClosed] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [prof, setProf] = useState({ name: initial.me.name, mobile: initial.me.mobile });

  useEffect(() => setData(initial), [initial]);
  const closeDlg = useCallback(() => {
    setDlg(null);
    setErrs({});
  }, []);
  const clearToast = useCallback(() => setToast(""), []);

  // Runs a server action and shows its toast or its errors.
  async function run(call: () => Promise<ActionResult>, after?: () => void) {
    if (busy) return;
    setBusy(true);
    try {
      const r = await call();
      if (r.ok) {
        if (r.data) setData(r.data);
        setDlg(null);
        setErrs({});
        if (r.toast) setToast(r.toast);
        after?.();
        return;
      }
      if (r.error === "signedOut") return router.push("/broker/login");
      if (r.errors && Object.keys(r.errors).length) return setErrs(r.errors);
      const msg = r.error === "notAllowed" ? t.notAllowed : r.error && r.error !== "failed" ? r.error : t.failed;
      setErrs({ form: msg });
      if (!dlg) setToast(msg);
    } catch {
      setErrs({ form: t.failed });
      if (!dlg) setToast(t.failed);
    } finally {
      setBusy(false);
    }
  }

  async function retry() {
    try {
      const r = await reloadSettings();
      if (r.ok) {
        setData(r.data);
        setLoadFailed(false);
      }
    } catch {
      setLoadFailed(true);
    }
  }

  const tabs: { k: Tab; label: string; ok: boolean }[] = [
    { k: "team", label: t.tabTeam, ok: data.canTeam },
    { k: "roles", label: t.tabRoles, ok: data.canTeam },
    { k: "billing", label: t.tabBilling, ok: data.canBill },
    { k: "profile", label: t.tabProfile, ok: true },
  ];
  const tabOk = tabs.find((x) => x.k === tab)?.ok ?? false;

  const pickTab = (k: Tab) => {
    setTab(k);
    setDlg(null);
    router.replace(k === "team" ? path : `${path}?tab=${k}`, { scroll: false });
  };

  return (
    <main className="flex w-full min-w-0 max-w-[1100px] flex-1 flex-col gap-3.5 p-4 min-[900px]:gap-[18px] min-[900px]:px-9 min-[900px]:pb-9 min-[900px]:pt-6">
      <PauseBanner />
      <div className="flex flex-col gap-1.5">
        <h1 className="m-0 text-[22px] font-bold min-[900px]:text-[28px]">{t.title}</h1>
        <p className="m-0 text-[15px] leading-[1.6] text-[#4B5563]">{t.intro}</p>
      </div>

      {closed ? (
        <ClosedPanel t={t} link={data.whatsappLink} />
      ) : loadFailed ? (
        <div className="flex flex-col items-center gap-2.5 rounded-xl border border-dashed border-[#E5E7EB] bg-white px-6 py-11 text-center">
          <h2 className="m-0 text-[19px] font-bold">{t.loadErrorTitle}</h2>
          <p className="m-0 text-[15px] text-[#4B5563]">{t.loadErrorBody}</p>
          <button type="button" onClick={retry} className={B.secondary}>
            {t.tryAgain}
          </button>
        </div>
      ) : (
        <>
          <div role="tablist" aria-label={t.sections} className="flex gap-[22px] overflow-x-auto border-b border-[#E5E7EB]">
            {tabs.map((x) => (
              <button
                key={x.k}
                type="button"
                role="tab"
                aria-selected={tab === x.k}
                onClick={() => pickTab(x.k)}
                className={`flex h-11 flex-none cursor-pointer items-center gap-1.5 whitespace-nowrap border-0 border-b-2 bg-transparent px-0.5 text-[15px] ${
                  tab === x.k ? "border-[#54821C] font-bold text-[#111827]" : "border-transparent font-medium text-[#4B5563]"
                }`}
              >
                {x.label}
                {!x.ok && (
                  <span className="flex text-[#9CA3AF]">
                    <LockIcon size={14} />
                  </span>
                )}
              </button>
            ))}
          </div>

          {!tabOk && <NoAccessPanel title={t.noAccessTitle} text={fill(t.noAccess, { r: data.me.role, n: data.ownerName })} />}

          {tab === "team" && tabOk && (
            <TeamTab
              t={t}
              data={data}
              onInvite={() => {
                const manager = data.roles.find((r) => r.kind === "manager") ?? data.roles.find((r) => r.kind !== "owner");
                setErrs({});
                setDlg({ k: "member", f: { id: null, name: "", mobile: "", email: "", roleId: manager?.id ?? "", mode: "all", propertyIds: [], auto: true } });
              }}
              onEdit={(m) => {
                setErrs({});
                setDlg({
                  k: "member",
                  f: { id: m.id, name: m.name, mobile: m.mobileLocal, email: m.email, roleId: m.roleId, mode: m.allProperties ? "all" : "some", propertyIds: m.allProperties ? [] : m.propertyIds, auto: m.auto },
                });
              }}
              onResend={(m) => run(() => resendTeamInvite(m.id))}
              onReactivate={(m) => run(() => setTeamMemberActive(m.id, true))}
              onAsk={(k, m) => setDlg({ k, id: m.id, name: m.name })}
              onTransfer={() => {
                setErrs({});
                setDlg({ k: "transfer", to: data.admins[0]?.id ?? "", code: "", sent: false });
              }}
              onClose={() => {
                setErrs({});
                setDlg({ k: "close", conf: "" });
              }}
            />
          )}

          {tab === "roles" && tabOk && (
            <RolesTab
              t={t}
              data={data}
              onNew={() => {
                setErrs({});
                setDlg({ k: "role", f: { id: null, name: "", access: allAccess("none"), seesMoney: false, seesContacts: false, count: 0 } });
              }}
              onEdit={(r) => {
                setErrs({});
                setDlg({ k: "role", f: { id: r.id, name: r.name, access: { ...r.access }, seesMoney: r.seesMoney, seesContacts: r.seesContacts, count: r.count } });
              }}
              onDelete={(r) => {
                setErrs({});
                setDlg({ k: "delRole", id: r.id, name: r.name, count: r.count });
              }}
            />
          )}

          {tab === "billing" && tabOk && data.billing && (
            <>
              <section aria-labelledby="hbill" className={card}>
                <h2 id="hbill" className="m-0 text-[18px] font-bold">
                  {t.plan}
                </h2>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[10px] border border-[#C0DD97] bg-[#F7FBF2] p-4">
                  <div className="flex flex-[1_1_200px] flex-col gap-1">
                    <span className="text-[13px] font-semibold text-[#3B6D11]">{t.yourPlan}</span>
                    <span className="text-[22px] font-extrabold">{data.billing.plan || "–"}</span>
                    <span className="text-[14px] text-[#374151]">
                      {data.billing.units} · {data.billing.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {data.billing.whatsappLink && (
                      <a href={data.billing.whatsappLink} target="_blank" rel="noopener noreferrer" className={B.primary}>
                        <Bubble />
                        {t.renew}
                      </a>
                    )}
                    <button type="button" disabled={busy} onClick={() => run(() => askBillingCall())} className={B.secondary}>
                      <PhoneIcon />
                      {t.askCall}
                    </button>
                  </div>
                </div>
                <p className="m-0 text-[13px] leading-[1.6] text-[#6B7280]">{t.billingNote}</p>
              </section>
              <section aria-labelledby="hinc" className={card}>
                <h2 id="hinc" className="m-0 text-[18px] font-bold">
                  {t.incTitle}
                </h2>
                <ul className="m-0 p-0">
                  {data.billing.includes.map((m) => {
                    const color = m.state === "included" ? "text-[#15803D]" : m.state === "extra" ? "text-[#5B21B6]" : "text-[#6B7280]";
                    return (
                      <li key={m.id} className="flex list-none items-center gap-2.5 border-t border-[#F3F4F6] py-2.5">
                        <span className={`flex ${color}`}>{m.state === "soon" ? <IncClock /> : m.state === "off" ? <IncLock /> : <IncCheck />}</span>
                        <span className="flex-1 text-[14px] font-semibold">{m.name}</span>
                        <span className={`text-[13px] font-semibold ${color}`}>{m.text}</span>
                      </li>
                    );
                  })}
                </ul>
              </section>
              <section aria-labelledby="hrc" className={card}>
                <h2 id="hrc" className="m-0 text-[18px] font-bold">
                  {t.receipts}
                </h2>
                {data.billing.receipts.length === 0 ? (
                  <p className="m-0 text-[14px] text-[#6B7280]">{t.noReceipts}</p>
                ) : (
                  <ul className="m-0 p-0">
                    {data.billing.receipts.map((r) => (
                      <li key={r.id} className="flex list-none flex-wrap items-center gap-x-[18px] gap-y-1.5 border-t border-[#F3F4F6] py-3">
                        <span className="flex-[0_0_120px] text-[14px] font-semibold">{r.date}</span>
                        <span className="flex-[1_1_160px] text-[14px] text-[#374151]">{r.period}</span>
                        <span className="text-[15px] font-bold">{r.amount}</span>
                        <span className="text-[13px] text-[#6B7280]">
                          {r.method}
                          {r.ref && (
                            <>
                              {" · "}
                              <span dir="ltr">{r.ref}</span>
                            </>
                          )}
                        </span>
                        <a href={`/broker/receipt/${r.id}`} target="_blank" rel="noopener" aria-label={fill(t.aDl, { d: r.date })} className={B.sSecondary}>
                          <DownloadIcon />
                          PDF
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}

          {tab === "profile" && (
            <>
              <section aria-labelledby="hprof" className={card}>
                <h2 id="hprof" className="m-0 text-[18px] font-bold">
                  {t.profile}
                </h2>
                <div className="flex flex-wrap gap-4">
                  <div className="flex flex-[1_1_180px] flex-col gap-1.5">
                    <label htmlFor="pname" className="text-[14px] font-semibold">
                      {t.name}
                    </label>
                    <input id="pname" value={prof.name} onChange={(e) => setProf({ ...prof, name: e.target.value })} className={input(Boolean(errs.pname))} />
                    <Err text={errs.pname} />
                  </div>
                  <div className="flex flex-[1_1_180px] flex-col gap-1.5">
                    <label htmlFor="pmob" className="text-[14px] font-semibold">
                      {t.mobileWa}
                    </label>
                    <input id="pmob" inputMode="tel" dir="ltr" value={prof.mobile} onChange={(e) => setProf({ ...prof, mobile: e.target.value })} className={`${input(Boolean(errs.pmob))} text-start`} />
                    <Hint>{t.mobileWaHint}</Hint>
                    <Err text={errs.pmob} />
                  </div>
                </div>
                <SignInEmail lang={lang} email={data.me.email} initial={emailChange} closeLabel={t.close} onToast={setToast} />
                <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
                  <legend className="pb-2 text-[14px] font-semibold">{t.language}</legend>
                  <div className="flex gap-2">
                    {(["ar", "en"] as const).map((l) => (
                      <form key={l} action={setLanguage}>
                        <input type="hidden" name="lang" value={l} />
                        <input type="hidden" name="back" value="/broker/settings?tab=profile" />
                        <button type="submit" aria-pressed={lang === l} lang={l} className={chip}>
                          {l === "ar" ? "العربية" : "English"}
                        </button>
                      </form>
                    ))}
                  </div>
                </fieldset>
                {errs.form && !dlg && <Err text={errs.form} />}
                <div>
                  <button type="button" disabled={busy} onClick={() => run(() => saveMyProfile(prof))} className={B.primary}>
                    {t.save}
                  </button>
                </div>
              </section>
              <AlertPrefsCard lang={lang} initial={alertPrefs} waFrom={waFrom} waPlan={waPlan} onToast={setToast} onUpgrade={() => pickTab("billing")} />
              <section aria-labelledby="hsec" className={card}>
                <h2 id="hsec" className="m-0 flex items-center gap-2 text-[18px] font-bold">
                  <Shield />
                  {t.security}
                </h2>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={busy} onClick={() => run(() => sendMyPasswordLink())} className={B.secondary}>
                    <LockIcon size={18} />
                    {t.changePassword}
                  </button>
                  <button type="button" disabled={busy} onClick={() => run(() => signOutMyOtherDevices())} className={B.secondary}>
                    <SignOut />
                    {t.signOutOthers}
                  </button>
                </div>
              </section>
            </>
          )}
        </>
      )}

      {dlg?.k === "member" && (
        <MemberDialog
          t={t}
          data={data}
          f={dlg.f}
          errs={errs}
          busy={busy}
          setF={(f) => setDlg({ k: "member", f })}
          clearErr={(k) => setErrs((e) => ({ ...e, [k]: "", form: "" }))}
          onClose={closeDlg}
          onSave={() => {
            const { id, ...form } = dlg.f;
            run(() => (id ? saveTeamMember(id, form) : inviteTeamMember(form)));
          }}
        />
      )}

      {dlg?.k === "role" && (
        <RoleDialog
          t={t}
          f={dlg.f}
          errs={errs}
          busy={busy}
          setF={(f) => {
            setDlg({ k: "role", f });
            setErrs({});
          }}
          onClose={closeDlg}
          onSave={() => {
            const { id, count: _count, ...form } = dlg.f;
            void _count;
            run(() => saveTeamRole(id, form));
          }}
        />
      )}

      {(dlg?.k === "cancel" || dlg?.k === "deact" || dlg?.k === "remove") && (
        <Dialog
          title={fill(dlg.k === "cancel" ? t.cancelQ : dlg.k === "deact" ? t.deactQ : t.removeQ, { n: dlg.name })}
          width={460}
          onClose={closeDlg}
          closeLabel={t.close}
          footer={
            <>
              <button
                type="button"
                disabled={busy}
                className={B.danger}
                onClick={() => run(() => (dlg.k === "cancel" ? cancelTeamInvite(dlg.id) : dlg.k === "deact" ? setTeamMemberActive(dlg.id, false) : removeTeamMember(dlg.id)))}
              >
                {dlg.k === "cancel" ? t.cancelInvite : dlg.k === "deact" ? t.deactivate : t.remove}
              </button>
              <button type="button" onClick={closeDlg} className={B.secondary}>
                {t.cancel}
              </button>
            </>
          }
        >
          <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{dlg.k === "cancel" ? t.cancelBody : dlg.k === "deact" ? t.deactBody : t.removeBody}</p>
          <Err text={errs.form} />
        </Dialog>
      )}

      {dlg?.k === "delRole" && (
        <Dialog
          title={fill(t.delRoleQ, { r: dlg.name })}
          width={460}
          onClose={closeDlg}
          closeLabel={t.close}
          footer={
            <>
              {dlg.count === 0 && (
                <button type="button" disabled={busy} className={B.danger} onClick={() => run(() => deleteTeamRole(dlg.id))}>
                  {t.deleteRole}
                </button>
              )}
              <button type="button" onClick={closeDlg} className={B.secondary}>
                {t.cancel}
              </button>
            </>
          }
        >
          {dlg.count > 0 ? (
            <Note tone="amber">{fill(t.delRoleBlocked, { n: peopleText(t, dlg.count) })}</Note>
          ) : (
            <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{t.delRoleOk}</p>
          )}
          <Err text={errs.form} />
        </Dialog>
      )}

      {dlg?.k === "transfer" && (
        <Dialog
          title={t.transferTitle}
          width={520}
          onClose={closeDlg}
          closeLabel={t.close}
          footer={
            <>
              {dlg.sent && (
                <button type="button" disabled={busy} className={B.danger} onClick={() => run(() => transferTeamOwnership(dlg.to, dlg.code.trim()))}>
                  {t.transferTitle}
                </button>
              )}
              <button type="button" onClick={closeDlg} className={B.secondary}>
                {t.cancel}
              </button>
            </>
          }
        >
          {data.admins.length === 0 ? (
            <Note tone="amber">{t.noAdmins}</Note>
          ) : (
            <>
              <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{t.transferIntro}</p>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="tto" className="text-[14px] font-semibold">
                  {t.newOwner}
                </label>
                <select id="tto" value={dlg.to} onChange={(e) => setDlg({ ...dlg, to: e.target.value })} className={input(Boolean(errs.to))}>
                  {data.admins.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                <Err text={errs.to} />
              </div>
              {!dlg.sent ? (
                <button
                  type="button"
                  disabled={busy}
                  className={`${B.secondary} self-start`}
                  onClick={async () => {
                    if (busy) return;
                    setBusy(true);
                    try {
                      const r = await sendOwnershipCode();
                      if (r.ok) {
                        setDlg({ ...dlg, sent: true });
                        setErrs({});
                        setToast(r.toast);
                      } else if (r.error === "signedOut") router.push("/broker/login");
                      else setErrs({ form: r.error === "notAllowed" ? t.notAllowed : r.error === "failed" ? t.failed : r.error });
                    } catch {
                      setErrs({ form: t.failed });
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <Bubble />
                  {t.sendCode}
                </button>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="tcode" className="text-[14px] font-semibold">
                    {t.code}
                  </label>
                  <input
                    id="tcode"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    dir="ltr"
                    maxLength={6}
                    value={dlg.code}
                    onChange={(e) => {
                      setDlg({ ...dlg, code: e.target.value.replace(/\D/g, "") });
                      setErrs({});
                    }}
                    className={`${input(Boolean(errs.code))} max-w-[200px] text-start tracking-[4px]`}
                  />
                  <Err text={errs.code} />
                </div>
              )}
            </>
          )}
          <Err text={errs.form} />
        </Dialog>
      )}

      {dlg?.k === "close" && (
        <Dialog
          title={t.closeTitle}
          width={520}
          onClose={closeDlg}
          closeLabel={t.close}
          footer={
            <>
              <button
                type="button"
                disabled={busy || !closeConfirmed(dlg.conf ?? "")}
                className={B.danger}
                onClick={() =>
                  run(
                    () => closeTeamAccount(dlg.conf),
                    () => setClosed(true),
                  )
                }
              >
                {t.closeNow}
              </button>
              <button type="button" onClick={closeDlg} className={B.secondary}>
                {t.cancel}
              </button>
            </>
          }
        >
          <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{t.closeWhat}</p>
          <ul className="m-0 ps-5 text-[14px] leading-[1.8] text-[#374151]">
            <li>{t.closeLi1}</li>
            <li>{t.closeLi2}</li>
            <li>{t.closeLi3}</li>
            <li>{t.closeLi4}</li>
          </ul>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="cconf" className="text-[14px] font-semibold">
              {t.closeType}
            </label>
            <input
              id="cconf"
              dir="ltr"
              value={dlg.conf}
              onChange={(e) => {
                setDlg({ ...dlg, conf: e.target.value });
                setErrs({});
              }}
              className={`${input(Boolean(errs.conf))} text-start`}
            />
            <Err text={errs.conf} />
          </div>
          <Err text={errs.form} />
        </Dialog>
      )}

      {toast && (
        <Toast key={toast} onClose={clearToast} closeLabel={t.close} place="content">
          {toast}
        </Toast>
      )}
    </main>
  );
}

function peopleText(t: TeamDict, n: number): string {
  return n === 0 ? t.people[0] : n === 1 ? t.people[1] : n === 2 ? t.people[2] : fill(t.people.n, { n });
}

function Note({ tone, children }: { tone: "amber" | "grey"; children: React.ReactNode }) {
  const cls = tone === "amber" ? "border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]" : "border-[#E5E7EB] bg-[#F9FAFB] text-[#374151]";
  return (
    <div role="note" className={`flex gap-2.5 rounded-[10px] border px-3.5 py-3 text-[14px] leading-[1.6] ${cls}`}>
      <span className="flex pt-0.5">{tone === "amber" ? <InfoIcon /> : <Crown size={18} />}</span>
      <span>{children}</span>
    </div>
  );
}

function ClosedPanel({ t, link }: { t: TeamDict; link: string }) {
  return (
    <div role="status" className="flex flex-col items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-white px-6 py-11 text-center">
      <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#F3F4F6] text-[#374151]">
        <LockIcon size={24} />
      </span>
      <h2 className="m-0 text-[19px] font-bold">{t.closedTitle}</h2>
      <p className="m-0 max-w-[480px] text-[15px] leading-[1.6] text-[#4B5563]">{t.closedBody}</p>
      {link && (
        <a href={link} target="_blank" rel="noopener noreferrer" className={B.primary}>
          <Bubble />
          {t.messageUs}
        </a>
      )}
    </div>
  );
}

function TeamTab({
  t,
  data,
  onInvite,
  onEdit,
  onResend,
  onReactivate,
  onAsk,
  onTransfer,
  onClose,
}: {
  t: TeamDict;
  data: SettingsData;
  onInvite: () => void;
  onEdit: (m: MemberView) => void;
  onResend: (m: MemberView) => void;
  onReactivate: (m: MemberView) => void;
  onAsk: (k: "cancel" | "deact" | "remove", m: MemberView) => void;
  onTransfer: () => void;
  onClose: () => void;
}) {
  const solo = data.members.length <= 1;
  return (
    <>
      <section aria-labelledby="hteam" className={card}>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex flex-[1_1_200px] flex-col gap-0.5">
            <h2 id="hteam" className="m-0 text-[18px] font-bold">
              {t.team}
            </h2>
            <span className="text-[13px] text-[#6B7280]">{fill(t.teamSum, { a: data.activeCount, i: data.invitedCount })}</span>
          </div>
          {data.editTeam && (
            <button type="button" onClick={onInvite} className={B.primary}>
              <UserPlus />
              {t.invite}
            </button>
          )}
        </div>
        {solo && (
          <div className="flex flex-col items-center gap-2 rounded-[10px] border border-dashed border-[#D1D5DB] px-4 py-7 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EAF3DE] text-[#27500A]">
              <Team />
            </span>
            <span className="text-[16px] font-bold">{t.soloTitle}</span>
            <span className="max-w-[440px] text-[14px] leading-[1.6] text-[#4B5563]">{t.soloBody}</span>
          </div>
        )}
        <ul className="m-0 p-0">
          {data.members.map((m) => {
            const canEdit = data.editTeam && !m.isOwner && !m.isSelf;
            return (
              <li key={m.id} className="flex list-none flex-wrap items-start gap-x-4 gap-y-3 border-t border-[#F3F4F6] py-4">
                <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-[#EAF3DE] text-[14px] font-bold text-[#27500A]">
                  {m.ini}
                </span>
                <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[16px] font-bold">{m.name}</span>
                    {m.isOwner ? (
                      <span className={`${badge} bg-[#FEF3C7] text-[#92400E]`}>
                        <Crown />
                        {t.owner}
                      </span>
                    ) : (
                      <span className={`${badge} bg-[#F3F4F6] text-[#374151]`}>{m.role}</span>
                    )}
                    <span className={`${badge} ${STATUS[m.status]}`}>{m.status === "ACTIVE" ? t.active : m.status === "INVITED" ? t.invited : t.deactivated}</span>
                    {m.noPrices && (
                      <span className={`${badge} bg-[#FFF7ED] text-[#9A3412]`}>
                        <EyeOff />
                        {t.noPrices}
                      </span>
                    )}
                  </div>
                  <span dir="ltr" className="self-start text-start text-[14px] text-[#374151]">
                    {[m.mobile, m.email].filter(Boolean).join(" · ")}
                  </span>
                  <span className="flex items-center gap-1.5 text-[13px] text-[#4B5563]">
                    <Building />
                    {m.props}
                  </span>
                  <span className="text-[12px] text-[#6B7280]">{m.line}</span>
                </div>
                {canEdit && (
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => onEdit(m)} aria-label={fill(t.aEdit, { n: m.name })} className={B.sSecondary}>
                      <Pen />
                      {t.editAccess}
                    </button>
                    {m.status === "INVITED" && (
                      <>
                        <button type="button" onClick={() => onResend(m)} aria-label={fill(t.aResend, { n: m.name })} className={B.sSecondary}>
                          {t.resend}
                        </button>
                        <button type="button" onClick={() => onAsk("cancel", m)} aria-label={fill(t.aCancel, { n: m.name })} className={B.sDanger}>
                          {t.cancelInvite}
                        </button>
                      </>
                    )}
                    {m.status === "ACTIVE" && (
                      <button type="button" onClick={() => onAsk("deact", m)} aria-label={fill(t.aOff, { n: m.name })} className={B.sDanger}>
                        <BanIcon />
                        {t.deactivate}
                      </button>
                    )}
                    {m.status === "DEACTIVATED" && (
                      <>
                        <button type="button" onClick={() => onReactivate(m)} aria-label={fill(t.aOn, { n: m.name })} className={B.sSecondary}>
                          {t.reactivate}
                        </button>
                        <button type="button" onClick={() => onAsk("remove", m)} aria-label={fill(t.aRemove, { n: m.name })} className={B.sDanger}>
                          <Bin />
                          {t.remove}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {data.me.isOwner ? (
        <section aria-labelledby="hown" className={card}>
          <h2 id="hown" className="m-0 flex items-center gap-2 text-[18px] font-bold">
            <Crown size={20} />
            {t.ownership}
          </h2>
          <div className="flex flex-wrap items-center gap-3 rounded-[10px] border border-[#E5E7EB] p-3.5">
            <div className="flex flex-[1_1_260px] flex-col gap-0.5">
              <span className="text-[15px] font-semibold">{t.transferTitle}</span>
              <span className="text-[13px] leading-[1.5] text-[#6B7280]">{t.transferBody}</span>
            </div>
            <button type="button" onClick={onTransfer} className={B.secondary}>
              <Swap />
              {t.transferTitle}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-3 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] p-3.5">
            <div className="flex flex-[1_1_260px] flex-col gap-0.5">
              <span className="text-[15px] font-semibold text-[#991B1B]">{t.closeTitle}</span>
              <span className="text-[13px] leading-[1.5] text-[#7F1D1D]">{t.closeBody}</span>
            </div>
            <button type="button" onClick={onClose} className={B.danger}>
              {t.closeTitle}
            </button>
          </div>
        </section>
      ) : (
        <Note tone="grey">{fill(t.ownerNote, { n: data.ownerName })}</Note>
      )}

      {data.log.length > 0 && (
        <section aria-labelledby="hlog" className={card}>
          <h2 id="hlog" className="m-0 text-[18px] font-bold">
            {t.recent}
          </h2>
          <ol className="m-0 p-0">
            {data.log.map((l, i) => (
              <li key={i} className="flex list-none flex-wrap gap-x-4 gap-y-1 border-t border-[#F3F4F6] py-2.5">
                <span className="flex-[0_0_110px] text-[13px] text-[#6B7280]">{l.when}</span>
                <span className="flex-[0_0_120px] text-[14px] font-semibold">{l.who}</span>
                <span className="flex-[1_1_240px] text-[14px] leading-[1.5]">{l.text}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}

function RolesTab({ t, data, onNew, onEdit, onDelete }: { t: TeamDict; data: SettingsData; onNew: () => void; onEdit: (r: RoleView) => void; onDelete: (r: RoleView) => void }) {
  return (
    <section aria-labelledby="hroles" className={card}>
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex flex-[1_1_240px] flex-col gap-0.5">
          <h2 id="hroles" className="m-0 text-[18px] font-bold">
            {t.roles}
          </h2>
          <span className="text-[13px] leading-[1.5] text-[#6B7280]">{t.rolesHint}</span>
        </div>
        {data.editTeam && (
          <button type="button" onClick={onNew} className={B.primary}>
            <PlusIcon />
            {t.newRole}
          </button>
        )}
      </div>
      <ul className="m-0 flex flex-col gap-2.5 p-0">
        {data.roles.map((r) => (
          <li key={r.id} className="flex list-none flex-col gap-2.5 rounded-[10px] border border-[#E5E7EB] p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[16px] font-bold">{r.name}</span>
              {r.fixed && (
                <span className={`${badge} bg-[#F3F4F6] text-[#374151]`}>
                  <LockIcon />
                  {t.fixed}
                </span>
              )}
              <span className="text-[13px] text-[#6B7280]">{r.countText}</span>
              <span className="flex-1" />
              {data.editTeam && !r.fixed && (
                <button type="button" onClick={() => onEdit(r)} aria-label={fill(t.aEditRole, { r: r.name })} className={B.sSecondary}>
                  <Pen />
                  {t.edit}
                </button>
              )}
              {data.editTeam && r.kind === "custom" && (
                <button type="button" onClick={() => onDelete(r)} aria-label={fill(t.aDelRole, { r: r.name })} className={B.sDanger}>
                  <Bin />
                  {t.delete}
                </button>
              )}
            </div>
            {r.desc && <span className="text-[14px] leading-[1.5] text-[#4B5563]">{r.desc}</span>}
            <div className="flex flex-wrap gap-1.5">
              {r.chips.map((c) => (
                <span key={c} className="rounded-full bg-[#EAF3DE] px-2.5 py-1 text-[12px] font-semibold text-[#27500A]">
                  {c}
                </span>
              ))}
            </div>
            <span className={`flex items-center gap-1.5 text-[13px] font-semibold ${r.seesMoney ? "text-[#15803D]" : "text-[#92400E]"}`}>{r.seesMoney ? t.seesMoney : t.noMoney}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function MemberDialog({
  t,
  data,
  f,
  errs,
  busy,
  setF,
  clearErr,
  onClose,
  onSave,
}: {
  t: TeamDict;
  data: SettingsData;
  f: MemberF;
  errs: Errors;
  busy: boolean;
  setF: (f: MemberF) => void;
  clearErr: (k: string) => void;
  onClose: () => void;
  onSave: () => void;
}) {
  const isNew = !f.id;
  const roleOpts = data.roles.filter((r) => r.kind !== "owner");
  const role = data.roles.find((r) => r.id === f.roleId);
  const hint = role ? role.desc || role.chips.map((c) => c.split(" · ")[0]).join(t.areas.home === "Home" ? ", " : "، ") : "";
  const set = (k: keyof MemberF, v: MemberF[keyof MemberF], errKey: string) => {
    setF({ ...f, [k]: v });
    clearErr(errKey);
  };
  return (
    <Dialog
      title={isNew ? t.inviteTitle : fill(t.accessTitle, { n: f.name })}
      width={600}
      onClose={onClose}
      closeLabel={t.close}
      footer={
        <>
          <button type="button" disabled={busy} onClick={onSave} className={B.primary}>
            {isNew ? t.sendInvite : t.save}
          </button>
          <button type="button" onClick={onClose} className={B.secondary}>
            {t.cancel}
          </button>
        </>
      }
    >
      <div className="flex flex-wrap gap-3.5">
        <div className="flex flex-[1_1_180px] flex-col gap-1.5">
          <label htmlFor="mname" className="text-[14px] font-semibold">
            {t.name}
          </label>
          <input id="mname" value={f.name} onChange={(e) => set("name", e.target.value, "name")} className={input(Boolean(errs.name))} />
          <Err text={errs.name} />
        </div>
        <div className="flex flex-[1_1_180px] flex-col gap-1.5">
          <label htmlFor="mmob" className="text-[14px] font-semibold">
            {t.mobileOptional}
          </label>
          <div dir="ltr" className="flex items-center gap-2">
            <span className="text-[15px] text-[#4B5563]">+20</span>
            <input id="mmob" inputMode="tel" value={f.mobile} onChange={(e) => set("mobile", e.target.value, "mob")} className={`${input(Boolean(errs.mob))} text-start`} />
          </div>
          <Hint>{t.mobileHint}</Hint>
          <Err text={errs.mob} />
        </div>
      </div>
      {isNew ? (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="memail" className="text-[14px] font-semibold">
            {t.emailSignIn}
          </label>
          <input id="memail" inputMode="email" dir="ltr" value={f.email} onChange={(e) => set("email", e.target.value, "email")} className={`${input(Boolean(errs.email))} text-start`} />
          <Hint>{t.emailHint}</Hint>
          <Err text={errs.email} />
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <span className="text-[14px] font-semibold">{t.emailSignIn}</span>
          <span dir="ltr" className="text-start text-[15px]">
            {f.email}
          </span>
          <Hint>{t.emailOnlyThem}</Hint>
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="mrole" className="text-[14px] font-semibold">
          {t.role}
        </label>
        <select id="mrole" value={f.roleId} onChange={(e) => set("roleId", e.target.value, "role")} className={input(Boolean(errs.role))}>
          {roleOpts.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <Hint>{hint}</Hint>
        <Err text={errs.role} />
      </div>
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="pb-2 text-[14px] font-semibold">{t.properties}</legend>
        <div className="flex flex-wrap gap-2">
          {(["all", "some"] as const).map((m) => (
            <button key={m} type="button" aria-pressed={f.mode === m} onClick={() => set("mode", m, "sel")} className={chip}>
              {m === "all" ? t.allMode : t.someMode}
            </button>
          ))}
        </div>
        {f.mode === "some" && (
          <>
            {data.properties.length === 0 ? (
              <Hint>{t.noPropertiesYet}</Hint>
            ) : (
              <div className="flex flex-wrap gap-2 pt-1">
                {data.properties.map((p) => {
                  const on = f.propertyIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => set("propertyIds", on ? f.propertyIds.filter((x) => x !== p.id) : [...f.propertyIds, p.id], "sel")}
                      className={chip}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            )}
            <Err text={errs.sel} />
          </>
        )}
      </fieldset>
      {f.mode === "some" && <Switch on={f.auto} onClick={() => setF({ ...f, auto: !f.auto })} label={t.autoAdd} title={t.autoAdd} hint={t.autoAddHint} />}
      <Err text={errs.form} />
    </Dialog>
  );
}

function RoleDialog({ t, f, errs, busy, setF, onClose, onSave }: { t: TeamDict; f: RoleF; errs: Errors; busy: boolean; setF: (f: RoleF) => void; onClose: () => void; onSave: () => void }) {
  return (
    <Dialog
      title={f.id ? fill(t.editRoleTitle, { r: f.name }) : t.newRoleTitle}
      width={620}
      onClose={onClose}
      closeLabel={t.close}
      footer={
        <>
          <button type="button" disabled={busy} onClick={onSave} className={B.primary}>
            {t.saveRole}
          </button>
          <button type="button" onClick={onClose} className={B.secondary}>
            {t.cancel}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor="rname" className="text-[14px] font-semibold">
          {t.roleName}
        </label>
        <input id="rname" value={f.name} maxLength={60} onChange={(e) => setF({ ...f, name: e.target.value })} className={input(Boolean(errs.name))} />
        <Err text={errs.name} />
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-[14px] font-semibold">{t.areaAccess}</span>
        <span className="text-[13px] text-[#6B7280]">{t.areaAccessHint}</span>
      </div>
      <div className="flex flex-col overflow-hidden rounded-[10px] border border-[#E5E7EB]">
        {AREAS.map((a, i) => (
          <div key={a} role="radiogroup" aria-label={t.areas[a]} className={`flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 ${i ? "border-t border-[#F3F4F6]" : ""}`}>
            <span className="flex-[1_1_160px] text-[14px] font-semibold">{t.areas[a]}</span>
            <div className="flex gap-1.5">
              {LEVELS.map((l) => (
                <button
                  key={l}
                  type="button"
                  role="radio"
                  aria-checked={f.access[a] === l}
                  onClick={() => setF({ ...f, access: { ...f.access, [a]: l } })}
                  className="h-9 min-w-16 cursor-pointer rounded-lg border border-[#D1D5DB] bg-white px-2.5 text-[13px] font-medium text-[#374151] aria-checked:border-[#54821C] aria-checked:bg-[#EAF3DE] aria-checked:font-bold aria-checked:text-[#27500A]"
                >
                  {t.levels[l]}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <Err text={errs.p} />
      <Switch on={f.seesMoney} onClick={() => setF({ ...f, seesMoney: !f.seesMoney })} label={t.seesMoney} title={t.seesMoney} hint={t.seesMoneyHint} />
      <Switch on={f.seesContacts} onClick={() => setF({ ...f, seesContacts: !f.seesContacts })} label={t.seesContacts} title={t.seesContacts} hint={t.seesContactsHint} />
      {f.id && <div role="note" className="rounded-lg bg-[#EFF6FF] px-3 py-2.5 text-[14px] text-[#1E3A8A]">{fill(t.roleUsers, { n: peopleText(t, f.count) })}</div>}
      <Err text={errs.form} />
    </Dialog>
  );
}

const incSvg = (children: React.ReactNode) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
    {children}
  </svg>
);
const IncCheck = () => incSvg(<path d="M20 6 9 17l-5-5" />);
const IncClock = () =>
  incSvg(
    <>
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </>,
  );
const IncLock = () =>
  incSvg(
    <>
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </>,
  );

// My profile › Sign-in email (Claude Design ProfileEmail, v108): the current
// email with "Change email", the waiting box while the link is out (resend,
// cancel), the confirmed note, and the two dialogs.
function SignInEmail({ lang, email, initial, closeLabel, onToast }: { lang: Lang; email: string; initial: EmailChangeView; closeLabel: string; onToast: (s: string) => void }) {
  const t = EMAIL_CHANGE_DICTS[lang];
  const [view, setView] = useState(initial);
  useEffect(() => setView(initial), [initial]);
  const [dlg, setDlg] = useState<"change" | "cancel" | null>(null);
  const [pw, setPw] = useState("");
  const [to, setTo] = useState("");
  const [errs, setErrs] = useState<FieldErrors>({});
  const [resendErr, setResendErr] = useState("");
  const [busy, setBusy] = useState(false);

  const close = () => {
    setDlg(null);
    setErrs({});
    setPw("");
  };
  async function go(call: () => ReturnType<typeof askEmailChange>, onFail: (e: FieldErrors) => void) {
    if (busy) return;
    setBusy(true);
    try {
      const r = await call();
      if (r.ok) {
        setView(r.view);
        onToast(r.toast);
        setResendErr("");
        close();
        setTo("");
      } else if (r.signedOut) window.location.reload();
      else onFail(r.errors);
    } catch {
      onFail({ form: t.errSend });
    } finally {
      setBusy(false);
    }
  }
  const bold = (s: string) => (
    <strong dir="ltr" className="inline-block [unicode-bidi:isolate]">
      {s}
    </strong>
  );
  const parts = (text: string, vals: Record<string, React.ReactNode>) =>
    text.split(/(\{\w+\})/).map((x, i) => {
      const k = x.match(/^\{(\w+)\}$/)?.[1];
      return <span key={i}>{k && k in vals ? vals[k] : x}</span>;
    });

  return (
    <div className="flex flex-col gap-3 border-t border-[#F3F4F6] pt-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
        <div className="flex-[1_1_200px]">
          <div className="text-[13px] text-[#6B7280]">{t.signInEmail}</div>
          <div className="mt-0.5 text-[15px] font-semibold">
            <span dir="ltr" className="inline-block [unicode-bidi:isolate]">
              {email}
            </span>
          </div>
        </div>
        {!view.pending && (
          <button type="button" onClick={() => setDlg("change")} className={B.secondary}>
            {t.change}
          </button>
        )}
      </div>
      {view.pending && (
        <div role="status" className="flex flex-col gap-2.5 rounded-[10px] border border-[#FCD34D] bg-[#FFFBEB] px-4 py-3.5 text-[#78350F]">
          <div className="text-[14px] leading-[1.7]">
            <strong>{t.pendingTitle}</strong>
            <br />
            {parts(t.pendingBody, { n: bold(view.pending), c: <span dir="ltr" className="inline-block [unicode-bidi:isolate]">{email}</span> })}
          </div>
          <Err text={resendErr} />
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => go(() => resendEmailChangeLink(), (e) => setResendErr(e.form ?? t.errSend))} className={B.secondary}>
              {t.resend}
            </button>
            <button type="button" onClick={() => setDlg("cancel")} className={`${btn} h-11 border-0 bg-transparent px-4 text-[15px] text-[#B91C1C]`}>
              {t.cancelChange}
            </button>
          </div>
        </div>
      )}
      {view.confirmed && (
        <div role="status" className="rounded-[10px] border border-[#86EFAC] bg-[#F0FDF4] px-4 py-3.5 text-[14px] leading-[1.7] text-[#14532D]">
          {parts(t.confirmedNote, { c: bold(email) })}
        </div>
      )}

      {dlg === "change" && (
        <Dialog
          title={t.dlgTitle}
          width={480}
          onClose={close}
          closeLabel={closeLabel}
          footer={
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  // The form's own checks show at once; the server checks again.
                  const local = checkForm({ password: pw, email: to }, email, lang);
                  if (local.pw || local.em) return setErrs(local);
                  go(() => askEmailChange({ password: pw, email: to }), setErrs);
                }}
                className={B.primary}
              >
                {t.send}
              </button>
              <button type="button" onClick={close} className={B.secondary}>
                {t.cancel}
              </button>
            </>
          }
        >
          <p className="m-0 text-[14px] leading-[1.7] text-[#374151]">{t.dlgBody}</p>
          {errs.form && (
            <div role="alert" className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-3 text-[14px] leading-[1.6] text-[#991B1B]">
              {errs.form}
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="ecpw" className="text-[14px] font-semibold">
              {t.currentPw}
            </label>
            <input
              id="ecpw"
              type="password"
              autoComplete="current-password"
              value={pw}
              onChange={(e) => {
                setPw(e.target.value);
                setErrs((x) => ({ ...x, pw: "" }));
              }}
              className={input(Boolean(errs.pw))}
            />
            <Err text={errs.pw} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="ecem" className="text-[14px] font-semibold">
              {t.newEmail}
            </label>
            <input
              id="ecem"
              type="email"
              dir="ltr"
              autoComplete="email"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setErrs((x) => ({ ...x, em: "" }));
              }}
              className={`${input(Boolean(errs.em))} text-start`}
            />
            <Err text={errs.em} />
          </div>
        </Dialog>
      )}
      {dlg === "cancel" && (
        <Dialog
          title={t.cancelTitle}
          width={440}
          onClose={close}
          closeLabel={closeLabel}
          footer={
            <>
              <button type="button" disabled={busy} onClick={() => go(() => cancelMyEmailChange(), () => onToast(t.errSend))} className={B.danger}>
                {t.cancelChange}
              </button>
              <button type="button" onClick={close} className={B.secondary}>
                {t.back}
              </button>
            </>
          }
        >
          <p className="m-0 text-[14px] leading-[1.7] text-[#374151]">{t.cancelBody}</p>
        </Dialog>
      )}
    </div>
  );
}
