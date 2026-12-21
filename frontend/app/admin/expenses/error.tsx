"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function ExpensesError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load expenses"
      description="An unexpected error occurred while fetching your expenses."
      error={error}
      onRetry={reset}
    />
  );
}