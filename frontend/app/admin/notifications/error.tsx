"use client";

import { useLanguage } from "@/contexts/LanguageContext";
import ErrorState from "@/components/shared/ErrorState";

export default function NotificationsError({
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
        "Failed to load notifications",
        "ማሳወቂያዎችን መጫን አልተቻለም",
        "Beeksisawwan fe'uu hin dandeenye",
      )}
      description={t(
        "An unexpected error occurred while fetching notifications.",
        "ማሳወቂያዎችን ሲያመጣ ያልተጠበቀ ስህተት ተከስቷል።",
        "Beeksisawwan fudhachaa jiru dogoggorri hin eegamne uumameera.",
      )}
      error={error}
      onRetry={reset}
    />
  );
}
