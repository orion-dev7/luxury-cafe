import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_ACCENT_COLOR,
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_THEME_VARS,
  contrastRatio,
  deriveBranchTheme,
  hexToRgb,
  mixHex,
  normalizeHex,
  pickOnColor,
  relativeLuminance,
  rgbToHex,
} from "@/lib/theme";

describe("hex helpers", () => {
  it("normalizes short and long hex values", () => {
    expect(normalizeHex("#ABC", "#000000")).toBe("#aabbcc");
    expect(normalizeHex("8c5e24", "#000000")).toBe("#8c5e24");
    expect(normalizeHex("  #8C5E24  ", "#000000")).toBe("#8c5e24");
  });

  it("falls back on invalid or missing input", () => {
    expect(normalizeHex("not-a-color", "#123456")).toBe("#123456");
    expect(normalizeHex("", "#123456")).toBe("#123456");
    expect(normalizeHex(null, "#123456")).toBe("#123456");
    expect(normalizeHex(42, "#123456")).toBe("#123456");
    expect(normalizeHex("#12345", "#123456")).toBe("#123456");
  });

  it("round-trips rgb and mixes endpoints", () => {
    expect(hexToRgb("#ff8000")).toEqual({ r: 255, g: 128, b: 0 });
    expect(rgbToHex({ r: 255, g: 128, b: 0 })).toBe("#ff8000");
    expect(rgbToHex({ r: 300, g: -5, b: 12.4 })).toBe("#ff000c");
    expect(mixHex("#000000", "#ffffff", 0)).toBe("#000000");
    expect(mixHex("#000000", "#ffffff", 1)).toBe("#ffffff");
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mixHex("#000000", "#ffffff", 2)).toBe("#ffffff");
  });

  it("computes luminance and contrast", () => {
    expect(relativeLuminance("#ffffff")).toBeCloseTo(1, 5);
    expect(relativeLuminance("#000000")).toBeCloseTo(0, 5);
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 1);
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
  });
});

describe("branch theme derivation", () => {
  it("produces the default brass/burgundy brand", () => {
    expect(DEFAULT_THEME_VARS["--color-primary"]).toBe(DEFAULT_PRIMARY_COLOR);
    expect(DEFAULT_THEME_VARS["--color-accent"]).toBe(DEFAULT_ACCENT_COLOR);
    expect(DEFAULT_THEME_VARS["--color-focus"]).toBe(DEFAULT_PRIMARY_COLOR);
  });

  it("emits every required token key", () => {
    const expected = [
      "--color-primary",
      "--color-on-primary",
      "--color-primary-light",
      "--color-primary-container",
      "--color-on-primary-container",
      "--color-accent",
      "--color-on-accent",
      "--color-accent-light",
      "--color-accent-container",
      "--color-on-accent-container",
      "--color-focus",
      "--color-selection-bg",
      "--color-selection-fg",
    ];
    for (const key of expected) {
      expect(DEFAULT_THEME_VARS[key]).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(deriveBranchTheme()).toEqual(DEFAULT_THEME_VARS);
  });

  it("falls back per-field on invalid inputs", () => {
    const invalid = deriveBranchTheme({ primaryColor: "nope", secondaryColor: null });
    expect(invalid).toEqual(DEFAULT_THEME_VARS);

    const partial = deriveBranchTheme({ primaryColor: "#123456" });
    expect(partial["--color-primary"]).toBe("#123456");
    expect(partial["--color-accent"]).toBe(DEFAULT_ACCENT_COLOR);
  });

  it("picks contrast-aware on-colors for dark and light brand inputs", () => {
    const dark = deriveBranchTheme({ primaryColor: "#1b1b1b" });
    expect(contrastRatio(dark["--color-on-primary"], dark["--color-primary"])).toBeGreaterThanOrEqual(4.5);

    const light = deriveBranchTheme({ primaryColor: "#fff7cc" });
    expect(contrastRatio(light["--color-on-primary"], light["--color-primary"])).toBeGreaterThanOrEqual(4.5);

    const mid = deriveBranchTheme({ primaryColor: "#777777", secondaryColor: "#999999" });
    expect(contrastRatio(mid["--color-on-primary"], mid["--color-primary"])).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(mid["--color-on-accent"], mid["--color-accent"])).toBeGreaterThanOrEqual(4.5);

    expect(["#fffdf9", "#ffffff"]).toContain(pickOnColor("#000000"));
    expect(["#241a15", "#000000"]).toContain(pickOnColor("#ffffff"));
  });

  it("keeps derived container and on-container colors readable", () => {
    for (const input of [
      {},
      { primaryColor: "#1e3a8a", secondaryColor: "#7c3aed" },
      { primaryColor: "#0f766e", secondaryColor: "#b91c1c" },
      { primaryColor: "#f59e0b", secondaryColor: "#ec4899" },
    ]) {
      const vars = deriveBranchTheme(input);
      expect(
        contrastRatio(vars["--color-on-primary-container"], vars["--color-primary-container"]),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(vars["--color-on-accent-container"], vars["--color-accent-container"]),
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("design tokens in globals.css", () => {
  const css = fs.readFileSync(
    path.resolve(process.cwd(), "app/globals.css"),
    "utf8",
  );
  const token = (name: string) => {
    const match = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css);
    return match?.[1] ?? null;
  };

  it("declares the warm editorial palette and semantic ramps", () => {
    expect(token("color-surface")).toBe("#fbf7f1");
    expect(token("color-on-surface")).toBe("#241a15");
    expect(token("color-primary")).toBe(DEFAULT_PRIMARY_COLOR);
    expect(token("color-accent")).toBe(DEFAULT_ACCENT_COLOR);
    for (const tone of ["success", "warning", "danger", "info"]) {
      expect(token(`color-${tone}`)).toMatch(/^#/);
      expect(token(`color-on-${tone}`)).toMatch(/^#/);
      expect(token(`color-${tone}-container`)).toMatch(/^#/);
      expect(token(`color-on-${tone}-container`)).toMatch(/^#/);
    }
  });

  it("pairs body ink and semantic text with AA contrast on every surface", () => {
    const surfaces = [
      "surface",
      "surface-bright",
      "surface-container-lowest",
      "surface-container-low",
      "surface-container",
      "surface-container-high",
      "surface-container-highest",
    ].map((name) => token(`color-${name}`)!);
    const ink = token("color-on-surface")!;
    const muted = token("color-on-surface-muted")!;
    const faint = token("color-on-surface-faint")!;
    const outline = token("color-outline")!;
    for (const surface of surfaces) {
      expect(contrastRatio(ink, surface)).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(muted, surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(faint, surface)).toBeGreaterThanOrEqual(4.5);
      // UI boundaries and icon outlines need 3:1.
      expect(contrastRatio(outline, surface)).toBeGreaterThanOrEqual(3);
    }
    for (const tone of ["primary", "accent", "success", "warning", "danger", "info"]) {
      const fg = token(`color-on-${tone}`)!;
      const bg = token(`color-${tone}`)!;
      expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
      const softFg = token(`color-on-${tone}-container`)!;
      const softBg = token(`color-${tone}-container`)!;
      expect(contrastRatio(softFg, softBg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("loads Ethiopic display and body faces with merged stacks", () => {
    expect(css).toContain("Noto Serif Ethiopic");
    expect(css).toContain("Noto Sans Ethiopic");
    expect(css).toContain("noto-serif-ethiopic-400.woff2");
    expect(css).toContain("noto-serif-ethiopic-700.woff2");
    expect(css).toContain("unicode-range");
    expect(css).not.toContain(".font-amharic");
    expect(css).toContain("prefers-reduced-motion");
  });
});
