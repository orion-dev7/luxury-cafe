import { describe, expect, it } from "vitest";
import type { Food, PublicOrder } from "@/types";
import {
  buildTrackingTimeline,
  getPollingIntervalMs,
  getTrackingStatusSteps,
  planReorder,
  POLL_FAST_MS,
  POLL_MID_MS,
  POLL_SLOW_MS,
} from "@/lib/tracking";

const baseFood = (overrides: Partial<Food> = {}): Food =>
  ({
    id: "f1",
    branchId: "b1",
    categoryId: "c1",
    name: "Doro Wat",
    nameAm: "ዶሮ ወጥ",
    nameOm: "Doro Waat",
    price: 300,
    imageUrls: [],
    isAvailable: true,
    isPopular: true,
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

const optionFood = (overrides: Partial<Food> = {}): Food =>
  baseFood({
    id: "f2",
    name: "Tibs",
    optionGroups: [
      {
        id: "spice",
        name: "Spice",
        required: true,
        minSelections: 1,
        maxSelections: 1,
        options: [
          { id: "mild", name: "Mild", priceDelta: 0, isDefault: true },
          { id: "hot", name: "Hot", priceDelta: 50 },
        ],
      },
    ],
    ...overrides,
  });

describe("adaptive polling policy", () => {
  it("polls fast while payment is active or the order was just paid", () => {
    expect(
      getPollingIntervalMs({ status: "AWAITING_PAYMENT", paymentStatus: "UNPAID" }),
    ).toBe(POLL_FAST_MS);
    expect(
      getPollingIntervalMs({
        status: "AWAITING_PAYMENT",
        paymentStatus: "NEEDS_REVIEW",
      }),
    ).toBe(POLL_FAST_MS);
    expect(
      getPollingIntervalMs({ status: "PAID", paymentStatus: "PAID" }),
    ).toBe(POLL_FAST_MS);
  });

  it("uses a mid cadence while preparing or in fulfilment", () => {
    expect(
      getPollingIntervalMs({ status: "PREPARING", paymentStatus: "PAID" }),
    ).toBe(POLL_MID_MS);
    expect(
      getPollingIntervalMs({ status: "READY", paymentStatus: "PAID" }),
    ).toBe(POLL_MID_MS);
    expect(
      getPollingIntervalMs({
        status: "OUT_FOR_DELIVERY",
        paymentStatus: "PAID",
      }),
    ).toBe(POLL_MID_MS);
  });

  it("backs off after completion or closure", () => {
    for (const status of ["COMPLETED", "CANCELLED", "EXPIRED"] as const) {
      expect(
        getPollingIntervalMs({ status, paymentStatus: "PAID" }),
      ).toBe(POLL_SLOW_MS);
    }
  });
});

describe("tracking timeline", () => {
  it("uses delivery vs standard stage lists", () => {
    expect(getTrackingStatusSteps("DELIVERY")).toContain("OUT_FOR_DELIVERY");
    expect(getTrackingStatusSteps("PICKUP")).not.toContain("OUT_FOR_DELIVERY");
  });

  it("marks previous stages complete, current highlighted and future upcoming", () => {
    const timeline = buildTrackingTimeline({
      orderType: "PICKUP",
      status: "PREPARING",
      createdAt: "2026-01-01T10:00:00.000Z",
      paidAt: "2026-01-01T10:05:00.000Z",
      updatedAt: "2026-01-01T10:10:00.000Z",
      statusHistory: [
        {
          status: "AWAITING_PAYMENT",
          at: "2026-01-01T10:00:00.000Z",
          note: "created",
        },
        { status: "PAID", at: "2026-01-01T10:05:00.000Z" },
        {
          status: "PREPARING",
          at: "2026-01-01T10:10:00.000Z",
          note: "Kitchen started",
        },
      ],
    });
    expect(timeline.map((step) => [step.status, step.state])).toEqual([
      ["PAID", "complete"],
      ["PREPARING", "current"],
      ["READY", "upcoming"],
      ["COMPLETED", "upcoming"],
    ]);
    expect(timeline[0].at).toBe("2026-01-01T10:05:00.000Z");
    expect(timeline[1]).toMatchObject({
      at: "2026-01-01T10:10:00.000Z",
      note: "Kitchen started",
    });
    expect(timeline[2].at).toBeUndefined();
  });

  it("falls back to paidAt/completed updatedAt and leaves unpaid orders upcoming", () => {
    const completed = buildTrackingTimeline({
      orderType: "PICKUP",
      status: "COMPLETED",
      createdAt: "2026-01-01T10:00:00.000Z",
      paidAt: "2026-01-01T10:05:00.000Z",
      updatedAt: "2026-01-01T10:40:00.000Z",
      statusHistory: [],
    });
    expect(completed[0].at).toBe("2026-01-01T10:05:00.000Z");
    expect(completed[3]).toMatchObject({
      status: "COMPLETED",
      state: "current",
      at: "2026-01-01T10:40:00.000Z",
    });

    const unpaid = buildTrackingTimeline({
      orderType: "DELIVERY",
      status: "AWAITING_PAYMENT",
      createdAt: "2026-01-01T10:00:00.000Z",
      statusHistory: [],
    });
    expect(unpaid.every((step) => step.state === "upcoming")).toBe(true);
  });
});

describe("order again planning", () => {
  const order = (items: PublicOrder["items"]) =>
    ({ items }) as Pick<PublicOrder, "items">;

  it("restores available items with options and notes", () => {
    const plan = planReorder(
      order([
        {
          id: "i1",
          foodId: "f2",
          name: "Tibs",
          unitPrice: 350,
          quantity: 2,
          subtotal: 700,
          selectedOptions: [
            {
              groupId: "spice",
              groupName: "Spice",
              optionId: "hot",
              optionName: "Hot",
              priceDelta: 50,
            },
          ],
          notes: "extra spicy",
        },
      ]),
      [optionFood()],
    );
    expect(plan.warnings).toEqual([]);
    expect(plan.lines).toHaveLength(1);
    expect(plan.lines[0]).toMatchObject({
      quantity: 2,
      selectedOptionIds: ["hot"],
      notes: "extra spicy",
    });
    expect(plan.totalQuantity).toBe(2);
  });

  it("skips sold-out or missing dishes with a warning", () => {
    const plan = planReorder(
      order([
        {
          id: "i1",
          foodId: "f1",
          name: "Doro Wat",
          unitPrice: 300,
          quantity: 1,
          subtotal: 300,
        },
      ]),
      [baseFood({ isSoldOut: true })],
    );
    expect(plan.lines).toEqual([]);
    expect(plan.removedCount).toBe(1);
    expect(plan.warnings[0]).toMatchObject({
      kind: "skipped_unavailable",
      name: "Doro Wat",
    });
  });

  it("warns about changed prices and returns invalid selections for re-choice", () => {
    const plan = planReorder(
      order([
        {
          id: "i1",
          foodId: "f2",
          name: "Tibs",
          unitPrice: 300,
          quantity: 1,
          subtotal: 300,
          selectedOptions: [
            {
              groupId: "spice",
              groupName: "Spice",
              optionId: "removed",
              optionName: "Removed",
              priceDelta: 0,
            },
          ],
        },
        {
          id: "i2",
          foodId: "f1",
          name: "Doro Wat",
          unitPrice: 250,
          quantity: 1,
          subtotal: 250,
        },
      ]),
      [optionFood(), baseFood({ price: 320 })],
    );
    expect(plan.lines.map((line) => line.food.id)).toEqual(["f1"]);
    expect(plan.lines[0].selectedOptionIds).toEqual([]);
    expect(plan.reselect).toHaveLength(1);
    expect(plan.reselect[0]).toMatchObject({
      quantity: 1,
      reason: "options_changed",
      food: { id: "f2" },
    });
    expect(plan.removedCount).toBe(0);
    expect(plan.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: "price_changed",
          name: "Doro Wat",
          previousUnitPrice: 250,
          currentUnitPrice: 320,
        }),
      ]),
    );
  });

  it("returns an item for re-choice when its options can no longer be satisfied", () => {
    const impossible = optionFood({
      optionGroups: [
        {
          id: "spice",
          name: "Spice",
          required: true,
          options: [{ id: "hot", name: "Hot", priceDelta: 50 }],
        },
      ],
    });
    const plan = planReorder(
      order([
        {
          id: "i1",
          foodId: "f2",
          name: "Tibs",
          unitPrice: 350,
          quantity: 1,
          subtotal: 350,
          selectedOptions: [
            {
              groupId: "spice",
              groupName: "Spice",
              optionId: "gone",
              optionName: "Gone",
              priceDelta: 0,
            },
          ],
        },
      ]),
      [impossible],
    );
    expect(plan.lines).toEqual([]);
    expect(plan.reselect).toHaveLength(1);
    expect(plan.reselect[0]).toMatchObject({
      reason: "options_changed",
      food: { id: "f2" },
    });
  });

  it("flags an option-free legacy item that now requires options", () => {
    const plan = planReorder(
      order([
        {
          id: "i1",
          foodId: "f2",
          name: "Tibs",
          unitPrice: 300,
          quantity: 2,
          subtotal: 600,
        },
      ]),
      [optionFood()],
    );
    expect(plan.lines).toEqual([]);
    expect(plan.reselect).toHaveLength(1);
    expect(plan.reselect[0]).toMatchObject({
      quantity: 2,
      reason: "options_required",
    });
  });

  it("keeps the remaining valid options and warns when only some became unavailable", () => {
    const multi = baseFood({
      id: "f3",
      name: "Pasta",
      optionGroups: [
        {
          id: "sauce",
          name: "Sauce",
          minSelections: 1,
          maxSelections: 2,
          options: [
            { id: "tomato", name: "Tomato", priceDelta: 0 },
            { id: "cream", name: "Cream", priceDelta: 20 },
            { id: "pesto", name: "Pesto", priceDelta: 30, isAvailable: false },
          ],
        },
      ],
    });
    const plan = planReorder(
      order([
        {
          id: "i1",
          foodId: "f3",
          name: "Pasta",
          unitPrice: 350,
          quantity: 1,
          subtotal: 350,
          selectedOptions: [
            {
              groupId: "sauce",
              groupName: "Sauce",
              optionId: "tomato",
              optionName: "Tomato",
              priceDelta: 0,
            },
            {
              groupId: "sauce",
              groupName: "Sauce",
              optionId: "pesto",
              optionName: "Pesto",
              priceDelta: 30,
            },
          ],
        },
      ]),
      [multi],
    );
    expect(plan.lines).toHaveLength(1);
    expect(plan.lines[0].selectedOptionIds).toEqual(["tomato"]);
    expect(plan.reselect).toEqual([]);
    expect(plan.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "options_changed", name: "Pasta" }),
        expect.objectContaining({
          kind: "price_changed",
          name: "Pasta",
          previousUnitPrice: 350,
          currentUnitPrice: 300,
        }),
      ]),
    );
  });
});
