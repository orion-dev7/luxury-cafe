"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function PerformanceError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load performance"
      description="An unexpected error occurred while fetching performance."
      error={error}
      onRetry={reset}
    />
  );
}