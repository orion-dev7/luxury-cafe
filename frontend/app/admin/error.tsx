"use client";

import { useLanguage } from "@/contexts/LanguageContext";
import ErrorState from "@/components/shared/ErrorState";

export default function AdminDashboardError({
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
        "Failed to load dashboard overview",
        "ዳሽቦርዱን መጫን አልተቻለም",
        "Daashboordii fe'uu hin dandeenye",
      )}
      description={t(
        "An unexpected error occurred while fetching menu metrics.",
        "ምናሌ መለኪያዎችን ሲያመጣ ያልተጠበቀ ስህተት ተከስቷል።",
        "Meezurichiin menyuu fudhachaa jiru dogoggorri hin eegamne uumameera.",
      )}
      error={error}
      onRetry={reset}
    />
  );
}
