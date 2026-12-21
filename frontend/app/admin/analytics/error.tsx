"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function AnalyticsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load analytics"
      description="An unexpected error occurred while loading menu analytics."
      error={error}
      onRetry={reset}
    />
  );
}