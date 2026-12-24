"use client";

import { useLanguage } from "@/contexts/LanguageContext";
import ErrorState from "@/components/shared/ErrorState";

export default function AdminCategoriesError({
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
        "Failed to load categories",
        "ምድቦችን መጫን አልተቻለም",
        "Ramaddiiwwan fe'uu hin dandeenye",
      )}
      description={t(
        "An unexpected error occurred while fetching your menu categories.",
        "የምናሌ ምድቦችዎን ሲያመጣ ያልተጠበቀ ስህተት ተከስቷል።",
        "Ramaddiiwwan menyuu keessan fudhachaa jiru dogoggorri hin eegamne uumameera.",
      )}
      error={error}
      onRetry={reset}
    />
  );
}
