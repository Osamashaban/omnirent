// The "no access" panel (design v103) on its own, so client components can
// show it without pulling in the server-only page frame.

export function NoAccessPanel({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-white px-6 py-11 text-center">
      <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#F3F4F6] text-[#374151]">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      </span>
      <h2 className="m-0 text-[19px] font-bold">{title}</h2>
      <p className="m-0 max-w-[460px] text-[15px] leading-[1.6] text-[#4B5563]">{text}</p>
    </div>
  );
}
