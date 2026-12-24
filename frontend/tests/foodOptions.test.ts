import { describe, expect, it } from "vitest";
import type { Food, FoodOptionGroup } from "@/types";
import {
  MAX_OPTIONS_PER_GROUP,
  MAX_OPTION_GROUPS,
  MAX_PREP_MINUTES,
  MAX_RELATED_FOODS,
  createEmptyOptionGroup,
  normalizeAllergens,
  optionGroupsFromFood,
  optionGroupsPayload,
  optionTranslationCompleteness,
  parsePrepMinutes,
  relatedFoodCandidates,
  toggleRelatedFoodId,
  validateOptionGroups,
} from "@/lib/foodOptions";

const group = (overrides: Partial<FoodOptionGroup> = {}): FoodOptionGroup => ({
  id: "g1",
  name: "Size",
  required: false,
  minSelections: 0,
  maxSelections: 1,
  isActive: true,
  options: [{ id: "o1", name: "Small", priceDelta: 0 }],
  ...overrides,
});

const food = (overrides: Partial<Food> = {}): Food =>
  ({
    id: "f1",
    branchId: "b1",
    categoryId: "c1",
    name: "Doro Wat",
    price: 300,
    imageUrls: [],
    isAvailable: true,
    isPopular: false,
    isChefRecommended: false,
    isNewItem: false,
    isVegetarian: false,
    isVegan: false,
    isHalal: true,
    isSpicy: false,
    containsNuts: false,
    isGlutenFree: false,
    ...overrides,
  }) as Food;

describe("option group validation", () => {
  it("accepts a coherent group", () => {
    expect(validateOptionGroups([group()])).toEqual([]);
  });

  it("flags missing names, empty groups and too many groups", () => {
    const issues = validateOptionGroups([
      group({ name: "  ", options: [] }),
      ...Array.from({ length: MAX_OPTION_GROUPS }, (_, index) =>
        group({ id: `g${index + 2}`, name: `Group ${index + 2}` }),
      ),
    ]);
    const codes = issues.map((issue) => issue.code);
    expect(codes).toContain("too_many_groups");
    expect(codes).toContain("group_name_required");
    expect(codes).toContain("group_no_options");
  });

  it("enforces required/min/max coherence and available options", () => {
    expect(
      validateOptionGroups([
        group({ required: true, minSelections: 0, maxSelections: 1 }),
      ]).map((issue) => issue.code),
    ).toContain("group_required_min");

    expect(
      validateOptionGroups([
        group({ minSelections: 3, maxSelections: 2 }),
      ]).map((issue) => issue.code),
    ).toContain("group_min_exceeds_max");

    expect(
      validateOptionGroups([
        group({
          required: true,
          minSelections: 1,
          options: [{ id: "o1", name: "Small", priceDelta: 0, isAvailable: false }],
        }),
      ]).map((issue) => issue.code),
    ).toContain("group_required_no_available");
  });

  it("validates option names, deltas, duplicate ids and default caps", () => {
    const issues = validateOptionGroups([
      group({
        maxSelections: 1,
        options: [
          {
            id: "dup",
            name: "",
            nameAm: "x".repeat(121),
            priceDelta: -5,
            isDefault: true,
          },
          { id: "dup", name: "Large", priceDelta: 0, isDefault: true },
        ],
      }),
    ]);
    const codes = issues.map((issue) => issue.code);
    expect(codes).toEqual(
      expect.arrayContaining([
        "option_name_required",
        "option_name_too_long",
        "option_delta_invalid",
        "option_duplicate_id",
        "group_defaults_exceed_max",
      ]),
    );
  });

  it("flags oversized descriptions and too many options", () => {
    const codes = validateOptionGroups([
      group({
        description: "x".repeat(301),
        options: Array.from({ length: MAX_OPTIONS_PER_GROUP + 1 }, (_, index) => ({
          id: `o${index}`,
          name: `Option ${index}`,
          priceDelta: 0,
        })),
      }),
    ]).map((issue) => issue.code);
    expect(codes).toContain("group_description_too_long");
    expect(codes).toContain("group_too_many_options");
  });
});

describe("option group payload and normalization", () => {
  it("trims text, assigns sort orders and clamps min/max", () => {
    const payload = optionGroupsPayload([
      group({
        name: " Size ",
        nameAm: " መጠን ",
        nameOm: " ",
        description: " Pick one ",
        sortOrder: 9,
        isActive: true,
        minSelections: 0,
        maxSelections: 1,
        options: [
          {
            id: "o2",
            name: " Large ",
            nameAm: "",
            nameOm: " Gurguddaa ",
            priceDelta: 45,
            isDefault: true,
            isAvailable: false,
            sortOrder: 7,
          },
        ],
      }),
    ]);
    expect(payload[0]).toMatchObject({
      id: "g1",
      name: "Size",
      nameAm: "መጠን",
      description: "Pick one",
      sortOrder: 0,
      isActive: true,
      required: false,
      minSelections: 0,
      maxSelections: 1,
    });
    expect(payload[0].nameOm).toBeUndefined();
    expect(payload[0].options[0]).toMatchObject({
      id: "o2",
      name: "Large",
      nameOm: "Gurguddaa",
      priceDelta: 45,
      isDefault: true,
      isAvailable: false,
      sortOrder: 0,
    });
    expect(payload[0].options[0].nameAm).toBeUndefined();
  });

  it("raises required min to at least 1 and max to at least min", () => {
    const payload = optionGroupsPayload([
      group({ required: true, minSelections: 3, maxSelections: 1 }),
    ]);
    expect(payload[0].minSelections).toBe(3);
    expect(payload[0].maxSelections).toBe(3);
  });

  it("clones persisted groups preserving ids and defaults", () => {
    const cloned = optionGroupsFromFood({
      optionGroups: [
        group({
          id: "keep-group",
          options: [{ id: "keep-opt", name: "Small", priceDelta: 10 }],
        }),
      ],
    });
    expect(cloned[0].id).toBe("keep-group");
    expect(cloned[0].options[0].id).toBe("keep-opt");
    expect(cloned[0].options[0].isAvailable).toBe(true);
    expect(cloned[0].isActive).toBe(true);
  });

  it("creates a new group with a fresh local id and one option", () => {
    const first = createEmptyOptionGroup(0);
    const second = createEmptyOptionGroup(1);
    expect(first.id).not.toBe(second.id);
    expect(first.options).toHaveLength(1);
    expect(first.id.startsWith("grp-")).toBe(true);
    expect(first.options[0].id.startsWith("opt-")).toBe(true);
  });
});

describe("option translation completeness", () => {
  it("counts missing group and option translations", () => {
    const result = optionTranslationCompleteness([
      group({
        nameAm: "መጠን",
        nameOm: "",
        options: [
          { id: "o1", name: "Small", nameAm: "ትንሽ", nameOm: "", priceDelta: 0 },
          { id: "o2", name: "Large", priceDelta: 0 },
        ],
      }),
    ]);
    expect(result).toEqual({
      groupsMissingAm: 0,
      groupsMissingOm: 1,
      optionsMissingAm: 1,
      optionsMissingOm: 2,
      missingCount: 4,
      complete: false,
    });
  });

  it("reports complete when every name has Amharic and Oromo", () => {
    const result = optionTranslationCompleteness([
      group({
        nameAm: "መጠን",
        nameOm: "Hanga",
        options: [
          {
            id: "o1",
            name: "Small",
            nameAm: "ትንሽ",
            nameOm: "Xiqqaa",
            priceDelta: 0,
          },
        ],
      }),
    ]);
    expect(result.complete).toBe(true);
    expect(result.missingCount).toBe(0);
  });
});

describe("related food picker helpers", () => {
  it("returns same-branch dishes excluding self, sorted by name", () => {
    const result = relatedFoodCandidates(
      [
        food({ id: "f1", name: "Doro Wat" }),
        food({ id: "f2", name: "Ayib" }),
        food({ id: "f3", name: "Kitfo", branchId: "b2" }),
        food({ id: "f4", name: "Buna" }),
      ],
      "b1",
      "f1",
    );
    expect(result.map((entry) => entry.id)).toEqual(["f2", "f4"]);
  });

  it("toggles pairings and enforces the same-branch cap", () => {
    expect(toggleRelatedFoodId([], "f1")).toEqual(["f1"]);
    expect(toggleRelatedFoodId(["f1"], "f1")).toEqual([]);
    const full = ["a", "b", "c", "d"];
    expect(toggleRelatedFoodId(full, "e")).toEqual(full);
    expect(toggleRelatedFoodId(full, "e")).toHaveLength(MAX_RELATED_FOODS);
  });
});

describe("allergen and prep time helpers", () => {
  it("keeps known allergens only, de-duplicated", () => {
    expect(
      normalizeAllergens(["NUTS", "NUTS", "BOGUS", 3, "GLUTEN"]),
    ).toEqual(["NUTS", "GLUTEN"]);
    expect(normalizeAllergens("NUTS")).toEqual([]);
    expect(normalizeAllergens(undefined)).toEqual([]);
  });

  it("parses and clamps prep minutes", () => {
    expect(parsePrepMinutes("")).toBeUndefined();
    expect(parsePrepMinutes("   ")).toBeUndefined();
    expect(parsePrepMinutes(undefined)).toBeUndefined();
    expect(parsePrepMinutes("abc")).toBeUndefined();
    expect(parsePrepMinutes("15")).toBe(15);
    expect(parsePrepMinutes(12.6)).toBe(13);
    expect(parsePrepMinutes(-5)).toBe(0);
    expect(parsePrepMinutes(String(MAX_PREP_MINUTES + 100))).toBe(
      MAX_PREP_MINUTES,
    );
  });
});
