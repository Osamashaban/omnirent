// Loading state of Ops › Alerts (design v104): grey cards.
export default function Loading() {
  return (
    <div className="flex min-h-screen bg-[#F9FAFB] p-4 min-[900px]:ps-[288px] min-[900px]:pe-10 min-[900px]:pt-[150px]">
      <div aria-busy="true" className="flex w-full max-w-[1240px] flex-col gap-3 self-start">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-[140px] animate-pulse rounded-xl bg-[#F3F4F6]" />
        ))}
      </div>
    </div>
  );
}
