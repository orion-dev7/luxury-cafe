import { describe, expect, it } from "vitest";
import type {
  AdminOrder,
  OrderStatusEvent,
  PaymentAttemptEvidence,
} from "@/types";
import {
  canReopenExpiredOrder,
  isLatePaymentRefundable,
  isValidCashPayment,
  isValidRefundDetails,
  isValidReopenNote,
  wasOrderReopened,
} from "@/lib/paymentActions";

const attempt: PaymentAttemptEvidence = {
  id: "attempt-1",
  bank: "telebirr",
  reference: "FT24ABC123",
  verifyStatus: "VERIFIED",
  createdAt: "2026-01-01T10:00:00.000Z",
};

const reopenedHistory: OrderStatusEvent[] = [
  {
    status: "AWAITING_PAYMENT",
    at: "2026-01-01T10:00:00.000Z",
    code: "ORDER_REOPENED",
  },
];

const lateOrder = (
  overrides: Partial<
    Pick<
      AdminOrder,
      | "status"
      | "paymentStatus"
      | "statusHistory"
      | "latestAttempt"
      | "paymentAttempts"
    >
  > = {},
) => ({
  status: "EXPIRED" as const,
  paymentStatus: "NEEDS_REVIEW" as const,
  statusHistory: [] as OrderStatusEvent[],
  latestAttempt: attempt as PaymentAttemptEvidence | null,
  ...overrides,
});

describe("payment action validation", () => {
  it("requires a cash amount at least equal to the order total and a note", () => {
    expect(isValidCashPayment(480, "480", "Paid at counter")).toBe(true);
    expect(isValidCashPayment(480, "500", "Paid at counter")).toBe(true);
    expect(isValidCashPayment(480, "479.99", "Paid at counter")).toBe(false);
    expect(isValidCashPayment(480, "480", "   ")).toBe(false);
    expect(isValidCashPayment(480, "", "Paid at counter")).toBe(false);
    expect(isValidCashPayment(480, "abc", "Paid at counter")).toBe(false);
    expect(isValidCashPayment(480, "0", "Paid at counter")).toBe(false);
  });

  it("requires full-refund confirmation plus method, reference, and note", () => {
    const valid = {
      note: "Returned in full",
      method: "CBE",
      reference: "RF-1",
      confirmed: true,
    };
    expect(isValidRefundDetails(valid)).toBe(true);
    expect(isValidRefundDetails({ ...valid, confirmed: false })).toBe(false);
    expect(isValidRefundDetails({ ...valid, note: "  " })).toBe(false);
    expect(isValidRefundDetails({ ...valid, method: "" })).toBe(false);
    expect(isValidRefundDetails({ ...valid, reference: "   " })).toBe(false);
  });

  it("requires a non-empty reopen note within the schema limit", () => {
    expect(isValidReopenNote("Customer paid before expiry")).toBe(true);
    expect(isValidReopenNote("  Reopening for late proof  ")).toBe(true);
    expect(isValidReopenNote("")).toBe(false);
    expect(isValidReopenNote("   ")).toBe(false);
    expect(isValidReopenNote("x".repeat(300))).toBe(true);
    expect(isValidReopenNote("x".repeat(301))).toBe(false);
  });

  it("only allows reopening unresolved expired orders", () => {
    for (const paymentStatus of [
      "UNPAID",
      "FAILED",
      "NEEDS_PROOF",
      "NEEDS_REVIEW",
    ] as const) {
      expect(
        canReopenExpiredOrder({ status: "EXPIRED", paymentStatus }),
      ).toBe(true);
    }
    expect(
      canReopenExpiredOrder({ status: "EXPIRED", paymentStatus: "PAID" }),
    ).toBe(false);
    expect(
      canReopenExpiredOrder({ status: "EXPIRED", paymentStatus: "REFUNDED" }),
    ).toBe(false);
    for (const status of [
      "AWAITING_PAYMENT",
      "CANCELLED",
      "COMPLETED",
      "PAID",
    ] as const) {
      expect(
        canReopenExpiredOrder({ status, paymentStatus: "NEEDS_REVIEW" }),
      ).toBe(false);
    }
  });

  it("detects prior reopen history through the safe timeline code", () => {
    expect(wasOrderReopened({ statusHistory: reopenedHistory })).toBe(true);
    expect(
      wasOrderReopened({
        statusHistory: [
          {
            status: "EXPIRED",
            at: "2026-01-01T09:00:00.000Z",
            code: "PAYMENT_EXPIRED",
          },
        ],
      }),
    ).toBe(false);
    expect(wasOrderReopened({ statusHistory: [] })).toBe(false);
    expect(wasOrderReopened({ statusHistory: undefined })).toBe(false);
  });

  it("allows late-payment refunds only for expired or reopened orders with an attempt", () => {
    expect(isLatePaymentRefundable(lateOrder())).toBe(true);
    expect(
      isLatePaymentRefundable(
        lateOrder({ latestAttempt: null, paymentAttempts: [attempt] }),
      ),
    ).toBe(true);
    expect(
      isLatePaymentRefundable(
        lateOrder({
          status: "AWAITING_PAYMENT",
          paymentStatus: "FAILED",
          statusHistory: reopenedHistory,
        }),
      ),
    ).toBe(true);

    // No payment attempt on file.
    expect(
      isLatePaymentRefundable(
        lateOrder({
          latestAttempt: null,
          paymentAttempts: [],
          paymentStatus: "UNPAID",
        }),
      ),
    ).toBe(false);
    // Paid/refunded orders use the regular refund path.
    expect(
      isLatePaymentRefundable(
        lateOrder({ status: "PAID", paymentStatus: "PAID" }),
      ),
    ).toBe(false);
    expect(
      isLatePaymentRefundable(
        lateOrder({ status: "CANCELLED", paymentStatus: "REFUNDED" }),
      ),
    ).toBe(false);
    // Reopened history only counts while the order is back awaiting payment.
    expect(
      isLatePaymentRefundable(
        lateOrder({
          status: "AWAITING_PAYMENT",
          paymentStatus: "FAILED",
          statusHistory: [],
        }),
      ),
    ).toBe(false);
    expect(
      isLatePaymentRefundable(
        lateOrder({ status: "CANCELLED", statusHistory: reopenedHistory }),
      ),
    ).toBe(false);
  });
});
