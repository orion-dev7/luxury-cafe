"use client";

import { useLanguage } from "@/contexts/LanguageContext";
import ErrorState from "@/components/shared/ErrorState";

export default function AdminFoodsError({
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
        "Failed to load food menu",
        "የምግብ ምናሌን መጫን አልተቻለም",
        "Menyuu nyaataa fe'uu hin dandeenye",
      )}
      description={t(
        "An unexpected error occurred while fetching food items.",
        "የምግብ እቃዎችን ሲያመጣ ያልተጠበቀ ስህተት ተከስቷል።",
        "Meeshaalee nyaataa fudhachaa jiru dogoggorri hin eegamne uumameera.",
      )}
      error={error}
      onRetry={reset}
    />
  );
}
