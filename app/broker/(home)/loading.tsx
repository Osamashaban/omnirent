// Pulsing blocks while Home loads.
export default function Loading() {
  return (
    <main aria-busy="true" className="flex w-full min-w-0 max-w-[1280px] flex-1 flex-col gap-3.5 p-4 min-[900px]:gap-[18px] min-[900px]:px-9 min-[900px]:pt-6 min-[900px]:pb-9">
      <span className="block h-12 w-full animate-pulse rounded-xl bg-[#F3F4F6]" />
      <span className="block h-8 w-64 animate-pulse rounded-md bg-[#E5E7EB]" />
      <div className="grid items-start gap-3.5 min-[900px]:grid-cols-[minmax(0,1fr)_320px] min-[900px]:gap-[18px]">
        <div className="flex flex-col gap-2.5">
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className="block h-[72px] animate-pulse rounded-xl bg-[#F3F4F6]" />
          ))}
        </div>
        <div className="flex flex-col gap-3.5">
          <span className="block h-44 animate-pulse rounded-xl bg-[#F3F4F6]" />
          <span className="block h-28 animate-pulse rounded-xl bg-[#F3F4F6]" />
        </div>
      </div>
    </main>
  );
}
