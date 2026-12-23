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
  setLanguage as setI18nLanguage,
  translate,
  type Locale,
  type I18nSnapshot,
} from "@/lib/i18n";

type Language = Locale;

interface LanguageContextType {
  language: Language;
  setLanguage: (locale: Language) => void;
  t: (enText: string, amText?: string, omText?: string) => string;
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

  // Load the active dictionary on mount / language change.
  useEffect(() => {
    void ensureDictLoaded(language);
  }, [language]);

  const setLanguage = useCallback((locale: Language) => {
    setI18nLanguage(locale);
  }, []);

  const t = useCallback(
    (enText: string, amText?: string, omText?: string) =>
      translate(enText, amText, omText, language, dict),
    [language, dict],
  );

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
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
