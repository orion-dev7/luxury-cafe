export type Locale = "en" | "am" | "om";
export type LocaleDict = Record<string, string>;

export const LOCALES: Locale[] = ["en", "am", "om"];
export const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  am: "አማርኛ",
  om: "Afaan Oromoo",
};

const STORAGE_KEY = "dms_lang";

let currentLanguage: Locale | null = null;
let currentDict: LocaleDict = {};
let listeners: Array<() => void> = [];
let snapshotVersion = 0;

/** Resolve a BCP-47 language tag / stored value to one of our locales. */
export function resolveLocale(raw: string | null | undefined): Locale | null {
  if (!raw) return null;
  const value = raw.trim().toLowerCase();
  if (!value) return null;
  if (value === "en" || value.startsWith("en-")) return "en";
  if (value === "am" || value.startsWith("am-")) return "am";
  if (
    value === "om" ||
    value === "or" ||
    value.startsWith("om-") ||
    value.startsWith("or-")
  ) {
    return "om";
  }
  return null;
}

/**
 * Resolve an HTTP `Accept-Language` header to a supported locale, honouring
 * q-values and falling back to English when nothing matches.
 */
export function resolveAcceptLanguage(raw: string | null | undefined): Locale {
  if (!raw) return "en";
  const candidates = raw
    .split(",")
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(";");
      let q = 1;
      for (const param of params) {
        const [key, value] = param.trim().split("=");
        if (key?.toLowerCase() === "q") {
          const parsed = Number(value);
          if (!Number.isNaN(parsed)) q = parsed;
        }
      }
      return { tag: tag?.trim() ?? "", q, index };
    })
    .filter((entry) => entry.tag.length > 0 && entry.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);
  for (const candidate of candidates) {
    const locale = resolveLocale(candidate.tag);
    if (locale) return locale;
  }
  return "en";
}

/* ─── Detection ───
 * Stored preference first, then the browser locale. SSR always renders "en"
 * to avoid hydration mismatch — the client reconciles afterwards. */
export function detectLanguage(
  stored?: string | null,
  navigatorLanguage?: string | null,
): Locale {
  if (currentLanguage) return currentLanguage;
  let detected: Locale = "en";
  try {
    const storedValue =
      stored !== undefined
        ? stored
        : typeof localStorage !== "undefined"
          ? localStorage.getItem(STORAGE_KEY)
          : null;
    const storedLocale = resolveLocale(storedValue);
    if (storedLocale) {
      detected = storedLocale;
    } else {
      const nav =
        navigatorLanguage !== undefined
          ? navigatorLanguage
          : typeof navigator !== "undefined"
            ? navigator.language
            : null;
      detected = resolveLocale(nav) ?? "en";
    }
  } catch {
    detected = "en";
  }
  currentLanguage = detected;
  return detected;
}

/* ─── Dictionary loading ───
 * Locale files live in public/locales/{en,am,om}.json and are fetched lazily.
 * Non-English dictionaries are merged over English so any missing key falls
 * back to readable English instead of the raw key. */
const dictCache = new Map<Locale, LocaleDict>();

function mergedDictionary(locale: Locale, dict: LocaleDict): LocaleDict {
  if (locale === "en") return dict;
  return { ...(dictCache.get("en") ?? {}), ...dict };
}

async function fetchDictionary(locale: Locale): Promise<LocaleDict | null> {
  try {
    const response = await fetch(`/locales/${locale}.json`);
    if (!response.ok) return null;
    return (await response.json()) as LocaleDict;
  } catch {
    return null;
  }
}

async function loadDict(locale: Locale): Promise<LocaleDict> {
  if (dictCache.has(locale) && locale === "en") {
    return mergedDictionary(locale, dictCache.get(locale)!);
  }
  if (locale !== "en" && !dictCache.has("en")) {
    const en = await fetchDictionary("en");
    if (en) dictCache.set("en", en);
  }
  if (!dictCache.has(locale) || locale === "en") {
    const payload = await fetchDictionary(locale);
    if (payload) dictCache.set(locale, payload);
  }
  const own = dictCache.get(locale) ?? {};
  return mergedDictionary(locale, own);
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
  const cached = dictCache.get(locale);
  currentDict = cached ? mergedDictionary(locale, cached) : {};
  notify();
  void ensureDictLoaded(locale);
}

export function toggleLocale(): Locale {
  const current = detectLanguage();
  const next: Locale =
    current === "en" ? "am" : current === "am" ? "om" : "en";
  setLanguage(next);
  return next;
}

export async function ensureDictLoaded(locale: Locale) {
  if (locale === "en" && dictCache.has("en")) {
    currentDict = dictCache.get("en")!;
    notify();
    return;
  }
  const dict = await loadDict(locale);
  dictCache.set(locale, dictCache.get(locale) ?? {});
  if (detectLanguage() === locale) {
    currentDict = dict;
    notify();
  }
}

export function translate(
  key: string,
  explicitAm?: string,
  explicitOm?: string,
  language: Locale = detectLanguage(),
  dict: LocaleDict = currentDict,
): string {
  if (language === "en") return key;
  if (language === "am") return explicitAm || dict[key] || key;
  return explicitOm || dict[key] || key;
}

export function getIntlLocale(language?: Locale): string {
  const active = language ?? detectLanguage();
  if (active === "am") return "am-ET";
  if (active === "om") return "om-ET";
  return "en";
}

/* Exposed for tests / imperative use. */
export function getDictionary(locale?: Locale): LocaleDict {
  return locale ? dictCache.get(locale) ?? {} : currentDict;
}

/** Seed the cache (tests / SSR hydration). */
export function primeDictionary(locale: Locale, dict: LocaleDict) {
  dictCache.set(locale, dict);
  if (locale === detectLanguage()) {
    currentDict = mergedDictionary(locale, dict);
  }
}

export function resetI18nForTests() {
  currentLanguage = null;
  currentDict = {};
  dictCache.clear();
  listeners = [];
  snapshotVersion = 0;
  currentSnapshot = { language: "en", dict: {}, version: 0 };
}
