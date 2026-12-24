import { describe, expect, it } from "vitest";
import type { Food, OpeningHour } from "@/types";
import {
  defaultOptionSelection,
  foodHasOptions,
  formatOpenTime,
  getActiveOptionGroups,
  getMinimumUnitPrice,
  getNextOpening,
  getRelatedFoods,
  groupMaxSelections,
  groupMinSelections,
  hasVariablePrice,
  isFoodSoldOut,
  isWithinOpeningHours,
  parseTimeToMinutes,
  validateOptionSelection,
} from "@/lib/menu";

const base = {
  id: "f1",
  branchId: "b1",
  categoryId: "c1",
  name: "Test",
  price: 100,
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
} as Food;

const food = {
  ...base,
  optionGroups: [
    {
      id: "g1",
      name: "Size",
      required: true,
      maxSelections: 1,
      options: [
        { id: "small", name: "Small", priceDelta: 0, isDefault: true },
        { id: "large", name: "Large", priceDelta: 50 },
        { id: "off", name: "Off", priceDelta: 10, isAvailable: false },
      ],
    },
    {
      id: "g2",
      name: "Extras",
      minSelections: 1,
      maxSelections: 2,
      options: [
        { id: "a", name: "A", priceDelta: 20 },
        { id: "b", name: "B", priceDelta: 30 },
        { id: "c", name: "C", priceDelta: 40 },
      ],
    },
    {
      id: "hidden",
      name: "Hidden",
      isActive: false,
      options: [{ id: "secret", name: "Secret", priceDelta: 999 }],
    },
  ],
} as Food;

describe("menu option helpers", () => {
  it("filters/sorts active groups and determines availability", () => {
    expect(getActiveOptionGroups(food).map((g) => g.id)).toEqual(["g1", "g2"]);
    expect(foodHasOptions(food)).toBe(true);
    expect(foodHasOptions(base)).toBe(false);
    expect(isFoodSoldOut({ ...base, isSoldOut: true })).toBe(true);
    expect(isFoodSoldOut({ ...base, isAvailable: false })).toBe(true);
    expect(isFoodSoldOut(base)).toBe(false);
  });

  it("derives min/max and default selection", () => {
    const groups = getActiveOptionGroups(food);
    expect(groupMinSelections(groups[0])).toBe(1);
    expect(groupMaxSelections(groups[0])).toBe(1);
    expect(groupMinSelections(groups[1])).toBe(1);
    expect(groupMaxSelections(groups[1])).toBe(2);
    expect(defaultOptionSelection(food)).toEqual(["small"]);
    expect(defaultOptionSelection(base)).toEqual([]);
  });

  it("validates required, min, max, unavailable, unknown and duplicate ids", () => {
    expect(validateOptionSelection(food, ["small", "a"]).valid).toBe(true);
    expect(validateOptionSelection(food, ["small", "a", "b"]).valid).toBe(true);

    const missing = validateOptionSelection(food, ["a"]);
    expect(missing.valid).toBe(false);
    expect(missing.errorsByGroup.g1).toBe("required");

    const tooFew = validateOptionSelection(food, ["small"]);
    expect(tooFew.errorsByGroup.g2).toBe("min");

    const tooMany = validateOptionSelection(food, ["small", "a", "b", "c"]);
    expect(tooMany.errorsByGroup.g2).toBe("max");

    const unknown = validateOptionSelection(food, ["small", "a", "nope"]);
    expect(unknown.valid).toBe(false);
    expect(unknown.unknownIds).toEqual(["nope"]);

    const unavailable = validateOptionSelection(food, ["off", "a"]);
    expect(unavailable.valid).toBe(false);
    expect(unavailable.errorsByGroup.g1).toBe("required");
  });

  it("computes minimum price and variable price flags", () => {
    expect(getMinimumUnitPrice(food)).toBe(120);
    expect(getMinimumUnitPrice(base)).toBe(100);
    expect(hasVariablePrice(food)).toBe(true);
    expect(hasVariablePrice(base)).toBe(false);
    const fixed = {
      ...base,
      optionGroups: [
        {
          id: "g",
          name: "G",
          required: true,
          options: [{ id: "x", name: "X", priceDelta: 0 }],
        },
      ],
    } as Food;
    expect(hasVariablePrice(fixed)).toBe(false);
    expect(getMinimumUnitPrice(fixed)).toBe(100);
  });

  it("picks related foods: curated, then same category, then popular", () => {
    const foods = [
      { ...base, id: "f1", categoryId: "c1" },
      { ...base, id: "curated", categoryId: "c9", relatedFoodIds: [] },
      { ...base, id: "same", categoryId: "c1", isPopular: false },
      { ...base, id: "samePop", categoryId: "c1", isPopular: true },
      { ...base, id: "cross", categoryId: "c2", isPopular: true },
    ] as Food[];
    const main = { ...base, id: "f1", categoryId: "c1", relatedFoodIds: ["curated", "f1"] } as Food;
    const related = getRelatedFoods(main, foods, 4);
    expect(related.map((f) => f.id)).toEqual([
      "curated",
      "samePop",
      "same",
      "cross",
    ]);
    expect(getRelatedFoods(main, foods, 2).map((f) => f.id)).toEqual([
      "curated",
      "samePop",
    ]);
    expect(getRelatedFoods(base, [base])).toEqual([]);
  });
});

describe("opening hours helpers", () => {
  it("parses valid times and rejects invalid ones", () => {
    expect(parseTimeToMinutes("09:00")).toBe(540);
    expect(parseTimeToMinutes("9:05")).toBe(545);
    expect(parseTimeToMinutes("23:59")).toBe(1439);
    expect(parseTimeToMinutes("24:00")).toBeNull();
    expect(parseTimeToMinutes("9")).toBeNull();
    expect(parseTimeToMinutes(undefined)).toBeNull();
  });

  it("finds the next opening in Addis time", () => {
    const hours: OpeningHour[] = [
      { dayOfWeek: 1, openTime: "08:00", closeTime: "20:00", isClosed: false },
      { dayOfWeek: 2, openTime: "10:30", closeTime: "20:00", isClosed: false },
      { dayOfWeek: 3, openTime: "09:00", isClosed: true },
      { dayOfWeek: 4, openTime: "09:00", closeTime: "20:00", isClosed: false },
    ];
    // 2026-01-05 is a Monday; 06:00 UTC = 09:00 Addis (EAT, UTC+3)
    const mondayNine = new Date("2026-01-05T06:00:00.000Z");
    expect(getNextOpening(hours, mondayNine)).toEqual({
      dayOfWeek: 2,
      dayOffset: 1,
      openTime: "10:30",
    });
    const mondaySix = new Date("2026-01-05T03:00:00.000Z");
    expect(getNextOpening(hours, mondaySix)).toEqual({
      dayOfWeek: 1,
      dayOffset: 0,
      openTime: "08:00",
    });
    expect(getNextOpening([], mondayNine)).toBeNull();
    expect(
      getNextOpening(
        [{ dayOfWeek: 1, isClosed: true, openTime: "08:00" }],
        mondayNine,
      ),
    ).toBeNull();
  });

  it("formats times for a given locale", () => {
    expect(formatOpenTime("09:00", "en-US")).toMatch(/9:00/);
    expect(formatOpenTime("bad", "en-US")).toBe("bad");
  });

  it("checks whether the schedule is open at a given instant", () => {
    const hours: OpeningHour[] = [
      { dayOfWeek: 1, openTime: "08:00", closeTime: "20:00", isClosed: false },
      { dayOfWeek: 2, openTime: "18:00", closeTime: "02:00", isClosed: false },
      { dayOfWeek: 3, openTime: "09:00", closeTime: "22:00", isClosed: true },
    ];
    // Monday 10:00 Addis (EAT, UTC+3)
    const mondayTen = new Date("2026-01-05T07:00:00.000Z");
    expect(isWithinOpeningHours(hours, mondayTen)).toBe(true);
    // Monday 07:00 Addis — before opening
    expect(
      isWithinOpeningHours(hours, new Date("2026-01-05T04:00:00.000Z")),
    ).toBe(false);
    // Tuesday 19:00 Addis — evening start of an overnight shift
    expect(
      isWithinOpeningHours(hours, new Date("2026-01-06T16:00:00.000Z")),
    ).toBe(true);
    // Wednesday 01:00 Addis — still inside Tuesday's overnight shift
    expect(
      isWithinOpeningHours(hours, new Date("2026-01-06T22:00:00.000Z")),
    ).toBe(true);
    // Wednesday 03:00 Addis — overnight shift has ended and Wednesday is closed
    expect(
      isWithinOpeningHours(hours, new Date("2026-01-07T00:00:00.000Z")),
    ).toBe(false);
    expect(isWithinOpeningHours(undefined, mondayTen)).toBeNull();
    expect(isWithinOpeningHours([], mondayTen)).toBeNull();
  });
});
