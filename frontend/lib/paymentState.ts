import type { PublicOrder } from "@/types";

type RejectionLike = Pick<PublicOrder, "paymentStatus" | "paymentRejected">;

/**
 * True when the branch explicitly rejected the submitted payment. Automatic
 * verification failures also end in FAILED, but they are not staff rejections.
 */
export function isPublicPaymentRejected(order: RejectionLike): boolean {
  return order.paymentStatus === "FAILED" && Boolean(order.paymentRejected);
}
