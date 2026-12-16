// Pulsing blocks while Account settings loads, as in the design's loading state.
export default function Loading() {
  return (
    <main aria-busy="true" className="flex w-full min-w-0 max-w-[1100px] flex-1 flex-col gap-3 px-4 py-4 min-[900px]:gap-[18px] min-[900px]:px-9 min-[900px]:pb-9 min-[900px]:pt-6">
      <div className="flex flex-col gap-2 max-[899px]:hidden">
        <span className="block h-8 w-56 animate-pulse rounded-md bg-[#E5E7EB]" />
        <span className="block h-4 w-[520px] max-w-full animate-pulse rounded-md bg-[#F3F4F6]" />
      </div>
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="h-[90px] animate-pulse rounded-xl bg-[#F3F4F6]" />
      ))}
    </main>
  );
}
