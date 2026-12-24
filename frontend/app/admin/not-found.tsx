"use client";

import Link from "next/link";
import { SearchX } from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";

export default function AdminNotFound() {
  const { t } = useLanguage();

  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-warning-container text-warning">
        <SearchX className="h-7 w-7" aria-hidden="true" />
      </div>
      <h1 className="text-lg font-bold text-on-surface">
        {t("Page not found", "ገጽ አልተገኘም", "Fuulli hin argamne")}
      </h1>
      <p className="mt-2 max-w-sm text-xs text-on-surface-muted">
        {t(
          "This admin page does not exist or has been removed. Head back to the dashboard to continue.",
          "ይህ የአስተዳደር ገጽ አልተገኘም ወይም ተወግዷል። ለመቀጠል ወደ ዳሽቦርድ ይመለሱ።",
          "Fuulli bulchiinsaa kun hin jiru yookiin haqameera. Itti fufuuf gara daashboordiitti deebi'i.",
        )}
      </p>
      <Link
        href="/admin"
        className="mt-5 inline-flex items-center rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-on-primary transition-opacity hover:opacity-90"
      >
        {t("Back to Dashboard", "ወደ ዳሽቦርድ ተመለስ", "Gara Daashboordii Deebi'i")}
      </Link>
    </div>
  );
}
