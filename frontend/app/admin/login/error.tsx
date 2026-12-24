"use client";

import { useLanguage } from "@/contexts/LanguageContext";
import ErrorState from "@/components/shared/ErrorState";

export default function AdminLoginError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useLanguage();
  return (
    <ErrorState
      title={t(
        "Sign-in failed",
        "መግባት አልተሳካም",
        "Seenuun hin milkoofne",
      )}
      description={t(
        "An unexpected error occurred. Please try again.",
        "ያልተጠበቀ ስህተት ተከስቷል። እባክዎ እንደገና ይሞክሩ።",
        "Dogoggorri hin eegamne uumameera. Maaloo irra deebi'aa yaalaa.",
      )}
      error={error}
      onRetry={reset}
    />
  );
}
