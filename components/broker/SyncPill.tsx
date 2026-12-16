// The one sync status pill (Claude Design v106, TrustSyncStatus), used on the
// properties list, units and rates, the calendar, bookings and Channels.
// Five states, each with its own colour and icon; an error always says why
// and carries one action.

import { AlertCircle, CheckCircle, Pencil } from "@/components/ops/icons";
import { Clock, Plug } from "@/components/broker/property-icons";
import { errorReason, fill, syncLabel, type SyncDict, type SyncState, type UnitSync } from "@/lib/sync-status";

const STYLE: Record<SyncState, string> = {
  none: "bg-[#F3F4F6] text-[#374151]",
  waiting: "bg-[#DBEAFE] text-[#1D4ED8]",
  connected: "bg-[#FEF3C7] text-[#92400E]",
  synced: "bg-[#DCFCE7] text-[#15803D]",
  error: "bg-[#FEE2E2] text-[#B91C1C]",
};

function Icon({ state }: { state: SyncState }) {
  const c = "flex-none";
  if (state === "none") return <Plug size={14} className={c} />;
  if (state === "waiting") return <Clock size={14} className={c} />;
  if (state === "connected") return <Pencil size={14} className={c} />;
  if (state === "synced") return <CheckCircle size={14} className={c} />;
  return <AlertCircle size={14} className={c} />;
}

export function SyncPill({ sync, t, at, now }: { sync: UnitSync; t: SyncDict; at: string | null; now: Date }) {
  const label = syncLabel(sync, t, at ? new Date(at) : null, now);
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-bold ${STYLE[sync.state]}`}>
      <Icon state={sync.state} />
      {label}
    </span>
  );
}

// The help line and the one action for a state, for places with room
// (property page, Channels).
export function syncHelp(sync: UnitSync, t: SyncDict): { help: string; action: string | null } {
  switch (sync.state) {
    case "none":
      return { help: t.noneHelp, action: t.actNone };
    case "waiting":
      return { help: fill(t.waitingHelp, { p: sync.platform ?? "" }), action: t.actWaiting };
    case "connected":
      return { help: t.connectedHelp, action: t.actConnected };
    case "synced":
      return { help: t.syncedHelp, action: null };
    default:
      return { help: fill(t.errorHelp, { p: sync.platform ?? "", r: errorReason(sync, t) }), action: t.actError };
  }
}

// Where the action goes: Channels for connecting and reconnecting, Home for
// going live.
export function syncActionHref(sync: UnitSync): string | null {
  if (sync.state === "connected") return "/broker";
  if (sync.state === "synced") return null;
  return "/broker/channels";
}

export function SyncBlock({ sync, t, at, now }: { sync: UnitSync; t: SyncDict; at: string | null; now: Date }) {
  const { help, action } = syncHelp(sync, t);
  const href = syncActionHref(sync);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <SyncPill sync={sync} t={t} at={at} now={now} />
      <span className="text-[13px] text-[#4B5563]">{help}</span>
      {action && href && (
        <a href={href} className="text-[13px] font-semibold text-[#54821C] underline-offset-2 hover:underline">
          {action}
        </a>
      )}
    </div>
  );
}
