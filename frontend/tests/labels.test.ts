import { describe, expect, it } from "vitest";
import {
  ALLERGEN_LABELS,
  ORDER_STATUS_META,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_META,
  VERIFY_STATUS_META,
  labelOf,
  statusMetaOf,
} from "@/lib/labels";
import type { OrderStatus, PaymentStatus } from "@/types";

describe("unified status metadata", () => {
  it("maps every order status to the agreed tone", () => {
    const expected: Record<OrderStatus, string> = {
      AWAITING_PAYMENT: "neutral",
      PAID: "info",
      PREPARING: "warning",
      READY: "success",
      OUT_FOR_DELIVERY: "info",
      COMPLETED: "neutral",
      CANCELLED: "danger",
      EXPIRED: "neutral",
    };
    expect(Object.keys(ORDER_STATUS_META).sort()).toEqual(
      Object.keys(expected).sort(),
    );
    for (const [status, tone] of Object.entries(expected)) {
      const meta = ORDER_STATUS_META[status as OrderStatus];
      expect(meta.tone).toBe(tone);
      expect(meta.label).toHaveLength(3);
      for (const value of meta.label) expect(value.trim().length).toBeGreaterThan(0);
    }
  });

  it("maps every payment status, including NEEDS_PROOF", () => {
    const expected: Record<PaymentStatus, string> = {
      UNPAID: "neutral",
      SUBMITTED: "info",
      VERIFYING: "info",
      NEEDS_REVIEW: "warning",
      NEEDS_PROOF: "warning",
      PAID: "success",
      FAILED: "danger",
      REFUNDED: "neutral",
    };
    expect(Object.keys(PAYMENT_STATUS_META).sort()).toEqual(
      Object.keys(expected).sort(),
    );
    for (const [status, tone] of Object.entries(expected)) {
      const meta = PAYMENT_STATUS_META[status as PaymentStatus];
      expect(meta.tone).toBe(tone);
      expect(meta.label).toHaveLength(3);
    }
  });

  it("maps Verify.ET statuses to semantic tones", () => {
    expect(VERIFY_STATUS_META.VERIFIED.tone).toBe("success");
    expect(VERIFY_STATUS_META.PENDING.tone).toBe("info");
    expect(VERIFY_STATUS_META.NOT_FOUND.tone).toBe("danger");
    expect(VERIFY_STATUS_META.MISMATCH.tone).toBe("danger");
    expect(VERIFY_STATUS_META.ERROR.tone).toBe("danger");
    for (const meta of Object.values(VERIFY_STATUS_META)) {
      expect(meta.label).toHaveLength(3);
      for (const value of meta.label) expect(value.trim().length).toBeGreaterThan(0);
    }
  });

  it("labels every allergen in all three languages", () => {
    expect(Object.keys(ALLERGEN_LABELS).sort()).toEqual([
      "DAIRY",
      "EGGS",
      "FISH",
      "GLUTEN",
      "NUTS",
      "SESAME",
      "SHELLFISH",
      "SOY",
    ]);
    for (const label of Object.values(ALLERGEN_LABELS)) {
      expect(label).toHaveLength(3);
      for (const value of label) expect(value.trim().length).toBeGreaterThan(0);
    }
  });

  it("falls back safely for unknown keys", () => {
    expect(statusMetaOf(PAYMENT_STATUS_META, "SOMETHING_NEW")).toEqual({
      label: ["SOMETHING_NEW", "SOMETHING_NEW", "SOMETHING_NEW"],
      tone: "neutral",
    });
    expect(labelOf(PAYMENT_STATUS_LABELS, "PAID")[0]).toBe("Paid");
    expect(statusMetaOf(ORDER_STATUS_META, "READY").tone).toBe("success");
  });
});
