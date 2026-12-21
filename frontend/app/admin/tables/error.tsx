"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function TablesError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load tables"
      description="An unexpected error occurred while fetching tables."
      error={error}
      onRetry={reset}
    />
  );
}