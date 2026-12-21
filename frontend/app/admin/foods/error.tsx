"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function AdminFoodsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load food menu"
      description="An unexpected error occurred while fetching food items."
      error={error}
      onRetry={reset}
    />
  );
}