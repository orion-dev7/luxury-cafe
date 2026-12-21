export type Locale = "en" | "am";
export type LocaleDict = Record<string, string>;

const STORAGE_KEY = "dms_lang";
const FALLBACK_LOCALE: Locale = "en";

let currentLanguage: Locale | null = null;
let currentDict: LocaleDict = {};
let listeners: Array<() => void> = [];
let snapshotVersion = 0;

/* ─── Detection ───
 * Returns the stored preference, else the browser locale. Used during the
 * initial (client) snapshot; SSR always renders "en" to avoid hydration
 * mismatch — the client reconciles afterwards, exactly like before. */
function detectLanguage(): Locale {
  if (currentLanguage) return currentLanguage;
  let detected: Locale = "en";
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "am" || stored === "en") {
      detected = stored;
    } else if (navigator.language?.toLowerCase().startsWith("am")) {
      detected = "am";
    }
  } catch {
    detected = "en";
  }
  currentLanguage = detected;
  return detected;
}

/* ─── Dictionary loading ───
 * Locale files live in public/locales/{en,am}.json and are fetched lazily.
 * Fallback chain: requested locale -> en -> empty (keys render untranslated). */
const dictCache = new Map<Locale, LocaleDict>();

async function loadDict(locale: Locale): Promise<LocaleDict> {
  if (dictCache.has(locale)) return dictCache.get(locale)!;
  const attempts: Locale[] =
    locale === "am" ? ["am", FALLBACK_LOCALE] : [FALLBACK_LOCALE];
  for (const attempt of attempts) {
    try {
      const response = await fetch(`/locales/${attempt}.json`);
      if (!response.ok) continue;
      const payload = (await response.json()) as LocaleDict;
      dictCache.set(locale, payload);
      return payload;
    } catch {
      continue;
    }
  }
  return {};
}

/* ─── External store ─── */
export interface I18nSnapshot {
  language: Locale;
  dict: LocaleDict;
  version: number;
}

// Stable object reference — only rebuilt when language or dict actually changes,
// so useSyncExternalStore sees Object.is-equal snapshots between updates.
let currentSnapshot: I18nSnapshot = { language: "en", dict: {}, version: 0 };

export function subscribeI18n(listener: () => void) {
  listeners = [...listeners, listener];
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

export function getI18nSnapshot(): I18nSnapshot {
  const language = detectLanguage();
  if (
    language !== currentSnapshot.language ||
    currentSnapshot.dict !== currentDict ||
    currentSnapshot.version !== snapshotVersion
  ) {
    currentSnapshot = { language, dict: currentDict, version: snapshotVersion };
  }
  return currentSnapshot;
}

// Cached server snapshot — useSyncExternalStore requires getServerSnapshot to
// return a reference-stable object; a fresh literal per call makes hydration
// think the store changed every render (warning + potential infinite loop).
const serverSnapshot: I18nSnapshot = { language: "en", dict: {}, version: 0 };
export function getServerI18nSnapshot(): I18nSnapshot {
  return serverSnapshot;
}

function notify() {
  snapshotVersion += 1;
  listeners.forEach((listener) => listener());
}

function persist(locale: Locale) {
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // Storage unavailable (private mode) — in-memory only.
  }
}

export function setLanguage(locale: Locale) {
  currentLanguage = locale;
  persist(locale);
  notify();
  void ensureDictLoaded(locale);
}

export function toggleLocale(): Locale {
  const next: Locale = detectLanguage() === "en" ? "am" : "en";
  setLanguage(next);
  return next;
}

export async function ensureDictLoaded(locale: Locale) {
  if (locale === "en" && dictCache.has("en")) return;
  const dict = await loadDict(locale);
  dictCache.set(locale, dict);
  currentDict = locale === "am" ? amDictFor(dict, dictCache.get("en")) : dict;
  notify();
}

/* For "am" we render against the Amharic dict; missing keys fall back to the
 * English catalogue (which maps key -> English), so untranslated strings still
 * display readable English rather than the raw key. */
function amDictFor(am: LocaleDict, en?: LocaleDict): LocaleDict {
  return { ...(en ?? {}), ...am };
}

export function translate(key: string, explicitAm?: string): string {
  const language = detectLanguage();
  if (language === "en") return key;
  if (explicitAm) return explicitAm;
  return currentDict[key] ?? key;
}

export function getIntlLocale(): string {
  // Reads the external-store snapshot so SSR/hydration render "en" and only
  // flip to the Amharic locale after the store reconciles on the client —
  // this keeps date/currency markup identical between server and client.
  return currentSnapshot.language === "am" ? "am-ET" : "en";
}

/* Exposed for tests / imperative use. */
export function getDictionary(locale?: Locale): LocaleDict {
  return locale ? dictCache.get(locale) ?? {} : currentDict;
}