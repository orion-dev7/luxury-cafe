import { describe, expect, it } from "vitest";
import {
  canRequestCancellation,
  canSelfCancelImmediately,
  cancelRequestStatusOf,
  isCancelRequestPending,
} from "@/lib/cancelRequest";

describe("customer cancellation state", () => {
  it("uses stored status first and supports legacy cancelled/pending orders", () => {
    expect(cancelRequestStatusOf({})).toBeUndefined();
    expect(
      cancelRequestStatusOf({
        cancelRequestedAt: "2026-01-01T10:05:00.000Z",
        status: "PAID",
      }),
    ).toBe("PENDING");
    expect(
      cancelRequestStatusOf({
        cancelRequestedAt: "2026-01-01T10:05:00.000Z",
        status: "CANCELLED",
      }),
    ).toBe("APPROVED");
    expect(
      cancelRequestStatusOf({
        cancelRequestedAt: "2026-01-01T10:05:00.000Z",
        cancelRequestStatus: "DECLINED",
      }),
    ).toBe("DECLINED");
    expect(
      cancelRequestStatusOf({ cancelRequestStatus: "WITHDRAWN" }),
    ).toBe("WITHDRAWN");
  });

  it("detects pending requests", () => {
    expect(isCancelRequestPending({ cancelRequestStatus: "PENDING" })).toBe(
      true,
    );
    expect(
      isCancelRequestPending({
        cancelRequestedAt: "2026-01-01T10:05:00.000Z",
        status: "PAID",
      }),
    ).toBe(true);
    expect(isCancelRequestPending({ cancelRequestStatus: "DECLINED" })).toBe(
      false,
    );
    expect(
      isCancelRequestPending({
        cancelRequestedAt: "2026-01-01T10:05:00.000Z",
        status: "CANCELLED",
      }),
    ).toBe(false);
  });

  it("self-cancels only unpaid orders with no payment under review", () => {
    expect(
      canSelfCancelImmediately({
        status: "AWAITING_PAYMENT",
        paymentStatus: "UNPAID",
      }),
    ).toBe(true);
    expect(
      canSelfCancelImmediately({
        status: "AWAITING_PAYMENT",
        paymentStatus: "FAILED",
      }),
    ).toBe(true);
    expect(
      canSelfCancelImmediately({
        status: "AWAITING_PAYMENT",
        paymentStatus: "SUBMITTED",
      }),
    ).toBe(false);
    expect(
      canSelfCancelImmediately({ status: "PAID", paymentStatus: "PAID" }),
    ).toBe(false);
  });

  it("allows online cancellation only before preparation", () => {
    expect(canRequestCancellation({ status: "AWAITING_PAYMENT" })).toBe(true);
    expect(canRequestCancellation({ status: "PAID" })).toBe(true);
    for (const status of [
      "PREPARING",
      "READY",
      "OUT_FOR_DELIVERY",
      "COMPLETED",
      "CANCELLED",
      "EXPIRED",
    ]) {
      expect(canRequestCancellation({ status })).toBe(false);
    }
  });
});
