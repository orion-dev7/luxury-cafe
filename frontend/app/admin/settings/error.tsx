"use client";

import { useLanguage } from "@/contexts/LanguageContext";
import ErrorState from "@/components/shared/ErrorState";

export default function SettingsError({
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
        "Failed to load settings",
        "ቅንብሮችን መጫን አልተቻለም",
        "Qindaa'ina fe'uu hin dandeenye",
      )}
      description={t(
        "An unexpected error occurred while fetching settings.",
        "ቅንብሮችን ሲያመጣ ያልተጠበቀ ስህተት ተከስቷል።",
        "Qindaa'ina fudhachaa jiru dogoggorri hin eegamne uumameera.",
      )}
      error={error}
      onRetry={reset}
    />
  );
}
