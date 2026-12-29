/** Shared validation and eligibility rules for admin payment exception actions. */

import type { AdminOrder } from "@/types";

export interface RefundDetailsInput {
  note: string;
  method: string;
  reference: string;
  confirmed: boolean;
}

export function isValidCashPayment(
  total: number,
  amountInput: string,
  note: string,
): boolean {
  const amount = Number(amountInput);
  return Boolean(
    amountInput.trim() &&
      note.trim() &&
      Number.isFinite(amount) &&
      amount > 0 &&
      amount + 0.005 >= total,
  );
}

/**
 * Launch refunds are full-amount only: staff must confirm the full amount was
 * returned manually and record the method, reference, and audit note.
 */
export function isValidRefundDetails(input: RefundDetailsInput): boolean {
  return Boolean(
    input.note.trim() &&
      input.method.trim() &&
      input.reference.trim() &&
      input.confirmed,
  );
}

export function isValidReopenNote(note: string): boolean {
  const trimmed = note.trim();
  return Boolean(trimmed && trimmed.length <= 300);
}

/** Only unresolved expired orders can be reopened with a fresh payment window. */
export function canReopenExpiredOrder(
  order: Pick<AdminOrder, "status" | "paymentStatus">,
): boolean {
  return (
    order.status === "EXPIRED" &&
    order.paymentStatus !== "PAID" &&
    order.paymentStatus !== "REFUNDED"
  );
}

export function wasOrderReopened(
  order: Pick<AdminOrder, "statusHistory">,
): boolean {
  return (order.statusHistory ?? []).some(
    (event) => event.code === "ORDER_REOPENED",
  );
}

/**
 * Late-payment refunds are limited to expired orders (or reopened orders back
 * in Awaiting payment) that actually have a payment attempt on file.
 */
export function isLatePaymentRefundable(
  order: Pick<
    AdminOrder,
    | "status"
    | "paymentStatus"
    | "statusHistory"
    | "latestAttempt"
    | "paymentAttempts"
  >,
): boolean {
  if (order.paymentStatus === "PAID" || order.paymentStatus === "REFUNDED") {
    return false;
  }
  const hasAttempt =
    Boolean(order.latestAttempt) || (order.paymentAttempts?.length ?? 0) > 0;
  if (!hasAttempt) return false;
  return (
    order.status === "EXPIRED" ||
    (order.status === "AWAITING_PAYMENT" && wasOrderReopened(order))
  );
}
