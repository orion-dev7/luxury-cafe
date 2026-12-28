import type { Locale } from "./i18n";

export interface PwaManifestCopy {
  name: string;
  shortName: string;
  description: string;
  lang: Locale;
}

/**
 * Localized PWA metadata. Web App Manifest has a single `lang` per response,
 * so the manifest route negotiates `Accept-Language` between these entries.
 */
export const PWA_MANIFEST_COPY: Record<Locale, PwaManifestCopy> = {
  en: {
    name: "Luxury Café — Menu & Order",
    shortName: "Luxury Café",
    description:
      "Browse the Luxury Café menu, order for dine-in, pickup or delivery, and pay directly to the branch.",
    lang: "en",
  },
  am: {
    name: "Luxury Café — ምናሌ እና ማዘዣ",
    shortName: "Luxury Café",
    description:
      "የLuxury Café ምናሌን ይመልከቱ፣ በምግብ ቤት ውስጥ፣ ለመውሰድ ወይም ለማድረስ ይዘዙ፣ እና በቀጥታ ለቅርንጫፉ ይክፈሉ።",
    lang: "am",
  },
  om: {
    name: "Luxury Café — Menyuu fi Ajaja",
    shortName: "Luxury Café",
    description:
      "Menyuu Luxury Café ilaalaa, mana nyaataa keessatti, fudhachuuf yookaan geeffamuuf ajajaa, kallattiin dameetti kaffalaa.",
    lang: "om",
  },
};

/** Warm editorial palette matching the app shell (`surface` + `primary`). */
export const PWA_BACKGROUND_COLOR = "#fbf7f1";
export const PWA_THEME_COLOR = "#8c5e24";

export function buildWebManifest(locale: Locale) {
  const copy = PWA_MANIFEST_COPY[locale];
  return {
    id: "/",
    name: copy.name,
    short_name: copy.shortName,
    description: copy.description,
    lang: copy.lang,
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: PWA_BACKGROUND_COLOR,
    theme_color: PWA_THEME_COLOR,
    categories: ["food", "shopping"],
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any maskable",
      },
    ],
  };
}
