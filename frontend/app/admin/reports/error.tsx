"use client";

import { useLanguage } from "@/contexts/LanguageContext";
import ErrorState from "@/components/shared/ErrorState";

export default function ReportsError({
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
        "Failed to load reports",
        "ሪፖርቶችን መጫን አልተቻለም",
        "Gabaasawwan fe'uu hin dandeenye",
      )}
      description={t(
        "An unexpected error occurred while loading reports.",
        "ሪፖርቶችን ሲጭን ያልተጠበቀ ስህተት ተከስቷል።",
        "Gabaasawwan fe'aa jiru dogoggorri hin eegamne uumameera.",
      )}
      error={error}
      onRetry={reset}
    />
  );
}
