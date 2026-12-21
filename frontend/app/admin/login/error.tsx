"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function AdminLoginError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Sign-in failed"
      description="An unexpected error occurred. Please try again."
      error={error}
      onRetry={reset}
    />
  );
}