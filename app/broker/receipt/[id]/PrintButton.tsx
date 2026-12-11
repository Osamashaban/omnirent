"use client";

// Opens the browser's print dialog, where the receipt can be saved as a PDF.
export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="inline-flex h-11 cursor-pointer items-center rounded-lg border-0 bg-[#639922] px-4 text-[15px] font-semibold text-white">
      {label}
    </button>
  );
}
