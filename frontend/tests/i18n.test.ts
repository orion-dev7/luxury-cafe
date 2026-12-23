import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  LOCALES,
  getIntlLocale,
  resolveLocale,
  translate,
  type Locale,
} from "@/lib/i18n";
import {
  ORDER_STATUS_LABELS,
  ORDER_TYPE_LABELS,
  PAYMENT_STATUS_LABELS,
  labelOf,
} from "@/lib/labels";
import {
  formatCurrency,
  formatDate,
  formatNumber,
} from "@/lib/format";
import {
  receiptNetTotal,
  selectReceiptItemName,
} from "@/lib/receipt";
import {
  optimizedImageUrl,
  shouldOptimizeImage,
} from "@/lib/cloudinary";

const localesDir = path.resolve(process.cwd(), "public/locales");

function loadLocale(locale: Locale): Record<string, string> {
  return JSON.parse(
    fs.readFileSync(path.join(localesDir, `${locale}.json`), "utf8"),
  ) as Record<string, string>;
}

describe("i18n locale files", () => {
  it("has exact key parity across en, am and om with non-empty values", () => {
    const en = loadLocale("en");
    const am = loadLocale("am");
    const om = loadLocale("om");
    const enKeys = Object.keys(en).sort();
    expect(Object.keys(am).sort()).toEqual(enKeys);
    expect(Object.keys(om).sort()).toEqual(enKeys);
    for (const key of enKeys) {
      expect(en[key]).toBe(key);
      expect(am[key].trim().length).toBeGreaterThan(0);
      expect(om[key].trim().length).toBeGreaterThan(0);
    }
  });

  it("resolves English, Amharic and Afaan Oromoo locale tags", () => {
    expect(LOCALES).toEqual(["en", "am", "om"]);
    expect(resolveLocale("en-US")).toBe("en");
    expect(resolveLocale("am-ET")).toBe("am");
    expect(resolveLocale("om-ET")).toBe("om");
    expect(resolveLocale("or")).toBe("om");
    expect(resolveLocale("fr-FR")).toBeNull();
    expect(resolveLocale(null)).toBeNull();
  });

  it("translates with explicit strings and dictionary fallback", () => {
    expect(translate("Hello", "ሰላም", "Akkam", "en")).toBe("Hello");
    expect(translate("Hello", "ሰላም", "Akkam", "am")).toBe("ሰላም");
    expect(translate("Hello", "ሰላም", "Akkam", "om")).toBe("Akkam");
    expect(translate("Hello", undefined, undefined, "am", { Hello: "ሰላም" })).toBe(
      "ሰላም",
    );
    expect(translate("Missing", undefined, undefined, "om", {})).toBe("Missing");
  });

  it("maps Intl locales correctly", () => {
    expect(getIntlLocale("en")).toBe("en");
    expect(getIntlLocale("am")).toBe("am-ET");
    expect(getIntlLocale("om")).toBe("om-ET");
  });
});

describe("format helpers", () => {
  it("formats ETB amounts and numbers with Intl grouping", () => {
    const enCurrency = formatCurrency(1234.5, "ETB");
    expect(enCurrency).toContain("1,234.5");
    expect(enCurrency).toMatch(/ETB|Br/);

    const whole = formatCurrency(420, "ETB");
    expect(whole).toContain("420");
    expect(whole).not.toContain(".00");

    expect(formatNumber(1234.5)).toBe("1,234.50");
    expect(formatNumber(1200, 0)).toBe("1,200");
  });

  it("formats dates in the active locale and ignores invalid dates", () => {
    const formatted = formatDate("2026-01-15T12:00:00.000Z", {
      timeZone: "Africa/Addis_Ababa",
    });
    expect(formatted.length).toBeGreaterThan(0);
    expect(formatDate("not-a-date")).toBe("");
  });
});

describe("receipt calculations", () => {
  it("derives net amount from VAT-inclusive totals", () => {
    expect(receiptNetTotal(115, 15)).toBe(100);
    expect(receiptNetTotal(420.5, 54.85)).toBe(365.65);
    expect(receiptNetTotal(100, 200)).toBe(0);
    expect(receiptNetTotal(Number.NaN, 10)).toBe(0);
  });

  it("selects receipt item names by configured language with fallback", () => {
    const item = { name: "Coffee", nameAm: "ቡና", nameOm: "Buna" };
    expect(selectReceiptItemName(item, "en")).toBe("Coffee");
    expect(selectReceiptItemName(item, "am")).toBe("ቡና");
    expect(selectReceiptItemName(item, "om")).toBe("Buna");
    expect(selectReceiptItemName({ name: "Tea" }, "am")).toBe("Tea");
    expect(selectReceiptItemName({ name: "Tea", nameAm: "ሻይ" }, "om")).toBe("Tea");
  });
});

describe("localized label maps", () => {
  it("maps every order/payment status and order type to 3 languages", () => {
    for (const map of [
      ORDER_STATUS_LABELS,
      PAYMENT_STATUS_LABELS,
      ORDER_TYPE_LABELS,
    ]) {
      for (const label of Object.values(map)) {
        expect(label).toHaveLength(3);
        for (const value of label) expect(value.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("falls back safely for unknown keys", () => {
    expect(labelOf(ORDER_STATUS_LABELS, "NOT_A_STATUS")).toEqual([
      "NOT_A_STATUS",
      "NOT_A_STATUS",
      "NOT_A_STATUS",
    ]);
    expect(labelOf(ORDER_TYPE_LABELS, "PICKUP")[0]).toBe("Pickup");
  });
});

describe("low-bandwidth image helpers", () => {
  it("adds Cloudinary auto-format/quality and width transforms once", () => {
    const transformed = optimizedImageUrl(
      "https://res.cloudinary.com/demo/image/upload/v123/menu/coffee.jpg",
      600,
    );
    expect(transformed).toContain("f_auto,q_auto,w_600");
    expect(optimizedImageUrl(transformed, 600)).toBe(transformed);

    const cropped = optimizedImageUrl(
      "https://res.cloudinary.com/demo/image/upload/menu/coffee.jpg",
      600,
      400,
    );
    expect(cropped).toContain("w_600,h_400,c_fill");
  });

  it("optimizes Unsplash URLs and leaves unknown origins untouched", () => {
    const unsplash = optimizedImageUrl(
      "https://images.unsplash.com/photo-1?q=80",
      800,
    );
    expect(unsplash).toContain("w=800");
    expect(unsplash).toContain("auto=format");
    expect(unsplash).toContain("q=80");

    expect(shouldOptimizeImage("https://res.cloudinary.com/x/y.jpg")).toBe(true);
    expect(shouldOptimizeImage("/uploads/local.jpg")).toBe(true);
    expect(shouldOptimizeImage("https://example.com/a.jpg")).toBe(false);
    expect(shouldOptimizeImage("")).toBe(false);
  });
});
