export interface SseEventLike {
  type?: string;
  replay?: boolean;
  replayed?: boolean;
  isRead?: boolean;
  title?: string;
  message?: string;
  notificationType?: string;
  orderNumber?: string;
  orderId?: string;
  data?: Record<string, unknown>;
  [key: string]: unknown;
}

const ORDER_NOTIFICATION_TYPES = new Set([
  "ORDER_PAID",
  "ORDER_PREPARING",
  "ORDER_READY",
  "ORDER_OUT_FOR_DELIVERY",
  "ORDER_DELIVERED",
  "ORDER_CANCEL_REQUESTED",
  "ORDER_CANCELLED",
]);

const PAYMENT_NOTIFICATION_TYPES = new Set([
  "PAYMENT_NEEDS_REVIEW",
  "PAYMENT_FAILED",
]);

const NOTIFICATION_KEYS = [
  "adminNotifications",
  "adminNotificationEvents",
  "adminNotificationStatus",
];

const ORDER_KEYS = [
  "adminOrders",
  "adminOrder",
  "adminPayments",
  "adminDashboard",
  "adminReports",
];

export function isOrderOrPaymentNotification(type: string): boolean {
  return ORDER_NOTIFICATION_TYPES.has(type) || PAYMENT_NOTIFICATION_TYPES.has(type);
}

export function isPaymentNotification(type: string): boolean {
  return PAYMENT_NOTIFICATION_TYPES.has(type);
}

/** React Query key prefixes to invalidate for an SSE event. */
export function invalidationKeysForEvent(
  eventName: string,
  data: SseEventLike,
): string[][] {
  const keys = new Set<string>();
  const add = (names: string[]) => names.forEach((name) => keys.add(name));
  const type = String(data.type || eventName || "");
  const notificationType = String(data.notificationType || "");

  if (type === "notification") {
    add(NOTIFICATION_KEYS);
    if (isOrderOrPaymentNotification(notificationType)) add(ORDER_KEYS);
  } else if (type === "order-paid") {
    add(ORDER_KEYS);
    add(NOTIFICATION_KEYS);
  } else if (type === "order-updated") {
    add(ORDER_KEYS);
  } else if (
    type === "payment-needs-review" ||
    type === "payment-failed" ||
    type === "order-refunded"
  ) {
    add(ORDER_KEYS);
    add(NOTIFICATION_KEYS);
  }

  return [...keys].map((name) => [name]);
}

export function extractOrderRef(data: SseEventLike): {
  orderId?: string;
  orderNumber?: string;
} {
  const nested =
    data.data && typeof data.data === "object"
      ? (data.data as Record<string, unknown>)
      : {};
  const rawId = data.orderId ?? nested.orderId;
  const rawNumber = data.orderNumber ?? nested.orderNumber;
  return {
    orderId:
      rawId !== undefined && rawId !== null && String(rawId)
        ? String(rawId)
        : undefined,
    orderNumber:
      rawNumber !== undefined && rawNumber !== null && String(rawNumber)
        ? String(rawNumber)
        : undefined,
  };
}

/** Deep link for an SSE notification (payments review vs. order drawer). */
export function adminAlertHref(data: SseEventLike): string | undefined {
  const { orderId } = extractOrderRef(data);
  if (!orderId) return undefined;
  const notificationType = String(data.notificationType || "");
  if (
    notificationType === "PAYMENT_NEEDS_REVIEW" ||
    notificationType === "PAYMENT_FAILED"
  ) {
    return `/admin/payments?order=${orderId}`;
  }
  return `/admin/orders?order=${orderId}`;
}

export function sseToastType(
  notificationType: string,
): "info" | "success" | "warning" {
  if (
    notificationType === "PAYMENT_NEEDS_REVIEW" ||
    notificationType === "PAYMENT_FAILED" ||
    notificationType === "ORDER_CANCEL_REQUESTED" ||
    notificationType === "ORDER_CANCELLED"
  ) {
    return "warning";
  }
  if (
    notificationType === "ORDER_PAID" ||
    notificationType === "ORDER_DELIVERED"
  ) {
    return "success";
  }
  return "info";
}
