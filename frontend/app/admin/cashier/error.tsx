"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function CashierError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load cashier workspace"
      description="An unexpected error occurred while opening the cashier."
      error={error}
      onRetry={reset}
    />
  );
}