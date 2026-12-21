"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function NotificationsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load notifications"
      description="An unexpected error occurred while fetching notifications."
      error={error}
      onRetry={reset}
    />
  );
}