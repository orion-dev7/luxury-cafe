"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function StaffDetailError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load staff details"
      description="An unexpected error occurred while fetching this staff member."
      error={error}
      onRetry={reset}
    />
  );
}