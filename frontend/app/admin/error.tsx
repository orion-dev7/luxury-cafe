"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function AdminDashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load dashboard overview"
      description="An unexpected error occurred while fetching menu metrics."
      error={error}
      onRetry={reset}
    />
  );
}