"use client";

import { ChevronDown, Globe } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { LOCALE_LABELS, LOCALES, type Locale } from "@/lib/i18n";

interface LanguageSwitcherProps {
  variant?: "compact" | "admin";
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

  if (variant === "compact") {
    return (
      <div
        className={`relative inline-flex h-11 min-w-[64px] items-center justify-center gap-1 rounded-2xl border border-outline-variant/70 bg-surface-container-lowest px-2 text-on-surface shadow-xs transition-colors focus-within:border-primary/60 ${className}`}
      >
        <Globe className="h-3.5 w-3.5 shrink-0 text-primary/80" aria-hidden="true" />
        <span className="text-[11px] font-bold uppercase tracking-wide" aria-hidden="true">
          {SHORT_LABELS[language]}
        </span>
        <ChevronDown
          className="h-3 w-3 shrink-0 text-on-surface-muted"
          aria-hidden="true"
        />
        <select
          value={language}
          onChange={(event) => setLanguage(event.target.value as Locale)}
          aria-label={groupLabel}
          className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
        >
          {LOCALES.map((locale) => (
            <option key={locale} value={locale}>
              {LOCALE_LABELS[locale]}
            </option>
          ))}
        </select>
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={groupLabel}
      className={`inline-flex items-center gap-0.5 rounded-full border border-outline-variant/70 bg-surface-container-lowest p-0.5 shadow-xs ${className}`}
    >
      <Globe
        className="ml-1.5 mr-0.5 hidden h-3.5 w-3.5 text-primary/70 sm:block"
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
            className={`flex h-11 min-w-11 items-center justify-center rounded-full px-2 text-[10px] font-bold uppercase tracking-wide transition-all cursor-pointer ${
              active
                ? "bg-primary text-on-primary shadow-sm"
                : "text-on-surface-muted hover:bg-surface-container hover:text-on-surface"
            }`}
          >
            {SHORT_LABELS[locale]}
          </button>
        );
      })}
    </div>
  );
}
