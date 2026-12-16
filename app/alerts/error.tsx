"use client";

import { PageError } from "@/components/ops/PageError";

export default function AlertsError({ reset }: { error: Error; reset: () => void }) {
  return <PageError reset={reset} />;
}
