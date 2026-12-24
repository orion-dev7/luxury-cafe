"use client";

import { useLanguage } from "@/contexts/LanguageContext";
import ErrorState from "@/components/shared/ErrorState";

export default function OrdersError({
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
        "Failed to load orders",
        "ትዕዛዞችን መጫን አልተቻለም",
        "Ajajawwan fe'uu hin dandeenye",
      )}
      description={t(
        "An unexpected error occurred while fetching orders.",
        "ትዕዛዞችን ሲያመጣ ያልተጠበቀ ስህተት ተከስቷል።",
        "Ajajawwan fudhachaa jiru dogoggorri hin eegamne uumameera.",
      )}
      error={error}
      onRetry={reset}
    />
  );
}
