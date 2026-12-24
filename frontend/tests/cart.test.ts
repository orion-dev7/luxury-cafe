import { describe, expect, it } from "vitest";
import type { Food } from "@/types";
import {
  buildSelectedOptions,
  cartLineKey,
  cartTotals,
  computeUnitPrice,
  normalizeNotes,
  normalizeStoredCart,
  optionIdsFromSnapshots,
} from "@/lib/cart";

const food = {
  id: "food-1",
  branchId: "b1",
  categoryId: "c1",
  name: "Doro Wat",
  price: 400,
  imageUrls: [],
  isAvailable: true,
  isPopular: true,
  isChefRecommended: false,
  isNewItem: false,
  isVegetarian: false,
  isVegan: false,
  isHalal: true,
  isSpicy: true,
  containsNuts: false,
  isGlutenFree: false,
  optionGroups: [
    {
      id: "g-spice",
      name: "Spice",
      required: true,
      maxSelections: 1,
      options: [
        { id: "mild", name: "Mild", priceDelta: 0, isDefault: true },
        { id: "hot", name: "Hot", priceDelta: 0 },
      ],
    },
    {
      id: "g-sides",
      name: "Sides",
      maxSelections: 2,
      options: [
        { id: "injera", name: "Injera", priceDelta: 0 },
        { id: "ayib", name: "Ayib", priceDelta: 40 },
      ],
    },
    {
      id: "g-inactive",
      name: "Hidden",
      isActive: false,
      options: [{ id: "secret", name: "Secret", priceDelta: 99 }],
    },
  ],
} as Food;

describe("cart line keys and notes", () => {
  it("normalizes notes", () => {
    expect(normalizeNotes("  no   onions \n please ")).toBe("no onions please");
    expect(normalizeNotes(null)).toBe("");
  });

  it("builds deterministic line keys independent of option order", () => {
    expect(cartLineKey("f1", ["b", "a"], " note ")).toBe(
      cartLineKey("f1", ["a", "b"], "note"),
    );
    expect(cartLineKey("f1", ["a"])).toBe("f1|a|");
    expect(cartLineKey("f1", ["a"], "x")).not.toBe(cartLineKey("f1", ["a"]));
    expect(cartLineKey("f1", ["a", "a"])).toBe(cartLineKey("f1", ["a"]));
  });
});

describe("option snapshots and pricing", () => {
  it("resolves active option snapshots in group/option order", () => {
    const snapshots = buildSelectedOptions(food, ["ayib", "mild", "injera", "secret", "nope"]);
    expect(snapshots.map((o) => o.optionId)).toEqual(["mild", "injera", "ayib"]);
    expect(optionIdsFromSnapshots(snapshots)).toEqual(["mild", "injera", "ayib"]);
    expect(snapshots[0]).toMatchObject({ groupId: "g-spice", optionName: "Mild" });
    expect(snapshots[2].priceDelta).toBe(40);
  });

  it("computes unit price and totals defensively", () => {
    const snapshots = buildSelectedOptions(food, ["hot", "ayib"]);
    expect(computeUnitPrice(food.price, snapshots)).toBe(440);
    expect(computeUnitPrice(120, [{ priceDelta: 30 }, { priceDelta: -10 }])).toBe(140);
    expect(computeUnitPrice(Number.NaN, [])).toBe(0);
    expect(cartTotals([])).toEqual({ totalItems: 0, totalAmount: 0 });
    expect(
      cartTotals([
        { unitPrice: 440, quantity: 2 },
        { unitPrice: 120.5, quantity: 1 },
      ]),
    ).toEqual({ totalItems: 3, totalAmount: 1000.5 });
  });
});

describe("persisted cart normalization", () => {
  it("hydrates legacy entries and rejects corrupt data", () => {
    expect(normalizeStoredCart(null)).toEqual([]);
    expect(normalizeStoredCart([null, 5, {}])).toEqual([]);

    const legacy = normalizeStoredCart([
      {
        food,
        quantity: 3,
        notes: " extra ",
      },
    ]);
    expect(legacy).toHaveLength(1);
    expect(legacy[0]).toMatchObject({
      quantity: 3,
      notes: "extra",
      selectedOptions: [],
      unitPrice: 400,
    });
    expect(legacy[0].id).toContain("food-1");
    expect(legacy[0].lineKey).toBe(cartLineKey("food-1", [], "extra"));

    const modern = normalizeStoredCart([
      {
        id: "line-1",
        lineKey: "food-1|ayib|",
        food,
        quantity: 2,
        selectedOptions: buildSelectedOptions(food, ["ayib"]),
        unitPrice: 440,
      },
    ]);
    expect(modern[0]).toMatchObject({
      id: "line-1",
      lineKey: "food-1|ayib|",
      unitPrice: 440,
      quantity: 2,
    });
    expect(modern[0].selectedOptions[0].optionId).toBe("ayib");
  });

  it("clamps invalid quantities and recomputes missing prices", () => {
    const [entry] = normalizeStoredCart([
      {
        id: "x",
        food,
        quantity: 0,
        selectedOptions: buildSelectedOptions(food, ["ayib"]),
      },
    ]);
    expect(entry.quantity).toBe(1);
    expect(entry.unitPrice).toBe(440);
  });
});
