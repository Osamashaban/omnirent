"use client";

// Ops › Settings › Trial and plans (Claude Design Ops_Trial_Plans, v97): the
// free trial, plans, features and WhatsApp contact the landing page, sign-up
// and the broker Home read, and their change history. Changes are kept on the
// page until "Save changes"; anything public is confirmed first.

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { TRIAL_PLANS_DICTS, type TrialPlansDict, type TrialPlansLang } from "@/lib/trial-plans-i18n";
import {
  COUNTRY_CODES,
  MAX_REMINDERS,
  changes,
  checkFeature,
  checkPlan,
  checkReminder,
  egp,
  errorTab,
  fill,
  fits,
  hideBlock,
  historyDate,
  newId,
  num,
  validate,
  whatsappLinkFor,
  type FeatureErrors,
  type FeatureForm,
  type FormErrors,
  type PlanErrors,
  type PlanForm,
  type TrialPlansForm,
} from "@/lib/trial-plans-rules";
import { saveTrialPlansAction, type TrialPlansPage } from "@/app/actions/trial-plans";

type Tab = "trial" | "plans" | "features" | "contact" | "history";
type DialogState =
  | null
  | { kind: "plan"; f: PlanForm; isNew: boolean; before: PlanForm | null; e: PlanErrors }
  | { kind: "feat"; f: FeatureForm; isNew: boolean; e: FeatureErrors }
  | { kind: "delfeat"; id: string; name: string; n: number }
  | { kind: "confirm" };

const font = "[font-family:inherit]";
const btn = `inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg font-semibold ${font} disabled:cursor-not-allowed disabled:opacity-60`;
const primary = `${btn} h-11 border-0 bg-[#639922] px-4 text-[15px] text-white`;
const secondary = `${btn} h-11 border border-[#D1D5DB] bg-white px-4 text-[15px] text-[#111827]`;
const smallPrimary = `${btn} h-9 border-0 bg-[#639922] px-3 text-[13px] text-white`;
const smallSecondary = `${btn} h-9 border border-[#D1D5DB] bg-white px-3 text-[13px] text-[#111827]`;
const iconBtn =
  "flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#D1D5DB] bg-white text-[#111827] aria-disabled:cursor-not-allowed aria-disabled:opacity-40";
const input = `box-border h-11 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-[15px] font-normal text-[#111827] ${font} aria-[invalid=true]:border-[#DC2626]`;
const select = `${input} cursor-pointer`;
const label = "text-[14px] font-semibold";
const help = "text-[13px] leading-[1.5] text-[#6B7280]";
const card = "flex flex-col gap-[18px] rounded-xl border border-[#E5E7EB] bg-white p-4 min-[900px]:p-5";
const h2 = "m-0 text-[18px] font-bold";
const pill = "whitespace-nowrap rounded-full px-2 py-[3px] text-[12px] font-bold";
const chip = `h-10 cursor-pointer rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-[14px] font-medium text-[#111827] ${font} aria-pressed:border-[#639922] aria-pressed:bg-[#EAF3DE] aria-pressed:font-semibold aria-pressed:text-[#27500A]`;

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

export function TrialPlansView({ lang, initial, loadError }: { lang: TrialPlansLang; initial: TrialPlansPage | null; loadError: boolean }) {
  const t = TRIAL_PLANS_DICTS[lang];
  const router = useRouter();
  const [page, setPage] = useState<TrialPlansPage | null>(initial);
  const [draft, setDraft] = useState<TrialPlansForm | null>(initial ? clone(initial.form) : null);
  const [tab, setTab] = useState<Tab>("trial");
  const [errors, setErrors] = useState<FormErrors>({});
  const [dlg, setDlg] = useState<DialogState>(null);
  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState(false);
  const [toast, setToast] = useState("");
  const [newRem, setNewRem] = useState("");
  const [remErr, setRemErr] = useState("");
  const [retrying, setRetrying] = useState(false);

  const say = useCallback((m: string) => {
    setToast(m);
    window.setTimeout(() => setToast((cur) => (cur === m ? "" : cur)), 4200);
  }, []);

  const header = (
    <div className="flex flex-col gap-1.5">
      <h1 className="m-0 text-[22px] font-bold min-[900px]:text-[28px]">{t.title}</h1>
      <p className="m-0 text-[15px] leading-[1.6] text-[#4B5563]">{t.lead}</p>
      {page && page.history[0] && (
        <span className="text-[13px] text-[#6B7280]">{fill(t.lastChange, { d: historyDate(new Date(page.history[0].at), lang), w: page.history[0].byName })}</span>
      )}
    </div>
  );

  if (loadError || !page || !draft) {
    return (
      <div className="flex flex-col gap-[18px]">
        {header}
        <div className="flex flex-col items-center gap-2.5 rounded-xl border border-dashed border-[#E5E7EB] bg-white px-6 py-11 text-center">
          <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#FEE2E2] text-[#B91C1C]">
            <AlertIcon size={24} />
          </span>
          <h2 className="m-0 text-[19px] font-bold">{t.errorTitle}</h2>
          <p className="m-0 text-[15px] text-[#4B5563]">{t.errorText}</p>
          <button
            type="button"
            disabled={retrying}
            onClick={() => {
              setRetrying(true);
              router.refresh();
              window.setTimeout(() => setRetrying(false), 3000);
            }}
            className={secondary}
          >
            {t.tryAgain}
          </button>
        </div>
      </div>
    );
  }

  const saved = page.form;
  const d = draft;
  const ch = changes(saved, d, lang);
  const dirty = ch.length > 0;
  const pub = ch.some((c) => c.pub);
  const name = (p: { ar: string; en: string }) => (lang === "ar" ? p.ar : p.en);
  const other = (p: { ar: string; en: string }) => (lang === "ar" ? p.en : p.ar);
  const usedAsTrial = (id: string) => d.trial.aptPlan === id || d.trial.hostelPlan === id;

  const edit = (fn: (x: TrialPlansForm) => void) => {
    const next = clone(d);
    fn(next);
    setDraft(next);
    setErrors({});
    setSaveErr(false);
  };
  const move = <T,>(arr: T[], i: number, dir: number) => {
    const j = i + dir;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
  };

  const doSave = async () => {
    setDlg(null);
    setSaving(true);
    setSaveErr(false);
    const res = await saveTrialPlansAction({ form: d, version: page.version }).catch(() => null);
    setSaving(false);
    if (!res) return setSaveErr(true);
    if (res.ok) {
      setPage(res.data);
      setDraft(clone(res.data.form));
      say(pub ? t.savedPublic : t.saved);
      return;
    }
    if ("errors" in res) {
      setErrors(res.errors);
      const goTo = errorTab(res.errors);
      if (goTo) setTab(goTo);
      return;
    }
    if (res.error === "signedOut") return window.location.reload();
    setSaveErr(true);
  };

  const save = () => {
    const e = validate(d, t);
    if (Object.keys(e).length) {
      setErrors(e);
      const goTo = errorTab(e);
      if (goTo) setTab(goTo);
      return;
    }
    if (pub) return setDlg({ kind: "confirm" });
    void doSave();
  };

  const TABS: [Tab, string][] = [
    ["trial", t.tabTrial],
    ["plans", t.tabPlans],
    ["features", t.tabFeatures],
    ["contact", t.tabContact],
    ["history", t.tabHistory],
  ];

  const planOpts = (unit: "apt" | "bed") => [
    { v: "", l: t.choosePlan },
    ...d.plans.filter((p) => p.unit === unit).map((p) => ({ v: p.id, l: name(p) + (p.hidden ? t.optHidden : p.status !== "live" ? t.optSoon : "") })),
  ];

  const addReminder = () => {
    const err = checkReminder(newRem, d, t);
    if (err) return setRemErr(err);
    edit((x) => {
      x.trial.reminders = [...x.trial.reminders, Number(newRem)].sort((a, b) => b - a);
    });
    setNewRem("");
    setRemErr("");
  };

  const err = (id: string, text?: string) =>
    text ? (
      <span id={id} role="alert" className="text-[13px] text-[#B91C1C]">
        {text}
      </span>
    ) : null;

  // ---- Tabs ----

  const trialTab = (
    <section className={card} aria-labelledby="h1t">
      <h2 id="h1t" className={h2}>
        {t.tabTrial}
      </h2>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="tdays" className={label}>
          {t.trialLength}
        </label>
        <div className="flex items-center gap-2">
          <input
            id="tdays"
            inputMode="numeric"
            dir="ltr"
            value={d.trial.days}
            aria-invalid={!!errors.days}
            aria-describedby={errors.days ? "e-days" : undefined}
            onChange={(ev) => {
              const v = ev.target.value;
              edit((x) => {
                x.trial.days = v;
              });
            }}
            className={`${input} max-w-[140px] text-start`}
          />
          <span className="whitespace-nowrap text-[14px] text-[#4B5563]">{t.days}</span>
        </div>
        {err("e-days", errors.days)}
      </div>
      {d.trial.days !== saved.trial.days && (
        <div role="note" className="flex gap-2.5 rounded-[10px] bg-[#EFF6FF] px-3.5 py-3 text-[14px] leading-[1.6] text-[#1E3A8A]">
          <span className="flex pt-0.5">
            <InfoIcon />
          </span>
          <span>{fill(t.daysChanged, { n: num(page.onTrial), d: d.trial.days })}</span>
        </div>
      )}
      <div className="flex flex-wrap gap-4">
        {(
          [
            ["tapt", "apt", t.aptPlan, t.aptPlanHelp, "aptPlan"],
            ["thos", "bed", t.hostelPlan, t.hostelPlanHelp, "hostelPlan"],
          ] as const
        ).map(([id, unit, lbl, hlp, key]) => (
          <div key={id} className="flex min-w-0 flex-[1_1_180px] flex-col gap-1.5">
            <label htmlFor={id} className={label}>
              {lbl}
            </label>
            <select
              id={id}
              value={d.trial[key]}
              aria-invalid={!!errors[key]}
              onChange={(ev) => {
                const v = ev.target.value;
                edit((x) => {
                  x.trial[key] = v;
                });
              }}
              className={select}
            >
              {planOpts(unit).map((o) => (
                <option key={o.v} value={o.v}>
                  {o.l}
                </option>
              ))}
            </select>
            <span className={help}>{hlp}</span>
            {err(`e-${key}`, errors[key])}
          </div>
        ))}
      </div>
      <div className="flex items-start gap-3.5 rounded-[10px] border border-[#E5E7EB] bg-[#F9FAFB] p-3.5">
        <span role="switch" aria-checked="false" aria-disabled="true" aria-label={t.card} className="relative mt-0.5 h-6 w-11 flex-none rounded-full bg-[#D1D5DB]">
          <span className="absolute start-[3px] top-[3px] h-[18px] w-[18px] rounded-full bg-white" />
        </span>
        <div className="flex flex-col gap-0.5">
          <span className="text-[15px] font-semibold">{t.cardOff}</span>
          <span className="text-[13px] text-[#6B7280]">{t.cardNote}</span>
        </div>
      </div>
      <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
        <legend className="pb-1 text-[14px] font-semibold">{t.reminders}</legend>
        <span className="text-[13px] text-[#6B7280]">{t.remindersHelp}</span>
        <div className="flex flex-wrap gap-2">
          {d.trial.reminders.map((r) => (
            <span key={r} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#EAF3DE] pe-1 ps-3 text-[14px] font-semibold text-[#27500A]">
              {r === 1 ? t.remOne : fill(t.remN, { n: num(r) })}
              <button
                type="button"
                aria-label={fill(t.remRemove, { n: num(r) })}
                onClick={() =>
                  edit((x) => {
                    x.trial.reminders = x.trial.reminders.filter((y) => y !== r);
                  })
                }
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-[#27500A]"
              >
                <XIcon size={14} />
              </button>
            </span>
          ))}
        </div>
        {d.trial.reminders.length < MAX_REMINDERS && (
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="nrem" className="text-[14px]">
              {t.addReminder}
            </label>
            <input
              id="nrem"
              inputMode="numeric"
              dir="ltr"
              value={newRem}
              aria-invalid={!!remErr}
              onChange={(ev) => {
                setNewRem(ev.target.value);
                setRemErr("");
              }}
              onKeyDown={(ev) => {
                if (ev.key === "Enter") {
                  ev.preventDefault();
                  addReminder();
                }
              }}
              className={`${input.replace("w-full", "")} h-10 w-20 text-start`}
            />
            <span className="text-[14px]">{t.daysBefore}</span>
            <button type="button" onClick={addReminder} className={smallSecondary}>
              <PlusIcon size={14} />
              {t.add}
            </button>
          </div>
        )}
        {err("e-rem", remErr)}
        {err("e-reminders", errors.reminders)}
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="tro" className={label}>
          {t.readOnly}
        </label>
        <div className="flex items-center gap-2">
          <input
            id="tro"
            inputMode="numeric"
            dir="ltr"
            value={d.trial.readOnly}
            aria-invalid={!!errors.readOnly}
            onChange={(ev) => {
              const v = ev.target.value;
              edit((x) => {
                x.trial.readOnly = v;
              });
            }}
            className={`${input} max-w-[140px] text-start`}
          />
          <span className="whitespace-nowrap text-[14px] text-[#4B5563]">{t.days}</span>
        </div>
        <span className={help}>{t.readOnlyHelp}</span>
        {err("e-ro", errors.readOnly)}
      </div>
    </section>
  );

  const openNewPlan = () =>
    setDlg({
      kind: "plan",
      isNew: true,
      before: null,
      e: {},
      f: { id: "", ar: "", en: "", unit: "apt", price: "", status: "soon", hidden: false, inc: [] },
    });

  const plansTab = (
    <section className={card}>
      <div className="flex flex-wrap items-center gap-2.5">
        <h2 className={`${h2} flex-1`}>{t.plans}</h2>
        <button type="button" onClick={openNewPlan} className={smallPrimary}>
          <PlusIcon size={16} />
          {t.addPlan}
        </button>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="disc" className={label}>
          {t.discount}
        </label>
        <div className="flex items-center gap-2">
          <input
            id="disc"
            inputMode="numeric"
            dir="ltr"
            value={d.discount}
            aria-invalid={!!errors.discount}
            onChange={(ev) => {
              const v = ev.target.value;
              edit((x) => {
                x.discount = v;
              });
            }}
            className={`${input} max-w-[140px] text-start`}
          />
          <span className="whitespace-nowrap text-[14px] text-[#4B5563]">%</span>
        </div>
        <span className={help}>{t.discountHelp}</span>
        {err("e-disc", errors.discount)}
      </div>
      {err("e-plans", errors.plans ?? errors.planFields)}
      {d.plans.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-[10px] border border-dashed border-[#D1D5DB] px-4 py-8 text-center">
          <span className="text-[16px] font-bold">{t.noPlansTitle}</span>
          <span className="text-[14px] text-[#4B5563]">{t.noPlansText}</span>
          <button type="button" onClick={openNewPlan} className={primary}>
            <PlusIcon size={16} />
            {t.addPlan}
          </button>
        </div>
      ) : (
        <>
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {d.plans.map((p, i) => {
              const block = hideBlock(p, d, t);
              return (
                <li key={p.id} className={`flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-[10px] border border-[#E5E7EB] p-3.5 ${p.hidden ? "opacity-60" : ""}`}>
                  <UpDown
                    t={t}
                    first={i === 0}
                    last={i === d.plans.length - 1}
                    onUp={() => edit((x) => move(x.plans, i, -1))}
                    onDown={() => edit((x) => move(x.plans, i, 1))}
                  />
                  <div className="flex min-w-0 flex-[1_1_200px] flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[16px] font-bold">{name(p)}</span>
                      <span className="text-[13px] text-[#6B7280]">{other(p)}</span>
                      <span className={`${pill} ${p.status === "live" ? "bg-[#DCFCE7] text-[#15803D]" : "bg-[#FEF3C7] text-[#92400E]"}`}>
                        {p.status === "live" ? t.live : t.soon}
                      </span>
                      {p.hidden && <span className={`${pill} bg-[#F3F4F6] text-[#374151]`}>{t.hidden}</span>}
                      {usedAsTrial(p.id) && <span className={`${pill} bg-[#DBEAFE] text-[#1D4ED8]`}>{t.trialPlan}</span>}
                    </div>
                    <span className="text-[13px] text-[#4B5563]">{fill(t.nFeatures, { n: num(p.inc.length) })}</span>
                  </div>
                  <div className="flex flex-[0_1_200px] flex-col">
                    <span className={`text-[15px] ${p.price ? "font-bold" : "text-[#6B7280]"}`}>{p.price ? egp(Number(p.price), lang) : t.priceSoon}</span>
                    <span className="text-[12px] text-[#6B7280]">{p.unit === "bed" ? t.perBed : t.perApt}</span>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      aria-label={fill(t.editName, { n: name(p) })}
                      onClick={() => setDlg({ kind: "plan", isNew: false, before: clone(p), e: {}, f: clone(p) })}
                      className={smallSecondary}
                    >
                      <PencilIcon size={14} />
                      {t.edit}
                    </button>
                    <button
                      type="button"
                      aria-label={fill(p.hidden ? t.showName : t.hideName, { n: name(p) })}
                      onClick={() => {
                        if (block) return say(block);
                        edit((x) => {
                          x.plans[i].hidden = !x.plans[i].hidden;
                        });
                      }}
                      className={smallSecondary}
                    >
                      {p.hidden ? t.show : t.hide}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="m-0 text-[13px] leading-[1.6] text-[#6B7280]">{t.hiddenNote}</p>
        </>
      )}
    </section>
  );

  const forText = (f: FeatureForm["for"]) => (f === "apt" ? t.forApt : f === "bed" ? t.forBed : t.forBoth);
  const featuresTab = (
    <section className={card}>
      <div className="flex flex-wrap items-center gap-2.5">
        <h2 className={`${h2} flex-1`}>{t.features}</h2>
        <button
          type="button"
          onClick={() => setDlg({ kind: "feat", isNew: true, e: {}, f: { id: "", ar: "", en: "", for: "both" } })}
          className={smallPrimary}
        >
          <PlusIcon size={16} />
          {t.addFeature}
        </button>
      </div>
      <p className="m-0 text-[14px] text-[#4B5563]">{t.featuresLead}</p>
      {d.features.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-[#D1D5DB] px-4 py-7 text-center text-[14px] text-[#4B5563]">{t.noFeatures}</div>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {d.features.map((ft, i) => {
            const used = d.plans.filter((p) => p.inc.includes(ft.id)).length;
            return (
              <li key={ft.id} className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 rounded-[10px] border border-[#E5E7EB] px-3.5 py-3">
                <UpDown
                  t={t}
                  first={i === 0}
                  last={i === d.features.length - 1}
                  onUp={() => edit((x) => move(x.features, i, -1))}
                  onDown={() => edit((x) => move(x.features, i, 1))}
                />
                <div className="flex min-w-0 flex-[1_1_220px] flex-col">
                  <span className="text-[15px] font-semibold">{name(ft)}</span>
                  <span className="text-[13px] text-[#6B7280]">{other(ft)}</span>
                </div>
                <span className={`${pill} bg-[#F3F4F6] text-[#374151]`}>{forText(ft.for)}</span>
                <span className="text-[13px] text-[#4B5563]">{fill(t.inPlans, { n: num(used) })}</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    aria-label={fill(t.editName, { n: name(ft) })}
                    onClick={() => setDlg({ kind: "feat", isNew: false, e: {}, f: clone(ft) })}
                    className={iconBtn}
                  >
                    <PencilIcon size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label={fill(t.removeName, { n: name(ft) })}
                    onClick={() => setDlg({ kind: "delfeat", id: ft.id, name: name(ft), n: used })}
                    className={`${iconBtn} border-[#FECACA] text-[#B91C1C]`}
                  >
                    <TrashIcon size={16} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  const contactTab = (
    <section className={card}>
      <h2 className={h2}>{t.contact}</h2>
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex min-w-0 flex-[0_1_200px] flex-col gap-1.5">
          <label htmlFor="wcc" className={label}>
            {t.country}
          </label>
          <select
            id="wcc"
            value={d.wa.cc}
            onChange={(ev) => {
              const v = ev.target.value;
              edit((x) => {
                x.wa.cc = v;
              });
            }}
            className={select}
          >
            {COUNTRY_CODES.map((c) => (
              <option key={c} value={c}>
                {t.countries[c]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex min-w-0 flex-[1_1_180px] flex-col gap-1.5">
          <label htmlFor="wnum" className={label}>
            {t.whatsapp}
          </label>
          <input
            id="wnum"
            inputMode="tel"
            dir="ltr"
            value={d.wa.num}
            aria-invalid={!!errors.wa}
            onChange={(ev) => {
              const v = ev.target.value;
              edit((x) => {
                x.wa.num = v;
              });
            }}
            className={`${input} text-start`}
          />
          {err("e-wa", errors.wa)}
        </div>
      </div>
      <div role="note" className="rounded-[10px] border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-3 text-[14px] leading-[1.6]">
        {t.contactNote}{" "}
        {d.wa.num.trim() ? (
          <a href={whatsappLinkFor(d.wa.cc, d.wa.num)} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#3B6D11]">
            {t.testWa}
          </a>
        ) : null}
      </div>
    </section>
  );

  const historyTab = (
    <section className={card}>
      <h2 className={h2}>{t.history}</h2>
      {page.history.length === 0 ? (
        <p className="m-0 text-[14px] text-[#6B7280]">{t.noHistory}</p>
      ) : (
        <ol className="m-0 flex list-none flex-col p-0">
          {page.history.map((h, i) => (
            <li key={i} className="flex flex-wrap gap-x-4 gap-y-1 border-t border-[#F3F4F6] py-3">
              <span className="flex-[0_0_190px] text-[13px] text-[#6B7280]">{historyDate(new Date(h.at), lang)}</span>
              <span className="flex-[0_0_120px] text-[14px] font-semibold">{h.byName}</span>
              <span className="flex-[1_1_260px] text-[14px] leading-[1.5]">{lang === "ar" ? h.textAr : h.textEn}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );

  // ---- Dialogs ----

  let dialog: React.ReactNode = null;
  if (dlg?.kind === "plan") {
    const f = dlg.f;
    const setF = (patch: Partial<PlanForm>, clear?: keyof PlanErrors) => {
      const e = { ...dlg.e };
      if (clear) delete e[clear];
      setDlg({ ...dlg, f: { ...f, ...patch }, e });
    };
    const savePlan = () => {
      const e = checkPlan(f, d, dlg.before, t);
      if (Object.keys(e).length) return setDlg({ ...dlg, e });
      const clean: PlanForm = {
        ...f,
        ar: f.ar.trim(),
        en: f.en.trim(),
        id: dlg.isNew ? newId(f.en, d.plans.map((p) => p.id), "plan") : f.id,
        inc: d.features.filter((ft) => f.inc.includes(ft.id) && fits(ft.for, f.unit)).map((ft) => ft.id),
      };
      edit((x) => {
        if (dlg.isNew) x.plans.push(clean);
        else x.plans = x.plans.map((p) => (p.id === clean.id ? clean : p));
      });
      setDlg(null);
    };
    dialog = (
      <Modal title={dlg.isNew ? t.addPlanTitle : t.editPlanTitle} width={600} t={t} onClose={() => setDlg(null)}>
        <div className="flex flex-col gap-4 p-5">
          <div className="flex flex-wrap gap-3.5">
            <TextField id="par" label={t.arName} dir="rtl" value={f.ar} error={dlg.e.ar} onChange={(v) => setF({ ar: v }, "ar")} />
            <TextField id="pen" label={t.enName} dir="ltr" value={f.en} error={dlg.e.en} onChange={(v) => setF({ en: v }, "en")} />
          </div>
          <Chips
            legend={t.pricedPer}
            options={[
              ["apt", t.perAptChip],
              ["bed", t.perBedChip],
            ]}
            value={f.unit}
            onPick={(v) => setF({ unit: v as PlanForm["unit"], inc: f.inc.filter((id) => fits(d.features.find((ft) => ft.id === id)?.for ?? "both", v as PlanForm["unit"])) }, "status")}
          />
          <TextField id="ppr" label={t.price} dir="ltr" inputMode="numeric" value={f.price} error={dlg.e.price} help={t.priceHelp} onChange={(v) => setF({ price: v.trim() }, "price")} />
          <Chips
            legend={t.status}
            options={[
              ["live", t.live],
              ["soon", t.soon],
            ]}
            value={f.status}
            error={dlg.e.status}
            onPick={(v) => setF({ status: v as PlanForm["status"] }, "status")}
          />
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="pb-2 text-[14px] font-semibold">{t.planFeatures}</legend>
            <div className="flex flex-wrap gap-2">
              {d.features
                .filter((ft) => fits(ft.for, f.unit))
                .map((ft) => {
                  const on = f.inc.includes(ft.id);
                  return (
                    <button
                      key={ft.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setF({ inc: on ? f.inc.filter((k) => k !== ft.id) : [...f.inc, ft.id] })}
                      className={`${chip} h-auto min-h-10 px-3 py-2 text-start`}
                    >
                      {name(ft)}
                    </button>
                  );
                })}
            </div>
            <span className="text-[13px] text-[#6B7280]">{t.planFeaturesHelp}</span>
          </fieldset>
        </div>
        <DialogFooter>
          <button type="button" onClick={savePlan} className={`${primary} flex-1`}>
            {t.done}
          </button>
          <button type="button" onClick={() => setDlg(null)} className={secondary}>
            {t.cancel}
          </button>
        </DialogFooter>
      </Modal>
    );
  } else if (dlg?.kind === "feat") {
    const f = dlg.f;
    const setF = (patch: Partial<FeatureForm>, clear?: keyof FeatureErrors) => {
      const e = { ...dlg.e };
      if (clear) delete e[clear];
      setDlg({ ...dlg, f: { ...f, ...patch }, e });
    };
    const saveFeat = () => {
      const e = checkFeature(f, t);
      if (Object.keys(e).length) return setDlg({ ...dlg, e });
      const clean: FeatureForm = { ...f, ar: f.ar.trim(), en: f.en.trim(), id: dlg.isNew ? newId(f.en, d.features.map((x) => x.id), "feature") : f.id };
      edit((x) => {
        if (dlg.isNew) x.features.push(clean);
        else x.features = x.features.map((y) => (y.id === clean.id ? clean : y));
        // A feature now only for one unit leaves the other unit's plans.
        for (const p of x.plans) if (!fits(clean.for, p.unit)) p.inc = p.inc.filter((id) => id !== clean.id);
      });
      setDlg(null);
    };
    dialog = (
      <Modal title={dlg.isNew ? t.addFeatureTitle : t.editFeatureTitle} width={520} t={t} onClose={() => setDlg(null)}>
        <div className="flex flex-col gap-4 p-5">
          <TextField id="far" label={t.arText} dir="rtl" value={f.ar} error={dlg.e.ar} onChange={(v) => setF({ ar: v }, "ar")} />
          <TextField id="fen" label={t.enText} dir="ltr" value={f.en} error={dlg.e.en} help={t.max80} onChange={(v) => setF({ en: v }, "en")} />
          <Chips
            legend={t.forLabel}
            options={[
              ["both", t.forBoth],
              ["apt", t.forApt],
              ["bed", t.forBed],
            ]}
            value={f.for}
            onPick={(v) => setF({ for: v as FeatureForm["for"] })}
          />
        </div>
        <DialogFooter>
          <button type="button" onClick={saveFeat} className={`${primary} flex-1`}>
            {t.done}
          </button>
          <button type="button" onClick={() => setDlg(null)} className={secondary}>
            {t.cancel}
          </button>
        </DialogFooter>
      </Modal>
    );
  } else if (dlg?.kind === "delfeat") {
    dialog = (
      <Modal title={t.removeTitle} width={440} t={t} onClose={() => setDlg(null)}>
        <div className="flex flex-col gap-4 p-5">
          <p className="m-0 text-[15px] font-semibold">{dlg.name}</p>
          <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{fill(t.removeText, { n: num(dlg.n) })}</p>
        </div>
        <DialogFooter>
          <button
            type="button"
            onClick={() => {
              edit((x) => {
                x.features = x.features.filter((y) => y.id !== dlg.id);
                for (const p of x.plans) p.inc = p.inc.filter((id) => id !== dlg.id);
              });
              setDlg(null);
            }}
            className={`${btn} h-11 flex-1 border border-[#FECACA] bg-white px-4 text-[15px] text-[#B91C1C]`}
          >
            {t.remove}
          </button>
          <button type="button" onClick={() => setDlg(null)} className={secondary}>
            {t.cancel}
          </button>
        </DialogFooter>
      </Modal>
    );
  } else if (dlg?.kind === "confirm") {
    dialog = (
      <Modal title={t.publishTitle} width={560} t={t} onClose={() => setDlg(null)}>
        <div className="flex flex-col gap-4 p-5">
          <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{t.publishText}</p>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {ch.map((c, i) => (
              <li key={i} className="flex items-start gap-2.5 rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-[14px] leading-[1.5]">
                <span className={`${pill} ${c.pub ? "bg-[#FEF3C7] text-[#92400E]" : "bg-[#F3F4F6] text-[#4B5563]"}`}>{c.pub ? t.tagPublic : t.tagInternal}</span>
                <span>{c.t}</span>
              </li>
            ))}
          </ul>
        </div>
        <DialogFooter>
          <button type="button" onClick={() => void doSave()} className={`${primary} flex-1`}>
            {t.saveAndPublish}
          </button>
          <button type="button" onClick={() => setDlg(null)} className={secondary}>
            {t.goBack}
          </button>
        </DialogFooter>
      </Modal>
    );
  }

  return (
    <div className="flex flex-col gap-[18px]">
      {header}
      <div role="tablist" className="flex gap-5 overflow-x-auto border-b border-[#E5E7EB]">
        {TABS.map(([key, lbl]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`h-11 cursor-pointer whitespace-nowrap border-0 border-b-2 bg-transparent px-0.5 text-[15px] ${font} ${
              tab === key ? "border-[#639922] font-bold text-[#111827]" : "border-transparent font-medium text-[#4B5563]"
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>
      {tab === "trial" && trialTab}
      {tab === "plans" && plansTab}
      {tab === "features" && featuresTab}
      {tab === "contact" && contactTab}
      {tab === "history" && historyTab}
      {saveErr && (
        <div role="alert" className="flex items-center gap-2.5 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-3 text-[14px] text-[#991B1B]">
          <AlertIcon size={18} />
          {t.saveFailed}
        </div>
      )}
      {dirty && (
        <div className="sticky bottom-0 z-20 flex flex-wrap items-center gap-2.5 rounded-xl bg-[#111827] px-4 py-3.5 text-white shadow-[0_8px_24px_rgba(0,0,0,0.2)]">
          <span className="flex-[1_1_200px] text-[14px] font-semibold">{ch.length === 1 ? t.oneUnsaved : fill(t.nUnsaved, { n: num(ch.length) })}</span>
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setDraft(clone(saved));
              setErrors({});
              setSaveErr(false);
            }}
            className={`${btn} h-9 border border-[#4B5563] bg-transparent px-3 text-[13px] text-white`}
          >
            {t.discard}
          </button>
          <button type="button" disabled={saving} aria-busy={saving} onClick={save} className={smallPrimary}>
            {saving ? (
              <>
                <span aria-hidden="true" className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/50 border-t-white" />
                {t.saving}
              </>
            ) : (
              t.save
            )}
          </button>
        </div>
      )}
      {dialog}
      {toast && (
        <div
          role="status"
          className="fixed bottom-6 end-4 start-4 z-[60] flex max-w-[640px] items-center gap-3 rounded-xl bg-[#111827] px-4 py-3.5 text-[14px] leading-[1.5] text-white shadow-[0_8px_24px_rgba(0,0,0,0.18)] min-[900px]:start-[272px]"
        >
          <span className="flex text-[#4ADE80]">
            <CheckCircleIcon />
          </span>
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function UpDown({ t, first, last, onUp, onDown }: { t: TrialPlansDict; first: boolean; last: boolean; onUp: () => void; onDown: () => void }) {
  return (
    <div className="flex gap-1.5">
      <button type="button" aria-label={t.moveUp} aria-disabled={first} onClick={() => !first && onUp()} className={iconBtn}>
        <span className="flex rotate-180">
          <ChevronIcon />
        </span>
      </button>
      <button type="button" aria-label={t.moveDown} aria-disabled={last} onClick={() => !last && onDown()} className={iconBtn}>
        <ChevronIcon />
      </button>
    </div>
  );
}

function Modal({ title, width, t, onClose, children }: { title: string; width: number; t: TrialPlansDict; onClose: () => void; children: React.ReactNode }) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-[rgba(17,24,39,0.45)] px-3 pt-4 min-[900px]:pt-[90px]"
      onClick={onClose}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        style={{ width }}
        className="mb-6 box-border max-w-full overflow-hidden rounded-2xl bg-white shadow-[0_24px_60px_rgba(0,0,0,0.3)]"
      >
        <div className="flex items-start gap-3 border-b border-[#E5E7EB] px-5 py-[18px]">
          <h2 className="m-0 flex-1 text-[18px] font-bold leading-[1.4]">{title}</h2>
          <button
            type="button"
            aria-label={t.close}
            onClick={onClose}
            autoFocus
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-[#4B5563]"
          >
            <XIcon size={20} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

function DialogFooter({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap gap-2.5 border-t border-[#E5E7EB] px-5 py-4">{children}</div>;
}

function TextField({
  id,
  label: text,
  value,
  onChange,
  dir,
  error,
  help: helpText,
  inputMode,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  dir: "rtl" | "ltr";
  error?: string;
  help?: string;
  inputMode?: "numeric";
}) {
  return (
    <div className="flex min-w-0 flex-[1_1_200px] flex-col gap-1.5">
      <label htmlFor={id} className={label}>
        {text}
      </label>
      <input
        id={id}
        dir={dir}
        inputMode={inputMode}
        value={value}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-e` : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={`${input} ${dir === "rtl" ? "text-right" : "text-start"}`}
      />
      {helpText && <span className={help}>{helpText}</span>}
      {error && (
        <span id={`${id}-e`} role="alert" className="text-[13px] text-[#B91C1C]">
          {error}
        </span>
      )}
    </div>
  );
}

function Chips({
  legend,
  options,
  value,
  onPick,
  error,
}: {
  legend: string;
  options: [string, string][];
  value: string;
  onPick: (v: string) => void;
  error?: string;
}) {
  return (
    <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
      <legend className="pb-2 text-[14px] font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, l]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => onPick(v)} className={chip}>
            {l}
          </button>
        ))}
      </div>
      {error && (
        <span role="alert" className="text-[13px] text-[#B91C1C]">
          {error}
        </span>
      )}
    </fieldset>
  );
}

// Icons (lucide, as in the design).
type IP = { size?: number };
const svg = (size: number, children: React.ReactNode, sw = 2) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);
const XIcon = ({ size = 20 }: IP) => svg(size, <path d="M18 6 6 18M6 6l12 12" />);
const PlusIcon = ({ size = 16 }: IP) => svg(size, <path d="M5 12h14M12 5v14" />);
const ChevronIcon = ({ size = 16 }: IP) => svg(size, <path d="m6 9 6 6 6-6" />);
const PencilIcon = ({ size = 16 }: IP) =>
  svg(
    size,
    <>
      <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" />
      <path d="m15 5 4 4" />
    </>,
  );
const TrashIcon = ({ size = 16 }: IP) =>
  svg(
    size,
    <>
      <path d="M3 6h18" />
      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
    </>,
  );
const InfoIcon = ({ size = 18 }: IP) =>
  svg(
    size,
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4M12 8h.01" />
    </>,
  );
const AlertIcon = ({ size = 18 }: IP) =>
  svg(
    size,
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 8v4M12 16h.01" />
    </>,
  );
const CheckCircleIcon = ({ size = 18 }: IP) =>
  svg(
    size,
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="m9 12 2 2 4-4" />
    </>,
  );
