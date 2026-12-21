"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function OrderHistoryError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load order history"
      description="An unexpected error occurred while fetching order history."
      error={error}
      onRetry={reset}
    />
  );
}