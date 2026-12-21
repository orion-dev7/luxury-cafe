"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function AdminCategoriesError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load categories"
      description="An unexpected error occurred while fetching your menu categories."
      error={error}
      onRetry={reset}
    />
  );
}