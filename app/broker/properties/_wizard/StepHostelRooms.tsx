"use client";

import { Bed } from "@/components/broker/property-icons";
import { formatMoney } from "@/lib/property-rules";
import { V110_DICTS } from "@/lib/v110-i18n";
import type { StepProps } from "./types";

type Room = NonNullable<StepProps["options"]["hostelRooms"]>[number];

// "20 beds in 3 dorms, and 3 private rooms" and one line per room.
export function hostelLines(rooms: readonly Room[], lang: StepProps["lang"], currency: string): { total: string; lines: string[] } {
  const v = V110_DICTS[lang].hostel;
  const dorms = rooms.filter((r) => r.dorm);
  const privs = rooms.filter((r) => !r.dorm);
  const beds = dorms.reduce((n, r) => n + r.beds * r.qty, 0);
  const dormCount = dorms.reduce((n, r) => n + r.qty, 0);
  const roomCount = privs.reduce((n, r) => n + r.qty, 0);
  return {
    total: rooms.length ? v.total(beds, dormCount, roomCount) : v.noRooms,
    lines: rooms.map((r) =>
      [
        v.dormLine(r.name, r.qty),
        r.dorm ? v.bedsSold(r.beds * r.qty) : v.roomsSold(r.qty),
        r.dorm ? v.perBed(formatMoney(r.price, currency, lang)) : v.perRoom(formatMoney(r.price, currency, lang)),
      ].join(" · "),
    ),
  };
}

// Step 3 of the hostel form (design v110, board HostelPropForm): rooms and
// dorms live on the Rooms and beds page; this shows what is there.
export function StepHostelRooms({ form, lang, options, openRooms }: StepProps) {
  const v = V110_DICTS[lang].hostel;
  const rooms = options.hostelRooms ?? [];
  const { total, lines } = hostelLines(rooms, lang, form.currency);
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-[#E5E7EB] bg-white p-5 min-[900px]:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-[18px] font-bold">{v.roomsTitle}</h2>
        <p className="m-0 text-[14px] leading-[1.6] text-[#4B5563]">{v.roomsBody}</p>
      </div>
      {rooms.length ? (
        <div className="flex flex-col gap-2 rounded-lg border border-[#E5E7EB] p-4">
          <span className="text-[15px] font-bold">{total}</span>
          <ul className="m-0 flex flex-col gap-1.5 p-0">
            {lines.map((l, i) => (
              <li key={i} className="flex list-none items-center gap-2 text-[14px] text-[#374151]">
                <Bed />
                {l}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="m-0 rounded-lg border border-dashed border-[#D1D5DB] px-4 py-6 text-center text-[14px] text-[#4B5563]">{v.noneYet}</p>
      )}
      <div>
        <button
          type="button"
          onClick={openRooms}
          className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-[#D1D5DB] bg-white px-4 text-[15px] font-semibold text-[#111827]"
        >
          {v.open}
        </button>
      </div>
    </section>
  );
}
