"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function PromotionsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load promotions"
      description="An unexpected error occurred while fetching promotions."
      error={error}
      onRetry={reset}
    />
  );
}