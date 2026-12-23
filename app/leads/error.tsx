"use client";

import { PageError } from "@/components/ops/PageError";

export default function LeadsError({ reset }: { error: Error; reset: () => void }) {
  return <PageError reset={reset} />;
}
