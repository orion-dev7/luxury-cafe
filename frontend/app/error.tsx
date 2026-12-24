"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useLanguage();

  useEffect(() => {
    console.error("Global app error:", error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface p-6 text-center font-sans antialiased">
      <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-container text-danger">
        <AlertTriangle className="h-7 w-7" aria-hidden="true" />
      </div>

      <h1 className="font-display text-xl font-semibold text-on-surface">
        {t("Something went wrong", "የሆነ ችግር ተፈጥሯል", "Wanti tokko dogoggoreera")}
      </h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-on-surface-muted">
        {error.message ||
          t(
            "An unexpected error occurred. Your data is safe — please try again.",
            "ያልተጠበቀ ስህተት ተከስቷል። መረጃዎ ደህንነቱ የተጠበቀ ነው — እባክዎ እንደገና ይሞክሩ።",
            "Dogoggorri hin eegamne uumameera. Daataan kee nagaa jira — maaloo irra deebi'ii yaali.",
          )}
      </p>

      <button
        type="button"
        onClick={() => reset()}
        className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-on-primary shadow-xs transition-colors hover:bg-primary-light"
      >
        <RefreshCw className="h-4 w-4" aria-hidden="true" />
        <span>{t("Try again", "እንደገና ይሞክሩ", "Irra deebi'ii yaali")}</span>
      </button>
    </div>
  );
}
