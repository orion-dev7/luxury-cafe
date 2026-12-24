import { describe, expect, it } from "vitest";
import type { Category, Food } from "@/types";
import {
  highlightParts,
  matchesFoodQuery,
  normalizeSearch,
} from "@/lib/search";

const food = {
  id: "f1",
  branchId: "b1",
  categoryId: "c1",
  name: "Café Latte",
  nameAm: "ካፌ ላቴ",
  nameOm: "Kaffee Laatee",
  description: "Espresso with steamed milk",
  descriptionAm: "ኤስፕሬሶ ከእንፋሎት ወተት ጋር",
  descriptionOm: "Espresso aannan ho'aan wajjin",
  price: 120,
  imageUrls: [],
  isAvailable: true,
  isPopular: true,
  isChefRecommended: false,
  isNewItem: false,
  isVegetarian: true,
  isVegan: false,
  isHalal: true,
  isSpicy: false,
  containsNuts: false,
  isGlutenFree: false,
} as Food;

const category = {
  id: "c1",
  branchId: "b1",
  name: "Hot Drinks",
  nameAm: "ትኩስ መጠጦች",
  nameOm: "Dhugaatiwwan Ho'oo",
  displayOrder: 1,
  isActive: true,
} as Category;

describe("trilingual search normalization", () => {
  it("strips case, diacritics and extra whitespace", () => {
    expect(normalizeSearch("  Café   LATTE ")).toBe("cafe latte");
    expect(normalizeSearch(null)).toBe("");
    expect(normalizeSearch(123)).toBe("");
  });
});

describe("matchesFoodQuery", () => {
  const categories = new Map([[category.id, category]]);

  it("matches empty queries and every language field", () => {
    expect(matchesFoodQuery(food, "", categories)).toBe(true);
    expect(matchesFoodQuery(food, "cafe latte", categories)).toBe(true);
    expect(matchesFoodQuery(food, "ካፌ", categories)).toBe(true);
    expect(matchesFoodQuery(food, "laatee", categories)).toBe(true);
    expect(matchesFoodQuery(food, "steamed milk", categories)).toBe(true);
    expect(matchesFoodQuery(food, "hot drinks", categories)).toBe(true);
    expect(matchesFoodQuery(food, "መጠጦች", categories)).toBe(true);
    expect(matchesFoodQuery(food, "dhugaatiwwan", categories)).toBe(true);
  });

  it("requires every token to match", () => {
    expect(matchesFoodQuery(food, "cafe milk", categories)).toBe(true);
    expect(matchesFoodQuery(food, "cafe mango", categories)).toBe(false);
  });

  it("works without a category map", () => {
    expect(matchesFoodQuery(food, "latte")).toBe(true);
    expect(matchesFoodQuery(food, "hot drinks")).toBe(false);
  });
});

describe("highlightParts", () => {
  it("marks whole query tokens case- and diacritic-insensitively", () => {
    const parts = highlightParts("Café Latte", "cafe");
    expect(parts).toEqual([
      { text: "Café", match: true },
      { text: " Latte", match: false },
    ]);
  });

  it("handles multiple tokens, regex characters and unmatched text", () => {
    expect(highlightParts("Spicy (beef) stew", "spicy (beef)")).toEqual([
      { text: "Spicy", match: true },
      { text: " ", match: false },
      { text: "(beef)", match: true },
      { text: " stew", match: false },
    ]);
    expect(highlightParts("Tea", "coffee")).toEqual([
      { text: "Tea", match: false },
    ]);
    expect(highlightParts("", "tea")).toEqual([]);
    expect(highlightParts("Tea", "  ")).toEqual([{ text: "Tea", match: false }]);
  });

  it("highlights Ethiopic text", () => {
    const parts = highlightParts("ካፌ ላቴ", "ላቴ");
    expect(parts.some((part) => part.match && part.text.includes("ላቴ"))).toBe(true);
  });
});
