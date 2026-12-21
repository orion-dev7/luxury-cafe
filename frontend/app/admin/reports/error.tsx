"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function ReportsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load reports"
      description="An unexpected error occurred while loading reports."
      error={error}
      onRetry={reset}
    />
  );
}