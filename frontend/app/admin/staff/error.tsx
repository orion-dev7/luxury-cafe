"use client";

import { useLanguage } from "@/contexts/LanguageContext";
import ErrorState from "@/components/shared/ErrorState";

export default function StaffError({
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
        "Failed to load staff",
        "ሰራተኞችን መጫን አልተቻለም",
        "Hojjettoota fe'uu hin dandeenye",
      )}
      description={t(
        "An unexpected error occurred while fetching staff.",
        "ሰራተኞችን ሲያመጣ ያልተጠበቀ ስህተት ተከስቷል።",
        "Hojjettoota fudhachaa jiru dogoggorri hin eegamne uumameera.",
      )}
      error={error}
      onRetry={reset}
    />
  );
}
