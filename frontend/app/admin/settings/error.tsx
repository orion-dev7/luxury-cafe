"use client";

import ErrorState from "@/components/shared/ErrorState";

export default function SettingsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Failed to load settings"
      description="An unexpected error occurred while fetching settings."
      error={error}
      onRetry={reset}
    />
  );
}