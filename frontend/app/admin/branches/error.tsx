"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function BranchesError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load branches"
      description="An unexpected error occurred while fetching your branches."
      error={error}
      onRetry={reset}
    />
  );
}