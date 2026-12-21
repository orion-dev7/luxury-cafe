"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function CashierPerformanceError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load cashier performance"
      description="An unexpected error occurred while fetching cashier performance."
      error={error}
      onRetry={reset}
    />
  );
}