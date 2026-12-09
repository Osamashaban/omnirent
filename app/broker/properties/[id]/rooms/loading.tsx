// Pulsing rows while the Rooms and beds page loads, as on the design.
export default function Loading() {
  return (
    <main aria-busy="true" className="flex w-full min-w-0 max-w-[1280px] flex-1 flex-col gap-3.5 p-4 min-[900px]:gap-[18px] min-[900px]:px-9 min-[900px]:pt-6 min-[900px]:pb-9">
      <span className="block h-5 w-48 animate-pulse rounded-md bg-[#E5E7EB]" />
      <span className="block h-9 w-64 animate-pulse rounded-md bg-[#E5E7EB]" />
      <div className="flex flex-col gap-2.5">
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i} className="block h-16 animate-pulse rounded-[10px] bg-[#F3F4F6]" />
        ))}
      </div>
    </main>
  );
}
