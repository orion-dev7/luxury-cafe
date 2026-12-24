"use client";

import { useLanguage } from "@/contexts/LanguageContext";
import ErrorState from "@/components/shared/ErrorState";

export default function BranchesError({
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
        "Failed to load branches",
        "ቅርንጫፎችን መጫን አልተቻለም",
        "Dameewwan fe'uu hin dandeenye",
      )}
      description={t(
        "An unexpected error occurred while fetching your branches.",
        "ቅርንጫፎችዎን ሲያመጣ ያልተጠበቀ ስህተት ተከስቷል።",
        "Dameewwan keessan fudhachaa jiru dogoggorri hin eegamne uumameera.",
      )}
      error={error}
      onRetry={reset}
    />
  );
}
