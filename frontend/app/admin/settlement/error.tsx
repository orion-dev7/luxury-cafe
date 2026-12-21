"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function SettlementError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load settlement"
      description="An unexpected error occurred while loading settlement."
      error={error}
      onRetry={reset}
    />
  );
}