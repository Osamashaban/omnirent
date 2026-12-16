"use client";

// The broker Reviews page (Claude Design App_Reviews, v105; ReviewsPh on
// phones): score cards per platform, the review list with filters, replies
// (Booking.com asks to confirm, since its reply is final), the Airbnb
// "Review your guests" tab, the locked page for plans without Reviews, and
// the empty state.

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Lang } from "@/lib/i18n";
import type { ReviewsData, ReviewView, GuestView } from "@/lib/review-data";
import { REVIEW_DICTS } from "@/lib/review-i18n";
import { REPLY_MAX, GUEST_REVIEW_MAX, type Filters } from "@/lib/review-rules";
import { exportReviews, sendGuestReview, sendReviewReply } from "@/app/actions/reviews";
import { Toast } from "@/components/ops/Overlay";
import { Dialog, bbtn, textareaClass } from "@/components/broker/booking-ui";
import { BrokerMain } from "@/components/broker/BrokerMain";
import { download } from "../bookings/view";

type Ready = Extract<ReviewsData, { state: "ready" }>;
type Tab = "reviews" | "guests";

const chip =
  "h-9 cursor-pointer rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-[14px] font-medium text-[#111827] aria-[pressed=true]:border-[#639922] aria-[pressed=true]:bg-[#EAF3DE] aria-[pressed=true]:font-semibold aria-[pressed=true]:text-[#27500A]";
const smallBtn = "inline-flex h-9 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 text-[13px] font-semibold";
const green = `${smallBtn} border-0 bg-[#639922] text-white`;
const white = `${smallBtn} border border-[#D1D5DB] bg-white text-[#111827]`;

const ST_STYLE: Record<ReviewView["state"], string> = {
  need: "bg-[#FEF3C7] text-[#92400E]",
  done: "bg-[#DCFCE7] text-[#15803D]",
  pending: "bg-[#DBEAFE] text-[#1D4ED8]",
  cant: "bg-[#F3F4F6] text-[#4B5563]",
  late: "bg-[#F3F4F6] text-[#4B5563]",
};

function Star({ size = 16, fill = false }: { size?: number; fill?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      <path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z" />
    </svg>
  );
}

function Icon({ d, size = 18 }: { d: string[]; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      {d.map((x) => (
        <path key={x} d={x} />
      ))}
    </svg>
  );
}
const DOWNLOAD = ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "M7 10l5 5 5-5", "M12 15V3"];
const GIFT = ["M12 8v13", "M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7", "M3 8h18v4H3z", "M7.5 8a2.5 2.5 0 0 1 0-5C9.5 3 12 8 12 8s2.5-5 4.5-5a2.5 2.5 0 0 1 0 5"];
const PENCIL = ["M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z", "m15 5 4 4"];
const LOCK = ["M7 11V7a5 5 0 0 1 10 0v4", "M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z"];
const CHECK = ["M20 6 9 17l-5-5"];
const CHAT = ["M7.9 20A9 9 0 1 0 4 16.1L2 22Z"];

export function ReviewsApp({ lang, data: initial }: { lang: Lang; data: ReviewsData }) {
  const t = REVIEW_DICTS[lang];
  const [data, setData] = useState(initial);
  const [toast, setToast] = useState("");
  const [f, setF] = useState<Filters>({ plat: "all", st: "all", prop: "all", low: false });
  const closeToast = useCallback(() => setToast(""), []);
  return (
    <BrokerMain className="max-w-[1100px] !gap-[18px] min-[900px]:!pt-6">
      <Header t={t} data={data} lang={lang} filters={f} onToast={setToast} />
      {data.state === "locked" ? <Locked t={t} data={data} /> : <ReadyPage t={t} data={data} setData={setData} onToast={setToast} f={f} setF={setF} />}
      {toast && (
        <Toast onClose={closeToast} closeLabel={t.close} place="content">
          {toast}
        </Toast>
      )}
    </BrokerMain>
  );
}

type T = (typeof REVIEW_DICTS)["en"];

// Export CSV downloads the reviews the filters show.
function Header({ t, data, lang, filters, onToast }: { t: T; data: ReviewsData; lang: Lang; filters: Filters; onToast: (s: string) => void }) {
  const [busy, setBusy] = useState(false);
  const showExport = data.state === "ready" && data.reviews.length > 0;
  const onExport = async () => {
    setBusy(true);
    const r = await exportReviews(filters);
    setBusy(false);
    if (!r.ok) {
      if (r.error === "signedOut") window.location.reload();
      else onToast(r.error);
      return;
    }
    download(`${lang === "ar" ? "تقييمات" : "reviews"}-${new Date().toISOString().slice(0, 10)}.csv`, r.csv);
    onToast(r.toast);
  };
  return (
    <div className="flex flex-wrap items-end gap-x-4 gap-y-2.5">
      <div className="flex flex-[1_1_320px] flex-col gap-1.5">
        <h1 className="m-0 text-[22px] font-bold min-[900px]:text-[28px]">{t.title}</h1>
        <p className="m-0 text-[15px] leading-[1.6] text-[#4B5563]">{t.lead}</p>
      </div>
      {showExport && (
        <button type="button" onClick={onExport} disabled={busy} className={`${white} disabled:opacity-60`}>
          <Icon d={DOWNLOAD} size={16} />
          {t.exportCsv}
        </button>
      )}
    </div>
  );
}

function Locked({ t, data }: { t: T; data: Extract<ReviewsData, { state: "locked" }> }) {
  return (
    <section className="flex flex-col items-center gap-3.5 rounded-xl border border-[#E5E7EB] bg-white px-6 py-8 text-center max-[899px]:px-4">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#F3F4F6] text-[#374151]">
        <Icon d={LOCK} size={26} />
      </span>
      <h2 className="m-0 text-[20px] font-bold">{data.upPlan ? t.lockedTitle.replace("{p}", data.upPlan) : t.lockedTitlePlain}</h2>
      <ul className="m-0 flex list-none flex-col gap-2 p-0 text-start text-[15px] leading-[1.5]">
        {t.lockedPoints.map((x) => (
          <li key={x} className="flex gap-2">
            <span className="flex pt-0.5 text-[#639922]">
              <Icon d={CHECK} />
            </span>
            {x}
          </li>
        ))}
      </ul>
      {data.whatsapp && (
        <div className="flex flex-wrap justify-center gap-2 max-[899px]:w-full">
          <a href={data.whatsapp} target="_blank" rel="noopener noreferrer" className={`${bbtn.primary} no-underline max-[899px]:h-12 max-[899px]:w-full`}>
            <Icon d={CHAT} />
            {t.upgradeWa}
          </a>
        </div>
      )}
      {data.plan && <span className="text-[13px] text-[#6B7280]">{t.planNow.replace("{p}", data.plan)}</span>}
    </section>
  );
}

function ReadyPage({
  t,
  data,
  setData,
  onToast,
  f,
  setF,
}: {
  t: T;
  data: Ready;
  setData: (d: ReviewsData) => void;
  onToast: (s: string) => void;
  f: Filters;
  setF: (f: Filters) => void;
}) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [tab, setTab] = useState<Tab>(params.get("tab") === "guests" ? "guests" : "reviews");
  const [replyTo, setReplyTo] = useState<ReviewView | null>(null);
  const [guestTo, setGuestTo] = useState<GuestView | null>(null);
  // A ?tab=guests link (from an alert) opens the guests tab once.
  useEffect(() => {
    if (params.get("tab")) router.replace(path, { scroll: false });
  }, [params, path, router]);

  const items = useMemo(
    () =>
      data.reviews.filter((r) => {
        if (f.plat !== "all" && r.ota !== f.plat) return false;
        if (f.prop !== "all" && r.propertyId !== f.prop) return false;
        if (f.low && !r.low) return false;
        if (f.st === "all") return true;
        if (f.st === "done") return r.state === "done" || r.state === "pending";
        if (f.st === "cant") return r.state === "cant" || r.state === "late";
        return r.state === f.st;
      }),
    [data.reviews, f],
  );
  const needN = data.reviews.filter((r) => r.state === "need").length;
  const plats = [...new Set(data.reviews.map((r) => r.ota))];
  const empty = data.reviews.length === 0 && data.guests.length === 0;

  const after = (r: { ok: boolean; error?: string; toast?: string; data?: ReviewsData }) => {
    if (!r.ok && r.error === "signedOut") {
      window.location.reload();
      return;
    }
    if (r.data) setData(r.data);
    if (r.ok && r.toast) onToast(r.toast);
  };

  return (
    <>
      {data.extraUntil !== null && (
        <div role="note" className="flex items-center gap-2.5 rounded-[10px] border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-3 text-[14px] leading-[1.6] text-[#5B21B6]">
          <Icon d={GIFT} />
          <span>{(data.extraUntil ? t.extraBanner.replace("{d}", data.extraUntil) : t.extraBannerNoEnd).replace("{p}", data.upPlan)}</span>
        </div>
      )}
      {empty ? (
        <div className="flex flex-col items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-white px-6 py-10 text-center">
          <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#EAF3DE] text-[#27500A]">
            <Star size={24} />
          </span>
          <h2 className="m-0 text-[19px] font-bold">{t.emptyTitle}</h2>
          <p className="m-0 max-w-[460px] text-[15px] leading-[1.6] text-[#4B5563]">{t.emptyText}</p>
        </div>
      ) : (
        <>
          {data.cards.length > 0 && (
            <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(260px,1fr))]">
              {data.cards.map((c) => (
                <section key={c.ota} className="flex flex-col gap-2.5 rounded-xl border border-[#E5E7EB] bg-white p-4">
                  <div className="flex items-center gap-2.5">
                    <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-[7px] text-[13px] font-bold text-white" style={{ background: c.color }}>
                      {c.ini}
                    </span>
                    <h2 className="m-0 flex-1 text-[15px] font-bold">{c.plat}</h2>
                    <span dir="ltr" className="text-[22px] font-extrabold">
                      {c.avg}
                    </span>
                  </div>
                  <span className="text-[12px] text-[#6B7280]">{c.n === 1 ? t.fromOne : t.fromN.replace("{n}", String(c.n))}</span>
                  {c.cats.length > 0 && (
                    <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                      {c.cats.map((x) => (
                        <li key={x.c} className="flex items-center gap-2 text-[13px]">
                          <span className="flex-[0_0_110px] text-[#374151]">{t.catNames[x.c.toLowerCase()] ?? x.c}</span>
                          <span aria-hidden="true" className="h-1.5 flex-1 overflow-hidden rounded-[3px] bg-[#F3F4F6]">
                            <span className="block h-full bg-[#639922]" style={{ width: `${Math.max(0, Math.min(100, x.w))}%` }} />
                          </span>
                          <span dir="ltr" className="flex-[0_0_32px] text-end font-semibold">
                            {x.v.toFixed(1)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
          )}
          <div role="tablist" aria-label={t.title} className="flex gap-[22px] overflow-x-auto border-b border-[#E5E7EB]">
            {(["reviews", "guests"] as Tab[]).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={`h-11 cursor-pointer whitespace-nowrap border-0 border-b-2 bg-transparent px-0.5 text-[15px] ${tab === k ? "border-[#639922] font-bold text-[#111827]" : "border-transparent font-medium text-[#4B5563]"}`}
              >
                {k === "reviews" ? t.tabReviews : t.tabGuests.replace("{n}", String(data.guests.length))}
              </button>
            ))}
          </div>
          {tab === "reviews" ? (
            <>
              <div className="flex flex-col gap-2.5">
                <div role="group" aria-label={t.platform} className="flex flex-wrap gap-2">
                  {(["all", ...plats] as Filters["plat"][]).map((p) => (
                    <button key={p} type="button" aria-pressed={f.plat === p} onClick={() => setF({ ...f, plat: p })} className={chip}>
                      {p === "all" ? t.allPlatforms : (data.cards.find((c) => c.ota === p)?.plat ?? data.reviews.find((r) => r.ota === p)?.plat ?? p)}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <div role="group" aria-label={t.status} className="flex flex-wrap gap-2">
                    {(["all", "need", "done", "cant"] as Filters["st"][]).map((s) => (
                      <button key={s} type="button" aria-pressed={f.st === s} onClick={() => setF({ ...f, st: s })} className={chip}>
                        {{ all: t.all, need: t.needsReplyN.replace("{n}", String(needN)), done: t.replied, cant: t.cantReply }[s]}
                      </button>
                    ))}
                  </div>
                  {data.props.length > 0 && (
                    <div className="flex-[0_1_220px] max-[899px]:flex-[1_1_100%]">
                      <label htmlFor="rprop" className="sr-only">
                        {t.property}
                      </label>
                      <select
                        id="rprop"
                        value={f.prop}
                        onChange={(e) => setF({ ...f, prop: e.target.value })}
                        className="h-9 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-[15px] text-[#111827] max-[899px]:h-11"
                      >
                        <option value="all">{t.allProperties}</option>
                        {data.props.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <button type="button" aria-pressed={f.low} onClick={() => setF({ ...f, low: !f.low })} className={chip}>
                    {t.lowOnly}
                  </button>
                </div>
              </div>
              {items.length === 0 && <div className="rounded-[10px] border border-dashed border-[#D1D5DB] p-6 text-center text-[14px] text-[#4B5563]">{t.noMatch}</div>}
              <ul className="m-0 flex list-none flex-col gap-3 p-0">
                {items.map((r) => (
                  <ReviewItem key={r.id} r={r} t={t} canEdit={data.canEdit} onOpen={() => setReplyTo(r)} />
                ))}
              </ul>
            </>
          ) : (
            <>
              <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{t.guestsLead}</p>
              {data.guests.length === 0 && <div className="rounded-[10px] border border-dashed border-[#D1D5DB] p-6 text-center text-[14px] text-[#4B5563]">{t.noGuests}</div>}
              <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                {data.guests.map((g) => (
                  <li key={g.id} className="flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-xl border border-[#E5E7EB] bg-white px-4 py-3.5">
                    <span aria-hidden="true" className="inline-flex h-[22px] w-[22px] items-center justify-center rounded-md bg-[#FF385C] text-[11px] font-bold text-white">
                      A
                    </span>
                    <span className="flex flex-[1_1_220px] flex-col gap-0.5">
                      <span className="text-[15px] font-bold">{g.guest}</span>
                      <span className="text-[13px] text-[#6B7280]">{[g.prop, g.out].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className={`text-[13px] ${g.left <= 2 ? "font-bold text-[#B91C1C]" : "text-[#4B5563]"}`}>{g.left === 1 ? t.gDayLeft : t.gDaysLeft.replace("{n}", String(g.left))}</span>
                    {data.canEdit && (
                      <button type="button" onClick={() => setGuestTo(g)} aria-label={t.aReview.replace("{n}", g.guest)} className={`${green} max-[899px]:h-11 max-[899px]:w-full`}>
                        {t.review}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {replyTo && (
        <ReplyDialog
          t={t}
          r={replyTo}
          onClose={() => setReplyTo(null)}
          onSend={async (text) => {
            const res = await sendReviewReply(replyTo.id, text);
            if (res.ok || !res.field) setReplyTo(null);
            after(res);
            return res.ok ? null : res.field ? res.error : (onToast(res.error), null);
          }}
        />
      )}
      {guestTo && (
        <GuestDialog
          t={t}
          g={guestTo}
          onClose={() => setGuestTo(null)}
          onSend={async (form) => {
            const res = await sendGuestReview(guestTo.id, form);
            if (!res.ok && res.errors) return res.errors;
            setGuestTo(null);
            after(res);
            if (!res.ok && res.error !== "signedOut") onToast(res.error);
            return null;
          }}
        />
      )}
    </>
  );
}

function ReviewItem({ r, t, canEdit, onOpen }: { r: ReviewView; t: T; canEdit: boolean; onOpen: () => void }) {
  const stLabel = { need: t.stNeed, done: t.stDone, pending: t.stPending, cant: t.stCant, late: t.stLate }[r.state];
  const left = r.left === null ? "" : r.left === 1 ? t.dayLeft : t.daysLeft.replace("{n}", String(r.left));
  return (
    <li className="flex flex-col gap-2.5 rounded-xl border border-[#E5E7EB] bg-white p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span aria-hidden="true" className="inline-flex h-[22px] w-[22px] items-center justify-center rounded-md text-[11px] font-bold text-white" style={{ background: r.color }}>
          {r.ini}
        </span>
        <span className="text-[15px] font-bold">{r.guest}</span>
        <span className="text-[13px] text-[#6B7280]">· {[r.plat, r.prop, r.date].filter(Boolean).join(" · ")}</span>
        <span className="flex-1" />
        <span dir="ltr" className="inline-flex items-center gap-1 text-[15px] font-extrabold">
          <span className="text-[#F59E0B]">
            <Star fill />
          </span>
          {r.scoreText}
        </span>
        {r.low && <span className="whitespace-nowrap rounded-full bg-[#FEE2E2] px-2 py-[3px] text-[12px] font-bold text-[#B91C1C]">{t.lowScore}</span>}
      </div>
      {r.text ? <p className="m-0 whitespace-pre-line text-[15px] leading-[1.6]">{r.text}</p> : <p className="m-0 text-[14px] italic text-[#6B7280]">{t.scoreOnly}</p>}
      {r.reply && (
        <div className="flex flex-col gap-1 rounded-lg border-s-[3px] border-[#639922] bg-[#F9FAFB] px-3 py-2.5">
          <span className="text-[12px] font-bold text-[#27500A]">{t.yourReply}</span>
          <span className="whitespace-pre-line text-[14px] leading-[1.6]">{r.reply}</span>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <span className={`whitespace-nowrap rounded-full px-2 py-[3px] text-[12px] font-bold ${ST_STYLE[r.state]}`}>{stLabel}</span>
        {left && <span className="text-[13px] text-[#92400E]">{left}</span>}
        <span className="flex-1" />
        {canEdit && r.canReply && r.state === "need" && (
          <button type="button" onClick={onOpen} aria-label={t.aReply.replace("{n}", r.guest)} className={green}>
            {t.reply}
          </button>
        )}
        {canEdit && r.canReply && r.state === "done" && (
          <button type="button" onClick={onOpen} aria-label={t.aEdit.replace("{n}", r.guest)} className={white}>
            <Icon d={PENCIL} size={16} />
            {t.editReply}
          </button>
        )}
      </div>
    </li>
  );
}

function ReplyDialog({ t, r, onClose, onSend }: { t: T; r: ReviewView; onClose: () => void; onSend: (text: string) => Promise<string | null> }) {
  const [text, setText] = useState(r.reply);
  const [err, setErr] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    const v = text.trim();
    if (!v) return setErr(t.eReply);
    if (v.length > REPLY_MAX) return setErr(t.eReplyLong.replace("{n}", String(REPLY_MAX)));
    if (r.ota === "bdc" && !confirm) return setConfirm(true);
    setBusy(true);
    const e = await onSend(v);
    setBusy(false);
    if (e) {
      setConfirm(false);
      setErr(e);
    }
  };
  const label = confirm ? t.yesSend : r.reply ? t.saveReply : t.postReply;
  const rule = { abb: t.ruleAbb, bdc: t.ruleBdc, exp: t.ruleExp }[r.ota as "abb" | "bdc" | "exp"] ?? "";
  return (
    <Dialog
      title={t.replyTitle}
      onClose={onClose}
      closeLabel={t.close}
      footer={
        <>
          <button type="button" onClick={send} disabled={busy} className={`${bbtn.primary} flex-1 disabled:opacity-60`}>
            {label}
          </button>
          {confirm && (
            <button type="button" onClick={() => setConfirm(false)} className={bbtn.secondary}>
              {t.edit}
            </button>
          )}
          <button type="button" onClick={onClose} className={bbtn.secondary}>
            {t.cancel}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-1 rounded-[10px] border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-3">
        <span className="text-[13px] text-[#6B7280]">
          {[r.plat, r.prop].filter(Boolean).join(" · ")} · <span dir="ltr">{r.scoreText}</span>
        </span>
        <span className="text-[15px] font-semibold">{r.guest}</span>
        {r.text && <span className="whitespace-pre-line text-[14px] leading-[1.6]">{r.text}</span>}
      </div>
      {confirm ? (
        <div role="alert" className="flex flex-col gap-2 rounded-[10px] border border-[#FCD34D] bg-[#FFFBEB] px-3.5 py-3 text-[14px] leading-[1.6] text-[#92400E]">
          <strong>{t.confirmBdc}</strong>
          <span className="whitespace-pre-line text-[#374151]">{text.trim()}</span>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="rtext" className="text-[14px] font-semibold">
              {t.replyLabel}
            </label>
            <textarea
              id="rtext"
              rows={5}
              value={text}
              maxLength={REPLY_MAX + 100}
              onChange={(e) => {
                setText(e.target.value);
                setErr("");
              }}
              aria-invalid={Boolean(err)}
              aria-describedby={err ? "rtext-err" : undefined}
              className={textareaClass}
            />
            {err && (
              <span id="rtext-err" role="alert" className="text-[13px] text-[#B91C1C]">
                {err}
              </span>
            )}
          </div>
          {rule && (
            <div role="note" className="rounded-lg bg-[#EFF6FF] px-3 py-2.5 text-[13px] leading-[1.6] text-[#1E3A8A]">
              {rule}
            </div>
          )}
        </>
      )}
    </Dialog>
  );
}

type GForm = { stars: { clean: number; comm: number; rules: number }; text: string; again: "yes" | "no" | "" };

function GuestDialog({ t, g, onClose, onSend }: { t: T; g: GuestView; onClose: () => void; onSend: (f: GForm) => Promise<Record<string, string> | null> }) {
  const [f, setF] = useState<GForm>({ stars: { clean: 0, comm: 0, rules: 0 }, text: "", again: "" });
  const [e, setE] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const send = async () => {
    const errs: Record<string, string> = {};
    if (!f.stars.clean || !f.stars.comm || !f.stars.rules) errs.stars = t.eStars;
    if (!f.text.trim()) errs.gtext = t.eGText;
    if (!f.again) errs.again = t.eAgain;
    if (Object.keys(errs).length) return setE(errs);
    setBusy(true);
    const r = await onSend({ ...f, text: f.text.trim() });
    setBusy(false);
    if (r) setE(r);
  };
  const title = t.gTitle.replace("{n}", g.guest);
  return (
    <Dialog
      title={title}
      onClose={onClose}
      closeLabel={t.close}
      footer={
        <>
          <button type="button" onClick={send} disabled={busy} className={`${bbtn.primary} flex-1 disabled:opacity-60`}>
            {t.sendReview}
          </button>
          <button type="button" onClick={onClose} className={bbtn.secondary}>
            {t.cancel}
          </button>
        </>
      }
    >
      <span className="text-[13px] text-[#6B7280]">{["Airbnb", g.prop, g.out].filter(Boolean).join(" · ")}</span>
      <div className="flex flex-col gap-2.5">
        {(["clean", "comm", "rules"] as const).map((k) => (
          <div key={k} role="radiogroup" aria-label={t.cats[k]} className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="flex-[1_1_180px] text-[14px] font-semibold">{t.cats[k]}</span>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={f.stars[k] >= n}
                  aria-label={t.starAria.replace("{l}", t.cats[k]).replace("{n}", String(n))}
                  onClick={() => {
                    setF({ ...f, stars: { ...f.stars, [k]: n } });
                    setE({ ...e, stars: "" });
                  }}
                  className={`flex h-9 w-9 cursor-pointer items-center justify-center border-0 bg-transparent ${f.stars[k] >= n ? "text-[#F59E0B]" : "text-[#D1D5DB]"}`}
                >
                  <Star size={22} fill={f.stars[k] >= n} />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {e.stars && (
        <span role="alert" className="text-[13px] text-[#B91C1C]">
          {e.stars}
        </span>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="gtext" className="text-[14px] font-semibold">
          {t.publicReview}
        </label>
        <textarea
          id="gtext"
          rows={4}
          value={f.text}
          maxLength={GUEST_REVIEW_MAX}
          onChange={(ev) => {
            setF({ ...f, text: ev.target.value });
            setE({ ...e, gtext: "" });
          }}
          aria-invalid={Boolean(e.gtext)}
          className={textareaClass}
        />
        {e.gtext && (
          <span role="alert" className="text-[13px] text-[#B91C1C]">
            {e.gtext}
          </span>
        )}
      </div>
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="p-0 pb-2 text-[14px] font-semibold">{t.hostAgain}</legend>
        <div className="flex gap-2">
          {(["yes", "no"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={f.again === v}
              onClick={() => {
                setF({ ...f, again: v });
                setE({ ...e, again: "" });
              }}
              className={`${chip} !h-10`}
            >
              {v === "yes" ? t.yes : t.no}
            </button>
          ))}
        </div>
        {e.again && (
          <span role="alert" className="text-[13px] text-[#B91C1C]">
            {e.again}
          </span>
        )}
      </fieldset>
      <p className="m-0 text-[13px] leading-[1.6] text-[#6B7280]">{t.gNote}</p>
    </Dialog>
  );
}

