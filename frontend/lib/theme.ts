/* ────────────────────────────────────────────────────────────────────────
   Branch color theming — derives the full design-token ramp from the two
   branch settings (`primaryColor`, `secondaryColor`) with contrast-aware
   on-colors. Pure functions so they can be unit-tested without a DOM.
   ──────────────────────────────────────────────────────────────────────── */

export const DEFAULT_PRIMARY_COLOR = "#8c5e24"; // brass
export const DEFAULT_ACCENT_COLOR = "#7a2e2e"; // coffee-cherry burgundy

const PAPER = "#fbf7f1";
const INK = "#241a15";
const CREAM = "#fffdf9";
const PURE_WHITE = "#ffffff";
const PURE_BLACK = "#000000";

export type ThemeVars = Record<string, string>;

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

const clampChannel = (value: number) => Math.max(0, Math.min(255, Math.round(value)));

/** Normalize `#rgb` / `#rrggbb` input, falling back to `fallback` when invalid. */
export function normalizeHex(input: unknown, fallback: string): string {
  if (typeof input !== "string") return fallback;
  const raw = input.trim().toLowerCase();
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/.exec(raw);
  if (!match) return fallback;
  const hex = match[1];
  const full =
    hex.length === 3
      ? hex
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : hex;
  return `#${full}`;
}

export function hexToRgb(hex: string): Rgb {
  const normalized = normalizeHex(hex, DEFAULT_PRIMARY_COLOR);
  return {
    r: Number.parseInt(normalized.slice(1, 3), 16),
    g: Number.parseInt(normalized.slice(3, 5), 16),
    b: Number.parseInt(normalized.slice(5, 7), 16),
  };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b]
    .map((channel) => clampChannel(channel).toString(16).padStart(2, "0"))
    .join("")}`;
}

/** Linear RGB channel mix: weight 0 = a, weight 1 = b. */
export function mixHex(a: string, b: string, weight: number): string {
  const t = Math.max(0, Math.min(1, weight));
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return rgbToHex({
    r: ca.r + (cb.r - ca.r) * t,
    g: ca.g + (cb.g - ca.g) * t,
    b: ca.b + (cb.b - ca.b) * t,
  });
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const channel = (value: number) => {
    const s = value / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(foreground: string, background: string): number {
  const l1 = relativeLuminance(foreground);
  const l2 = relativeLuminance(background);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Choose the on-color with the highest contrast against `background`.
 * Prefers the warm cream/espresso pairing, then falls back to pure white/black
 * when a mid-tone branch color would otherwise dip below WCAG AA (4.5:1).
 */
export function pickOnColor(background: string): string {
  const candidates = [CREAM, INK, PURE_WHITE, PURE_BLACK];
  let best = CREAM;
  let bestRatio = 0;
  for (const candidate of candidates) {
    const ratio = contrastRatio(candidate, background);
    if (ratio > bestRatio + 0.001) {
      best = candidate;
      bestRatio = ratio;
    }
  }
  return best;
}

/**
 * Derive the complete branch palette. Invalid / missing inputs fall back to
 * the default brass + burgundy brand individually.
 */
export function deriveBranchTheme(input: {
  primaryColor?: string | null;
  secondaryColor?: string | null;
} = {}): ThemeVars {
  const primary = normalizeHex(input.primaryColor, DEFAULT_PRIMARY_COLOR);
  const accent = normalizeHex(input.secondaryColor, DEFAULT_ACCENT_COLOR);

  const onPrimary = pickOnColor(primary);
  const onAccent = pickOnColor(accent);
  const primaryLight = mixHex(primary, CREAM, 0.24);
  const primaryContainer = mixHex(primary, PAPER, 0.84);
  const onPrimaryContainer = mixHex(primary, INK, 0.62);
  const accentLight = mixHex(accent, CREAM, 0.24);
  const accentContainer = mixHex(accent, PAPER, 0.86);
  const onAccentContainer = mixHex(accent, INK, 0.62);

  return {
    "--color-primary": primary,
    "--color-on-primary": onPrimary,
    "--color-primary-light": primaryLight,
    "--color-primary-container": primaryContainer,
    "--color-on-primary-container": onPrimaryContainer,
    "--color-accent": accent,
    "--color-on-accent": onAccent,
    "--color-accent-light": accentLight,
    "--color-accent-container": accentContainer,
    "--color-on-accent-container": onAccentContainer,
    "--color-focus": primary,
    "--color-selection-bg": primaryContainer,
    "--color-selection-fg": onPrimaryContainer,
  };
}

export const DEFAULT_THEME_VARS: ThemeVars = deriveBranchTheme();

/** Apply a theme var map + optional browser theme-color meta tag. */
export function applyThemeToDocument(
  vars: ThemeVars,
  options: { themeColor?: string | null } = {}
): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
  const themeColor = options.themeColor === undefined ? vars["--color-primary"] : options.themeColor;
  if (themeColor) {
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "theme-color";
      document.head.appendChild(meta);
    }
    meta.content = themeColor;
  }
}
