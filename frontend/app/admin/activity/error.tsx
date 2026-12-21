"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function ActivityError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load activity"
      description="An unexpected error occurred while fetching the activity log."
      error={error}
      onRetry={reset}
    />
  );
}