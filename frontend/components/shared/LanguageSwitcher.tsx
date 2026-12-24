"use client";

import { Globe } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { LOCALE_LABELS, LOCALES, type Locale } from "@/lib/i18n";

interface LanguageSwitcherProps {
  variant?: "glass" | "admin";
  className?: string;
}

const SHORT_LABELS: Record<Locale, string> = {
  en: "EN",
  am: "አማ",
  om: "OM",
};

export default function LanguageSwitcher({
  variant = "admin",
  className = "",
}: LanguageSwitcherProps) {
  const { language, setLanguage, t } = useLanguage();

  const groupLabel = t("Language", "ቋንቋ", "Afaan");

  if (variant === "glass") {
    return (
      <div
        role="group"
        aria-label={groupLabel}
        className={`flex items-center gap-0.5 rounded-full border border-white/20 bg-white/15 p-0.5 backdrop-blur-xl shadow-md ${className}`}
      >
        <Globe className="mx-1.5 h-3.5 w-3.5 text-white/90" aria-hidden="true" />
        {LOCALES.map((locale) => {
          const active = language === locale;
          return (
            <button
              key={locale}
              type="button"
              onClick={() => setLanguage(locale)}
              aria-pressed={active}
              aria-label={LOCALE_LABELS[locale]}
              title={LOCALE_LABELS[locale]}
              className={`flex h-11 min-w-11 items-center justify-center rounded-full px-2 text-[10px] font-extrabold uppercase tracking-wide transition-all cursor-pointer ${
                active
                  ? "bg-white text-primary shadow-sm"
                  : "text-white/90 hover:bg-white/15"
              }`}
            >
              {SHORT_LABELS[locale]}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={groupLabel}
      className={`inline-flex items-center gap-0.5 rounded-lg border border-outline-variant/60 bg-surface-container-lowest p-0.5 ${className}`}
    >
      <Globe
        className="mx-1.5 hidden h-3.5 w-3.5 text-on-surface-faint sm:block"
        aria-hidden="true"
      />
      {LOCALES.map((locale) => {
        const active = language === locale;
        return (
          <button
            key={locale}
            type="button"
            onClick={() => setLanguage(locale)}
            aria-pressed={active}
            aria-label={LOCALE_LABELS[locale]}
            title={LOCALE_LABELS[locale]}
            className={`flex h-11 min-w-11 items-center justify-center rounded-md px-1.5 text-[10px] font-bold uppercase tracking-wide transition-colors cursor-pointer ${
              active
                ? "bg-primary text-on-primary"
                : "text-on-surface-muted hover:bg-surface-container"
            }`}
          >
            {SHORT_LABELS[locale]}
          </button>
        );
      })}
    </div>
  );
}
