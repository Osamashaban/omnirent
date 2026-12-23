// Loading state of Ops › Settings › Trial and plans (design v97): four grey blocks.
export default function Loading() {
  return (
    <div className="flex min-h-screen bg-[#F9FAFB] p-4 min-[900px]:ps-[288px] min-[900px]:pe-10 min-[900px]:pt-[150px]">
      <div aria-busy="true" className="flex w-full max-w-[1100px] flex-col gap-3 self-start">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-[90px] animate-pulse rounded-xl bg-[#F3F4F6]" />
        ))}
      </div>
    </div>
  );
}
