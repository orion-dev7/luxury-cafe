"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function QrError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load QR code"
      description="An unexpected error occurred while loading the restaurant QR code."
      error={error}
      onRetry={reset}
    />
  );
}