"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function PurchasesError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load purchases"
      description="An unexpected error occurred while fetching your purchase history."
      error={error}
      onRetry={reset}
    />
  );
}