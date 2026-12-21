"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function StaffError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load staff"
      description="An unexpected error occurred while fetching staff."
      error={error}
      onRetry={reset}
    />
  );
}