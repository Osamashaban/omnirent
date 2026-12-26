import { PauseBanner } from "./Paused";

// The main column of a broker page. Its own file so client components can use
// it without pulling in the server-only frame (which loads the Alerts count).
// The paused-account banner (Claude Design AccountPaused) sits at the top of
// every page body.
export function BrokerMain({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <main className={`flex w-full min-w-0 max-w-[1280px] flex-1 flex-col gap-6 px-4 py-4 min-[900px]:px-9 min-[900px]:py-8 ${className}`}>
      <PauseBanner />
      {children}
    </main>
  );
}
