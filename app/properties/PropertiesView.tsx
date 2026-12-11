"use client";

// Ops › Properties, view only (Claude Design Ops_Properties, v98): every
// account's properties with their platforms, live state and what needs
// attention, and a details drawer with units and rooms. Nothing here can be
// edited.

import { useEffect, useState } from "react";
import { OPS_PROPS_DICTS, type OpsPropsDict, type OpsPropsLang } from "@/lib/ops-properties-i18n";
import { fill, kpis, num, shownWith, stateLabel, type OpsProperty, type PlatState, type Seg } from "@/lib/ops-properties-rules";
import { prettyMobile, whatsappLink } from "@/lib/leads-rules";

const btn = "inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 font-semibold no-underline";
const pill = "inline-block whitespace-nowrap rounded-full px-2 py-[3px] text-[12px] font-bold";
const card = "rounded-xl border border-[#E5E7EB] bg-white";
const input = "box-border h-10 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-[14px] text-[#111827]";

const ST_STYLE: Record<PlatState, string> = {
  ok: "bg-[#DCFCE7] text-[#15803D]",
  wait: "bg-[#FEF3C7] text-[#92400E]",
  issue: "bg-[#FEE2E2] text-[#B91C1C]",
  attention: "bg-[#FEE2E2] text-[#B91C1C]",
  off: "bg-[#F3F4F6] text-[#4B5563]",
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
const CircleCheck = () => (
  <Svg size={24}>
    <circle cx="12" cy="12" r="10" />
    <path d="m9 12 2 2 4-4" />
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
const LockIcon = () => (
  <Svg size={12}>
    <rect width="18" height="11" x="3" y="11" rx="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </Svg>
);

function PlatformChip({ p, t }: { p: OpsProperty["platforms"][number]; t: OpsPropsDict }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white py-[3px] pe-1 ps-1 text-[12px] font-semibold text-[#111827]">
      <span aria-hidden="true" className="flex h-[18px] w-[18px] items-center justify-center rounded text-[10px] font-bold text-white" style={{ background: p.color }}>
        {p.initial}
      </span>
      {p.name}
      <span className={`${pill} ${ST_STYLE[p.state]}`}>{stateLabel(p.state, t)}</span>
    </span>
  );
}

export function PropertiesView({ lang, initial, canOnboarding }: { lang: OpsPropsLang; initial: { properties: OpsProperty[] }; canOnboarding: boolean }) {
  const t = OPS_PROPS_DICTS[lang];
  const [data, setData] = useState(initial);
  useEffect(() => setData(initial), [initial]);
  const [q, setQ] = useState("");
  const [seg, setSeg] = useState<Seg>("all");
  const [issues, setIssues] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const all = data.properties;
  const k = kpis(all);
  const shown = shownWith(all, { q, seg, issues });
  const openOne = all.find((p) => p.id === open) ?? null;

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <h1 className="m-0 text-[22px] font-bold min-[900px]:text-[28px]">{t.title}</h1>
        <p className="m-0 text-[15px] leading-[1.6] text-[#4B5563]">{t.lead}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 min-[900px]:grid-cols-4">
        {(
          [
            [t.kAcc, k.accounts, ""],
            [t.kProps, k.properties, ""],
            [t.kUnits, k.units, ""],
            [t.kIssues, k.attention, k.attention ? "text-[#B91C1C]" : ""],
          ] as const
        ).map(([label, v, tone]) => (
          <div key={label} className={`${card} flex flex-col gap-1 px-4 py-3.5`}>
            <span className="text-[13px] text-[#4B5563]">{label}</span>
            <span className={`text-[24px] font-bold ${tone}`}>{num(v)}</span>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <label className="relative flex min-w-[240px] flex-1 items-center">
          <span className="absolute start-3 flex text-[#6B7280]">
            <SearchIcon />
          </span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label={t.search} placeholder={t.search} className={`${input} ps-10`} />
        </label>
        <select aria-label={t.type} value={seg} onChange={(e) => setSeg(e.target.value as Seg)} className="box-border h-10 w-[150px] rounded-lg border border-[#D1D5DB] bg-white px-3 text-[14px] text-[#111827]">
          <option value="all">{t.allTypes}</option>
          <option value="apt">{t.apartments}</option>
          <option value="hostel">{t.hostels}</option>
        </select>
        <button
          type="button"
          aria-pressed={issues}
          onClick={() => setIssues(!issues)}
          className="h-10 cursor-pointer rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-[14px] font-medium text-[#111827] aria-pressed:border-[#639922] aria-pressed:bg-[#EAF3DE] aria-pressed:font-semibold aria-pressed:text-[#27500A]"
        >
          {t.issuesOnly}
        </button>
      </div>

      {shown.length ? (
        <ul className="m-0 flex flex-col gap-2.5 p-0">
          {shown.map((p) => (
            <li key={p.id} className={`${card} grid list-none gap-x-4 gap-y-2 p-3.5 min-[900px]:grid-cols-[minmax(240px,1fr)_minmax(0,auto)_auto]`}>
              <div className="flex min-w-0 flex-col gap-0.5">
                <button type="button" onClick={() => setOpen(p.id)} aria-label={fill(t.open, { n: p.name })} className="cursor-pointer self-start border-0 bg-transparent p-0 text-start text-[15px] font-bold text-[#3B6D11] underline">
                  {p.name}
                </button>
                <span className="text-[13px] text-[#374151]">
                  {p.account} · {p.owner}
                </span>
                <span className="text-[12px] text-[#6B7280]">{[p.city, p.hostel ? t.hostel : t.apartments, p.size].filter(Boolean).join(" · ")}</span>
              </div>
              <div className="flex min-w-0 flex-col gap-1.5 min-[900px]:items-end">
                <div className="flex flex-wrap gap-1.5 min-[900px]:justify-end">
                  {p.platforms.map((x) => (
                    <PlatformChip key={x.name} p={x} t={t} />
                  ))}
                </div>
                <span className="text-[12px] text-[#6B7280]">{fill(t.lastUpdate, { u: p.update })}</span>
              </div>
              <div className="flex flex-wrap items-start gap-1.5 min-[900px]:min-w-[110px] min-[900px]:flex-col min-[900px]:items-end">
                <span className={`${pill} ${p.live ? "bg-[#DCFCE7] text-[#15803D]" : "bg-[#F3F4F6] text-[#4B5563]"}`}>{p.live ? t.live : t.notLive}</span>
                {p.attention ? <span className={`${pill} bg-[#FEE2E2] text-[#B91C1C]`}>{t.needsAttention}</span> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className={`${card} flex flex-col items-center gap-2.5 border-dashed px-6 py-11 text-center`}>
          <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#EAF3DE] text-[#3B6D11]">
            <CircleCheck />
          </span>
          <h2 className="m-0 text-[19px] font-bold">{all.length === 0 ? t.emptyNoneTitle : t.emptyTitle}</h2>
          <p className="m-0 max-w-[460px] text-[15px] leading-[1.6] text-[#4B5563]">{all.length === 0 ? t.emptyNone : t.emptyFilter}</p>
        </div>
      )}

      {openOne ? <PropertyDrawer t={t} p={openOne} canOnboarding={canOnboarding} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function PropertyDrawer({ t, p, canOnboarding, onClose }: { t: OpsPropsDict; p: OpsProperty; canOnboarding: boolean; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  const rows: [string, React.ReactNode][] = [
    [t.address, p.address || "—"],
    [t.checkInOut, <span key="c" dir="ltr">{`${p.checkIn} · ${p.checkOut}`}</span>],
    [t.status, p.live ? t.live : t.notLiveYet],
    [t.size, p.size],
    [t.lastUpdateLabel, p.update],
  ];
  return (
    <div className="fixed inset-0 z-[45] flex justify-end bg-[rgba(17,24,39,0.35)]" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={p.name}
        onClick={(e) => e.stopPropagation()}
        className="box-border flex h-full w-[540px] max-w-full flex-col bg-white shadow-[-8px_0_30px_rgba(0,0,0,0.15)] rtl:shadow-[8px_0_30px_rgba(0,0,0,0.15)]"
      >
        <div className="flex items-start gap-3 border-b border-[#E5E7EB] px-5 py-[18px]">
          <div className="flex flex-1 flex-col items-start gap-1">
            <h2 className="m-0 text-[20px] font-bold">{p.name}</h2>
            <span className="text-[14px] text-[#374151]">
              {p.account} · {p.owner}
              {p.mobile ? (
                <>
                  {" · "}
                  <span dir="ltr" className="whitespace-nowrap">
                    {prettyMobile(p.mobile)}
                  </span>
                </>
              ) : null}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[12px] font-semibold text-[#374151]">
              <LockIcon />
              {t.viewOnly}
            </span>
          </div>
          <button type="button" onClick={onClose} aria-label={t.close} className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-[#4B5563]">
            <XIcon />
          </button>
        </div>
        <div className="flex flex-1 flex-col gap-[18px] overflow-y-auto px-5 py-[18px]">
          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[14px]">
            {rows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-[#6B7280]">{k}</dt>
                <dd className="m-0 text-[#111827]">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-col gap-2">
            <h3 className="m-0 text-[15px] font-bold">{t.platforms}</h3>
            {p.platforms.length ? (
              <div className="flex flex-wrap gap-1.5">
                {p.platforms.map((x) => (
                  <PlatformChip key={x.name} p={x} t={t} />
                ))}
              </div>
            ) : (
              <span className="text-[14px] text-[#6B7280]">{t.noPlatforms}</span>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="m-0 text-[15px] font-bold">{t.unitsRooms}</h3>
            {p.unitList.length ? (
              <ul className="m-0 flex flex-col gap-2 p-0">
                {p.unitList.map((u, i) => (
                  <li key={i} className="list-none rounded-[10px] border border-[#E5E7EB] px-3 py-2.5 text-[14px]">
                    <div>
                      <strong>{u.name}</strong>{" "}
                      <span className="text-[#6B7280]">
                        {u.kind} · {u.size} {fill(t.times, { n: num(u.qty) })}
                      </span>
                    </div>
                    {u.price ? <div className="text-[#111827]">{fill(t.basePrice, { p: u.price })}</div> : null}
                    <div className={`text-[13px] ${u.bad ? "font-semibold text-[#B91C1C]" : "text-[#4B5563]"}`}>{u.match}</div>
                  </li>
                ))}
              </ul>
            ) : (
              <span className="text-[14px] text-[#6B7280]">{t.noUnits}</span>
            )}
          </div>
        </div>
        <div className="flex gap-3 border-t border-[#E5E7EB] px-5 py-4">
          {p.mobile ? (
            <a href={whatsappLink(p.mobile)} target="_blank" rel="noopener noreferrer" className={`${btn} h-11 flex-1 bg-[#639922] text-[15px] text-white`}>
              <Chat />
              {t.messageOwner}
            </a>
          ) : null}
          {canOnboarding ? (
            <a href={`/onboarding?account=${encodeURIComponent(p.accountId)}`} className={`${btn} h-11 flex-1 border border-[#D1D5DB] bg-white text-[15px] text-[#111827]`}>
              {t.openOnboarding}
            </a>
          ) : null}
        </div>
      </section>
    </div>
  );
}
