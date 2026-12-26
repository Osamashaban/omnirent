"use client";

// Booking stages and conflicts (Claude Design v106, BookDetailSafe): the
// stage stepper, where the booking came from, one "needs your attention"
// panel with a fix for each item, and only the actions the stage allows.

import Link from "next/link";
import type { BookingView } from "@/lib/booking-data";
import { DIRECT, dueOf } from "@/lib/booking-rules";
import { STEPS, attentionFor, stageActions, type Attention, type StageAction } from "@/lib/booking-safety";
import { SYNC_DICTS, bookingSource, fill } from "@/lib/sync-status";
import { changeStage, confirmDirect } from "@/app/actions/bookings";
import { Alert } from "@/components/broker/booking-icons";
import { bbtn } from "@/components/broker/booking-ui";
import type { BookingsCtx } from "./useBookings";
import type { Dlg } from "./BookingsApp";

const STAGE_STYLE: Record<BookingView["life"], string> = {
  request: "bg-[#FEF3C7] text-[#92400E]",
  confirmed: "bg-[#DBEAFE] text-[#1D4ED8]",
  in: "bg-[#DCFCE7] text-[#15803D]",
  out: "bg-[#F3F4F6] text-[#374151]",
  cancelled: "bg-[#FEE2E2] text-[#B91C1C]",
  noshow: "bg-[#FEE2E2] text-[#B91C1C]",
};

export function StageChip({ ctx, b }: { ctx: BookingsCtx; b: BookingView }) {
  return <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-[12px] font-bold ${STAGE_STYLE[b.life]}`}>{ctx.t.v106.st[b.life]}</span>;
}

// "Source: Manual (WhatsApp)", "Channel: Airbnb" or "Imported (before
// connecting)".
export function sourceText(ctx: BookingsCtx, b: BookingView): string {
  const { t } = ctx;
  const src = bookingSource({ platform: b.platform, bookedAt: b.bookedAt, liveSince: ctx.data.liveSince });
  const st = SYNC_DICTS[ctx.lang];
  if (src === "manual") return t.v106.source(fill(st.srcManual, { s: t.sources[b.source as keyof typeof t.sources] ?? t.sources.other }));
  if (src === "imported") return t.v106.source(st.srcImported);
  return t.v106.source(fill(st.srcChannel, { p: b.platformName }));
}

export function attentionOf(ctx: BookingsCtx, b: BookingView): Attention[] {
  const g = b.guestId ? ctx.data.guests.find((x) => x.id === b.guestId) : undefined;
  const nightlyAvg = b.nightly.length ? b.nightly.reduce((a, n) => a + n.p, 0) / b.nightly.length : 0;
  return attentionFor(
    {
      platform: b.platform,
      stage: b.life,
      arrival: b.arrival,
      adults: b.adults,
      children: b.children,
      maxGuests: b.maxGuests,
      due: dueOf(b),
      payState: b.payState,
      conflictReason: b.conflictReason,
      nightlyAvg,
      unitRate: b.unitRate,
    },
    { today: ctx.data.today, guestBlocked: Boolean(g?.blocked), doubleBooked: ctx.over.has(b.id) },
  );
}

export function StagePanel({ ctx, b, setDlg, canEditGuests }: { ctx: BookingsCtx; b: BookingView; setDlg: (d: Dlg | null) => void; canEditGuests: boolean }) {
  const { t } = ctx;
  const g = b.guestId ? ctx.data.guests.find((x) => x.id === b.guestId) : undefined;
  const att = attentionOf(ctx, b);
  const actions = stageActions(b.life, b.platform, b, ctx.data.today);
  const idx = STEPS.indexOf(b.life);
  const ended = b.life === "cancelled" || b.life === "noshow";

  const confirm = async () => {
    const r = await ctx.run(() => confirmDirect(b.id));
    if (r?.ok) ctx.say(t.v106.tConfirmed);
    else if (r) ctx.say(t.err.gone);
  };
  const stage = async (a: "checkin" | "checkout" | "noshow") => {
    const r = await ctx.run(() => changeStage(b.id, a));
    if (r?.ok) ctx.say(a === "checkin" ? t.v106.tIn : a === "checkout" ? t.v106.tOut : t.v106.tNoShow);
    else if (r) ctx.say(t.err.gone);
  };
  const run = (a: StageAction) => (a === "confirm" ? confirm() : a === "cancel" ? setDlg({ k: "cancel" }) : stage(a));

  const line = (a: Attention): { text: string; fix: React.ReactNode } => {
    switch (a.kind) {
      case "confirmToday":
        return { text: t.v106.attConfirm, fix: actions.includes("confirm") ? fixBtn(t.v106.fixConfirm, confirm) : null };
      case "unpaid":
        return { text: t.v106.attUnpaid(t.money(a.due ?? 0, b.currency)), fix: ctx.data && b.collect === "property" ? fixBtn(t.v106.fixPay, () => setDlg({ k: "pay" })) : null };
      case "overCap":
        return { text: t.v106.attOverCap(a.guests ?? 0, a.cap ?? 0), fix: canEditGuests ? fixBtn(t.v106.fixGuests, () => setDlg({ k: "edit" })) : null };
      case "dnr":
        return {
          text: t.v106.attDnr(g?.blockReason ?? ""),
          fix: b.guestId ? (
            <Link href={`/broker/guests?open=${encodeURIComponent(b.guestId)}`} className={bbtn.sSecondary}>
              {t.v106.fixProfile}
            </Link>
          ) : null,
        };
      case "conflict":
        return { text: t.v106.attConflict(a.reason ?? ""), fix: canEditGuests ? fixBtn(t.v106.fixConflict, () => setDlg({ k: "edit" })) : null };
      default:
        return { text: t.v106.attFarRate(t.money(a.rate ?? 0, b.currency)), fix: null };
    }
  };
  const fixBtn = (label: string, onClick: () => void) =>
    ctx.readOnly ? null : (
      <button type="button" disabled={ctx.busy} onClick={onClick} className={bbtn.sSecondary}>
        {label}
      </button>
    );

  return (
    <div className="flex flex-col gap-3">
      <span className="text-[13px] text-[#4B5563]">{sourceText(ctx, b)}</span>
      {b.cancelReason && <span className="text-[13px] text-[#4B5563]">{t.v106.cancelledWhy(b.cancelReason)}</span>}
      {!ended && (
        <ol className="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label={t.v106.st[b.life]}>
          {STEPS.map((s, i) => (
            <li
              key={s}
              aria-current={i === idx ? "step" : undefined}
              className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${i < idx ? "bg-[#EAF3DE] text-[#27500A]" : i === idx ? "bg-[#54821C] text-white" : "bg-[#F3F4F6] text-[#6B7280]"}`}
            >
              {t.v106.steps[s]}
            </li>
          ))}
        </ol>
      )}
      {att.length > 0 && (
        <div role="alert" className="flex flex-col gap-2.5 rounded-[10px] border border-[#FCD34D] bg-[#FFFBEB] px-3.5 py-3 text-[14px] text-[#78350F]">
          <span className="flex items-center gap-2 font-bold">
            <Alert size={18} />
            {t.v106.attTitle(att.length)}
          </span>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {att.map((a) => {
              const l = line(a);
              return (
                <li key={a.kind} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="leading-[1.6]">{l.text}</span>
                  {l.fix}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {actions.length > 0 && !ctx.readOnly && (
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-[#374151]">{t.v106.actionsNow}</span>
          <div className="flex flex-wrap gap-2">
            {actions.map((a) => (
              <button
                key={a}
                type="button"
                disabled={ctx.busy}
                onClick={() => run(a)}
                className={a === "cancel" || a === "noshow" ? bbtn.sDanger : a === "confirm" ? bbtn.sPrimary : bbtn.sSecondary}
              >
                {t.v106[a]}
              </button>
            ))}
          </div>
          {b.platform === DIRECT && <span className="text-[12px] text-[#6B7280]">{t.v106.orderNote}</span>}
        </div>
      )}
    </div>
  );
}
