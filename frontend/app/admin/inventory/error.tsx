"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function InventoryError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load inventory"
      description="An unexpected error occurred while fetching inventory."
      error={error}
      onRetry={reset}
    />
  );
}