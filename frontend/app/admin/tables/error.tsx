"use client";

import { useLanguage } from "@/contexts/LanguageContext";
import ErrorState from "@/components/shared/ErrorState";

export default function TablesError({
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
        "Failed to load tables",
        "ጠረጴዛዎችን መጫን አልተቻለም",
        "Miniiwwan fe'uu hin dandeenye",
      )}
      description={t(
        "An unexpected error occurred while fetching tables.",
        "ጠረጴዛዎችን ሲያመጣ ያልተጠበቀ ስህተት ተከስቷል።",
        "Miniiwwan fudhachaa jiru dogoggorri hin eegamne uumameera.",
      )}
      error={error}
      onRetry={reset}
    />
  );
}
