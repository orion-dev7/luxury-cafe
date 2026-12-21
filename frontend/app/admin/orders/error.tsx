"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function OrdersError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load orders"
      description="An unexpected error occurred while fetching orders."
      error={error}
      onRetry={reset}
    />
  );
}