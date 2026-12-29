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
import {
  nextStepFor,
  timelineCodeFor,
} from "@/components/customer/tracking/copy";
import { isPublicPaymentRejected } from "@/lib/paymentState";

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
          code: "ORDER_CREATED",
          note: "Internal audit text",
        },
        { status: "PAID", at: "2026-01-01T10:05:00.000Z", code: "PAYMENT_CONFIRMED" },
        {
          status: "PREPARING",
          at: "2026-01-01T10:10:00.000Z",
          code: "ORDER_PREPARING",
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
      code: "ORDER_PREPARING",
    });
    expect(timeline[1]).not.toHaveProperty("note");
    expect(timeline[2].at).toBeUndefined();
  });

  it("maps safe codes to trilingual copy and ignores unknown codes", () => {
    for (const code of [
      "ORDER_CREATED",
      "PAYMENT_REJECTED",
      "PAYMENT_REFUNDED",
      "ORDER_REOPENED",
      "ORDER_PREPARING",
      "ORDER_COMPLETED",
    ]) {
      const copy = timelineCodeFor(code);
      expect(copy).not.toBeNull();
      expect(copy!.every((value) => value.trim().length > 0)).toBe(true);
    }
    expect(timelineCodeFor("ORDER_REOPENED")?.[0]).toBe(
      "Order reopened for payment",
    );
    expect(timelineCodeFor("UNKNOWN_INTERNAL_CODE")).toBeNull();
    expect(timelineCodeFor(undefined)).toBeNull();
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

describe("customer cancellation request copy", () => {
  const order = (overrides: Partial<PublicOrder> = {}): PublicOrder =>
    ({
      id: "o1",
      orderNumber: "1001",
      publicToken: "token",
      orderType: "PICKUP",
      status: "AWAITING_PAYMENT",
      paymentStatus: "UNPAID",
      customerName: "Hana",
      subtotal: 100,
      vat: 15,
      deliveryFee: 0,
      total: 115,
      createdAt: "2026-01-01T10:00:00.000Z",
      branch: { id: "b1", name: "Bole", paymentAccounts: [] },
      items: [],
      ...overrides,
    }) as PublicOrder;

  it("shows a pending-cancellation next step for unpaid and paid orders", () => {
    for (const status of ["AWAITING_PAYMENT", "PAID"] as const) {
      const step = nextStepFor(
        order({
          status,
          paymentStatus: status === "PAID" ? "PAID" : "UNPAID",
          cancelRequestedAt: "2026-01-01T10:05:00.000Z",
        }),
      );
      expect(step.tone).toBe("warning");
      expect(step.title[0]).toBe("Cancellation requested");
      for (const value of [...step.title, ...step.body]) {
        expect(value.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("honours explicit cancelRequestStatus values and legacy fallback", () => {
    const pendingByStatus = nextStepFor(
      order({
        status: "PAID",
        paymentStatus: "PAID",
        cancelRequestStatus: "PENDING",
      }),
    );
    expect(pendingByStatus.title[0]).toBe("Cancellation requested");

    for (const status of ["AWAITING_PAYMENT", "PAID"] as const) {
      const declined = nextStepFor(
        order({
          status,
          paymentStatus: status === "PAID" ? "PAID" : "UNPAID",
          cancelRequestedAt: "2026-01-01T10:05:00.000Z",
          cancelRequestStatus: "DECLINED",
          cancelRequestDecisionNote: "Payment already verified",
        }),
      );
      expect(declined.tone).toBe("warning");
      expect(declined.title[0]).toBe("Cancellation declined");
      for (const value of [...declined.title, ...declined.body]) {
        expect(value.trim().length).toBeGreaterThan(0);
      }
    }

    const withdrawn = nextStepFor(
      order({
        status: "PAID",
        paymentStatus: "PAID",
        cancelRequestedAt: "2026-01-01T10:05:00.000Z",
        cancelRequestStatus: "WITHDRAWN",
      }),
    );
    expect(withdrawn.title[0]).toBe("Payment confirmed — kitchen is next");
  });

  it("distinguishes staff rejection from an automatic verification failure", () => {
    const rejected = order({
      status: "AWAITING_PAYMENT",
      paymentStatus: "FAILED",
      paymentRejected: true,
      rejectionReason: "Reference could not be confirmed",
    });
    expect(isPublicPaymentRejected(rejected)).toBe(true);
    expect(nextStepFor(rejected).title[0]).toBe("Payment not accepted");
    for (const value of [
      ...nextStepFor(rejected).title,
      ...nextStepFor(rejected).body,
    ]) {
      expect(value.trim().length).toBeGreaterThan(0);
    }

    const failed = order({
      status: "AWAITING_PAYMENT",
      paymentStatus: "FAILED",
      paymentRejected: false,
    });
    expect(isPublicPaymentRejected(failed)).toBe(false);
    expect(nextStepFor(failed).title[0]).toBe("Payment could not be verified");
  });

  it("keeps later-stage and closed-order copy authoritative", () => {
    const preparing = nextStepFor(
      order({
        status: "PREPARING",
        paymentStatus: "PAID",
        cancelRequestedAt: "2026-01-01T10:05:00.000Z",
      }),
    );
    expect(preparing.title[0]).toBe("Your order is being prepared");

    const cancelled = nextStepFor(
      order({
        status: "CANCELLED",
        paymentStatus: "PAID",
        cancelRequestedAt: "2026-01-01T10:05:00.000Z",
      }),
    );
    expect(cancelled.title[0]).toBe("This order was cancelled");
  });

  it("guides expired late-payment states without asking for a second payment", () => {
    const lateCopy = (
      paymentStatus: PublicOrder["paymentStatus"],
      overrides: Partial<PublicOrder> = {},
    ) =>
      nextStepFor(
        order({
          status: "EXPIRED",
          paymentStatus,
          ...overrides,
        }),
      );

    for (const paymentStatus of ["SUBMITTED", "VERIFYING"] as const) {
      const step = lateCopy(paymentStatus);
      expect(step.tone).toBe("info");
      expect(step.title[0]).toBe("Late payment submitted");
      expect(step.body[0]).toContain("Do not send another payment");
    }

    const review = lateCopy("NEEDS_REVIEW");
    expect(review.tone).toBe("warning");
    expect(review.title[0]).toBe("Late payment under review");
    expect(review.body[0]).toContain("Do not send another payment");

    const rejected = lateCopy("FAILED", { paymentRejected: true });
    expect(rejected.tone).toBe("danger");
    expect(rejected.title[0]).toBe("Payment not accepted");
    expect(rejected.body[0]).toContain("do not send a new payment");

    const unverified = lateCopy("FAILED", { paymentRejected: false });
    expect(unverified.tone).toBe("danger");
    expect(unverified.title[0]).toBe("Payment could not be verified");
    expect(unverified.body[0]).toContain("do not send a new payment");

    const unpaid = lateCopy("UNPAID");
    expect(unpaid.tone).toBe("warning");
    expect(unpaid.title[0]).toBe("This order expired");

    for (const step of [review, rejected, unverified, unpaid]) {
      for (const value of [...step.title, ...step.body]) {
        expect(value.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("shows refunded copy for cancelled orders with a refunded payment", () => {
    const refunded = nextStepFor(
      order({ status: "CANCELLED", paymentStatus: "REFUNDED" }),
    );
    expect(refunded.tone).toBe("neutral");
    expect(refunded.title[0]).toBe("Payment refunded");
    for (const value of [...refunded.title, ...refunded.body]) {
      expect(value.trim().length).toBeGreaterThan(0);
    }

    const cancelled = nextStepFor(
      order({ status: "CANCELLED", paymentStatus: "PAID" }),
    );
    expect(cancelled.title[0]).toBe("This order was cancelled");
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
