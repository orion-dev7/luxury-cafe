"use client";

import React, {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useSyncExternalStore,
  ReactNode,
} from "react";

import {
  getI18nSnapshot,
  getServerI18nSnapshot,
  subscribeI18n,
  ensureDictLoaded,
  toggleLocale,
  type Locale,
  type I18nSnapshot,
} from "@/lib/i18n";

type Language = Locale;

interface LanguageContextType {
  language: Language;
  toggleLanguage: () => void;
  t: (enText: string, amText?: string) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(
  undefined,
);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const snapshot: I18nSnapshot = useSyncExternalStore(
    subscribeI18n,
    getI18nSnapshot,
    getServerI18nSnapshot,
  );
  const { language, dict } = snapshot;

  // Keep <html lang="…"> in sync with the active locale.
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  // Load the Amharic dictionary on mount when it's the active locale.
  useEffect(() => {
    if (language === "am") void ensureDictLoaded("am");
  }, [language]);

  const toggleLanguage = useCallback(() => {
    toggleLocale();
  }, []);

  const t = useCallback(
    (enText: string, amText?: string) => {
      if (language === "en") return enText;
      if (amText) return amText;
      return dict[enText] ?? enText;
    },
    [language, dict],
  );

  return (
    <LanguageContext.Provider value={{ language, toggleLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return context;
}