import type { AdminOrder, PaymentAttemptEvidence } from "@/types";
import {
  isVerifyFailure,
  orderUrgency,
  paymentUrgency,
  type UrgencyLevel,
} from "./orderUrgency";

export type AttentionKind = "stalled_order" | "payment_review" | "verify_failure";

export interface AttentionItem {
  id: string;
  kind: AttentionKind;
  order: AdminOrder;
  href: string;
  severity: "warning" | "danger";
  stageMinutes: number;
  attempt?: PaymentAttemptEvidence;
}

export interface PaymentsLike {
  queue: AdminOrder[];
  awaiting: AdminOrder[];
}

const toMs = (value: string | number | Date | undefined | null): number => {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : 0;
};

const nowMsOf = (now: Date | number): number =>
  now instanceof Date ? now.getTime() : now;

const severityRank = (severity: AttentionItem["severity"]) =>
  severity === "danger" ? 0 : 1;

/** Orders that need an operator's attention, sorted most urgent first. */
export function buildAttentionQueue(
  liveOrders: AdminOrder[],
  payments: PaymentsLike | undefined,
  now: Date | number = Date.now(),
): AttentionItem[] {
  const nowMs = nowMsOf(now);
  const items: AttentionItem[] = [];

  for (const order of liveOrders) {
    if (!["PAID", "PREPARING", "READY", "OUT_FOR_DELIVERY"].includes(order.status)) {
      continue;
    }
    const urgency = orderUrgency(order, nowMs);
    if (!urgency.isOverdue && !urgency.noMovement) continue;
    items.push({
      id: `stalled:${order.id}`,
      kind: "stalled_order",
      order,
      href: `/admin/orders?order=${order.id}`,
      severity: urgency.isOverdue ? "danger" : "warning",
      stageMinutes: urgency.stageAgeMs / 60_000,
    });
  }

  for (const order of payments?.queue ?? []) {
    const urgency = paymentUrgency(order, nowMs);
    items.push({
      id: `review:${order.id}`,
      kind: "payment_review",
      order,
      href: `/admin/payments?order=${order.id}`,
      severity: urgency.isOverdue ? "danger" : "warning",
      stageMinutes: urgency.waitingMs / 60_000,
      attempt: order.latestAttempt ?? order.paymentAttempts?.[0],
    });
  }

  /** Verify.ET failures (or requested re-proofs) sitting in the unpaid queue. */
  const seenFailures = new Set<string>();
  for (const order of payments?.awaiting ?? []) {
    if (!isVerifyFailure(order) || seenFailures.has(order.id)) continue;
    seenFailures.add(order.id);
    const urgency = paymentUrgency(order, nowMs);
    items.push({
      id: `verify:${order.id}`,
      kind: "verify_failure",
      order,
      href: `/admin/payments?order=${order.id}`,
      severity: "danger",
      stageMinutes: urgency.waitingMs / 60_000,
      attempt: order.latestAttempt ?? order.paymentAttempts?.[0],
    });
  }

  return items.sort((a, b) => {
    const severityDiff = severityRank(a.severity) - severityRank(b.severity);
    if (severityDiff !== 0) return severityDiff;
    return b.stageMinutes - a.stageMinutes;
  });
}

const levelRank = (level: UrgencyLevel) =>
  level === "overdue" ? 0 : level === "watch" ? 1 : 2;

/** Live orders sorted so stalled/overdue orders are always first. */
export function sortLiveOrders(
  orders: AdminOrder[],
  now: Date | number = Date.now(),
): AdminOrder[] {
  const nowMs = nowMsOf(now);
  const decorated = orders.map((order) => ({
    order,
    urgency: orderUrgency(order, nowMs),
    createdMs: toMs(order.createdAt),
  }));
  decorated.sort((a, b) => {
    const rank = levelRank(a.urgency.level) - levelRank(b.urgency.level);
    if (rank !== 0) return rank;
    if (a.urgency.level === "calm") {
      return b.createdMs - a.createdMs;
    }
    return b.urgency.stageAgeMs - a.urgency.stageAgeMs;
  });
  return decorated.map((entry) => entry.order);
}
