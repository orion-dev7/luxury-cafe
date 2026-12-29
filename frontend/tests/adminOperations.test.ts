import { describe, expect, it, vi } from "vitest";
import type {
  AdminOrder,
  PaymentAttemptEvidence,
  SelectedOrderOption,
} from "@/types";
import {
  PAYMENT_REVIEW_THRESHOLD_MINUTES,
  PAYMENT_SUBMITTED_THRESHOLD_MINUTES,
  isVerifyFailure,
  orderUrgency,
  paymentUrgency,
} from "@/lib/orderUrgency";
import {
  buildAttentionQueue,
  sortLiveOrders,
} from "@/lib/adminDashboard";
import { nextOrderActions } from "@/lib/orderTransitions";
import {
  appendAdminAlert,
  clearAdminAlerts,
  countUnreadAlerts,
  getAdminAlertsSnapshot,
  markAdminAlertsSeen,
  pushAdminAlert,
  resetAdminAlertsState,
  subscribeAdminAlerts,
  type AdminAlert,
} from "@/lib/adminAlerts";
import {
  getAdminSoundSnapshot,
  isAdminSoundMuted,
  parseMutedPreference,
  playAdminChime,
  resetAdminSoundState,
  setAdminSoundMuted,
  subscribeAdminSound,
} from "@/lib/adminSound";
import {
  adminAlertHref,
  extractOrderRef,
  invalidationKeysForEvent,
  isOrderOrPaymentNotification,
  isPaymentNotification,
  sseToastType,
} from "@/lib/adminSse";
import {
  approvalGuardOf,
  buildDecisionAudit,
  isPaymentRejected,
  latestAttemptOf,
  pickExpectedAccount,
  sortPaymentQueue,
  summarizeVerifyResult,
} from "@/lib/paymentReview";
import {
  itemDisplayName,
  itemOptionName,
  itemOptionSummary,
} from "@/lib/orderDisplay";
import {
  MIN_PASSWORD_LENGTH,
  firstPasswordChangeErrorField,
  validatePasswordChange,
} from "@/lib/passwordChange";

const MINUTE = 60_000;
const NOW = new Date("2026-06-15T12:00:00.000Z");

function minutesAgo(minutes: number): string {
  return new Date(NOW.getTime() - minutes * MINUTE).toISOString();
}

function makeAttempt(
  overrides: Partial<PaymentAttemptEvidence> = {},
): PaymentAttemptEvidence {
  return {
    id: "att-1",
    bank: "cbe",
    reference: "REF123",
    verifyStatus: "VERIFIED",
    createdAt: minutesAgo(5),
    ...overrides,
  };
}

function makeOrder(overrides: Partial<AdminOrder> = {}): AdminOrder {
  return {
    id: "order-1",
    branchId: "branch-1",
    orderNumber: "101",
    publicToken: "token-1",
    orderType: "DINE_IN",
    customerName: "Selam",
    status: "PAID",
    paymentStatus: "PAID",
    subtotal: 100,
    vat: 15,
    deliveryFee: 0,
    total: 115,
    items: [
      {
        id: "item-1",
        name: "Doro Wat",
        unitPrice: 115,
        quantity: 1,
        subtotal: 115,
      },
    ],
    createdAt: minutesAgo(12),
    paidAt: minutesAgo(12),
    updatedAt: minutesAgo(12),
    statusHistory: [{ status: "PAID", at: minutesAgo(12) }],
    ...overrides,
  };
}

describe("order urgency", () => {
  it("keeps fresh orders calm and flags stalled ones by stage", () => {
    const fresh = makeOrder({
      status: "PREPARING",
      statusHistory: [{ status: "PREPARING", at: minutesAgo(4) }],
      updatedAt: minutesAgo(4),
    });
    const freshUrgency = orderUrgency(fresh, NOW);
    expect(freshUrgency.level).toBe("calm");
    expect(freshUrgency.isOverdue).toBe(false);
    expect(freshUrgency.noMovement).toBe(false);

    const watch = makeOrder({
      status: "PREPARING",
      statusHistory: [{ status: "PREPARING", at: minutesAgo(10) }],
      updatedAt: minutesAgo(10),
    });
    const watchUrgency = orderUrgency(watch, NOW);
    expect(watchUrgency.noMovement).toBe(true);
    expect(watchUrgency.level).toBe("watch");
    expect(watchUrgency.isOverdue).toBe(false);

    const overdue = makeOrder({
      status: "PAID",
      paidAt: minutesAgo(8),
      statusHistory: [{ status: "PAID", at: minutesAgo(8) }],
      createdAt: minutesAgo(15),
    });
    const overdueUrgency = orderUrgency(overdue, NOW);
    expect(overdueUrgency.level).toBe("overdue");
    expect(overdueUrgency.isOverdue).toBe(true);
    expect(overdueUrgency.overdueMs).toBe(3 * MINUTE);
    expect(overdueUrgency.stageAgeMs).toBe(8 * MINUTE);
    expect(overdueUrgency.ageMs).toBe(15 * MINUTE);
  });

  it("falls back to paidAt, updatedAt, and createdAt for stage start", () => {
    const paidFallback = makeOrder({
      status: "PAID",
      paidAt: minutesAgo(6),
      updatedAt: minutesAgo(20),
      createdAt: minutesAgo(30),
      statusHistory: [],
    });
    expect(orderUrgency(paidFallback, NOW).stageAgeMs).toBe(6 * MINUTE);

    const updatedFallback = makeOrder({
      status: "READY",
      paidAt: undefined,
      updatedAt: minutesAgo(9),
      createdAt: minutesAgo(20),
      statusHistory: [],
    });
    expect(orderUrgency(updatedFallback, NOW).level).toBe("overdue");

    const completed = makeOrder({
      status: "COMPLETED",
      statusHistory: [{ status: "COMPLETED", at: minutesAgo(60) }],
    });
    const completedUrgency = orderUrgency(completed, NOW);
    expect(completedUrgency.thresholdMinutes).toBeNull();
    expect(completedUrgency.level).toBe("calm");
    expect(completedUrgency.isOverdue).toBe(false);
  });

  it("picks the latest matching status history entry", () => {
    const order = makeOrder({
      status: "PREPARING",
      statusHistory: [
        { status: "PAID", at: minutesAgo(40) },
        { status: "PREPARING", at: minutesAgo(20) },
        { status: "READY", at: minutesAgo(15) },
      ],
      updatedAt: minutesAgo(30),
    });
    expect(orderUrgency(order, NOW).stageAgeMs).toBe(20 * MINUTE);
    expect(orderUrgency(order, NOW).level).toBe("overdue");
  });

  it("measures payment queue waiting time from the latest attempt", () => {
    const reviewOrder = makeOrder({
      status: "AWAITING_PAYMENT",
      paymentStatus: "NEEDS_REVIEW",
      latestAttempt: makeAttempt({ createdAt: minutesAgo(7) }),
    });
    const reviewUrgency = paymentUrgency(reviewOrder, NOW);
    expect(reviewUrgency.thresholdMinutes).toBe(
      PAYMENT_REVIEW_THRESHOLD_MINUTES,
    );
    expect(reviewUrgency.waitingMs).toBe(7 * MINUTE);
    expect(reviewUrgency.isOverdue).toBe(true);
    expect(reviewUrgency.level).toBe("overdue");

    const submittedOrder = makeOrder({
      status: "AWAITING_PAYMENT",
      paymentStatus: "SUBMITTED",
      latestAttempt: makeAttempt({ createdAt: minutesAgo(7) }),
    });
    const submittedUrgency = paymentUrgency(submittedOrder, NOW);
    expect(submittedUrgency.thresholdMinutes).toBe(
      PAYMENT_SUBMITTED_THRESHOLD_MINUTES,
    );
    expect(submittedUrgency.level).toBe("watch");

    const failedOrder = makeOrder({
      status: "AWAITING_PAYMENT",
      paymentStatus: "UNPAID",
      createdAt: minutesAgo(20),
      latestAttempt: null,
    });
    expect(paymentUrgency(failedOrder, NOW).thresholdMinutes).toBeNull();
    expect(paymentUrgency(failedOrder, NOW).waitingMs).toBe(20 * MINUTE);
  });

  it("detects Verify.ET failures", () => {
    expect(
      isVerifyFailure(makeOrder({ paymentStatus: "FAILED", latestAttempt: null })),
    ).toBe(true);
    expect(
      isVerifyFailure(
        makeOrder({ paymentStatus: "NEEDS_PROOF", latestAttempt: null }),
      ),
    ).toBe(true);
    expect(
      isVerifyFailure(
        makeOrder({
          paymentStatus: "NEEDS_REVIEW",
          latestAttempt: makeAttempt({ verifyStatus: "NOT_FOUND" }),
        }),
      ),
    ).toBe(true);
    expect(
      isVerifyFailure(
        makeOrder({
          paymentStatus: "NEEDS_REVIEW",
          latestAttempt: makeAttempt({ verifyStatus: "MISMATCH" }),
        }),
      ),
    ).toBe(true);
    expect(
      isVerifyFailure(
        makeOrder({
          paymentStatus: "NEEDS_REVIEW",
          latestAttempt: makeAttempt({ verifyStatus: "VERIFIED" }),
        }),
      ),
    ).toBe(false);
  });
});

describe("attention queue and live sorting", () => {
  it("combines stalled orders, review payments, and Verify failures", () => {
    const stalled = makeOrder({
      id: "stalled",
      orderNumber: "201",
      status: "PAID",
      paidAt: minutesAgo(20),
      statusHistory: [{ status: "PAID", at: minutesAgo(20) }],
      updatedAt: minutesAgo(20),
    });
    const calm = makeOrder({
      id: "calm",
      orderNumber: "202",
      status: "PREPARING",
      statusHistory: [{ status: "PREPARING", at: minutesAgo(2) }],
      updatedAt: minutesAgo(2),
      createdAt: minutesAgo(10),
    });
    const reviewDanger = makeOrder({
      id: "review-danger",
      orderNumber: "301",
      status: "AWAITING_PAYMENT",
      paymentStatus: "NEEDS_REVIEW",
      createdAt: minutesAgo(30),
      latestAttempt: makeAttempt({ createdAt: minutesAgo(12) }),
    });
    const reviewWarning = makeOrder({
      id: "review-warning",
      orderNumber: "302",
      status: "AWAITING_PAYMENT",
      paymentStatus: "NEEDS_REVIEW",
      createdAt: minutesAgo(5),
      latestAttempt: makeAttempt({ createdAt: minutesAgo(2) }),
    });
    const verifyFailure = makeOrder({
      id: "verify-failure",
      orderNumber: "401",
      status: "AWAITING_PAYMENT",
      paymentStatus: "NEEDS_PROOF",
      createdAt: minutesAgo(40),
      latestAttempt: makeAttempt({
        verifyStatus: "MISMATCH",
        createdAt: minutesAgo(25),
      }),
    });
    const plainUnpaid = makeOrder({
      id: "plain-unpaid",
      orderNumber: "402",
      status: "AWAITING_PAYMENT",
      paymentStatus: "UNPAID",
      createdAt: minutesAgo(40),
      latestAttempt: null,
    });

    const queue = buildAttentionQueue(
      [calm, stalled],
      {
        queue: [reviewWarning, reviewDanger],
        awaiting: [verifyFailure, plainUnpaid],
      },
      NOW,
    );

    expect(queue.map((item) => item.id)).toEqual([
      "verify:verify-failure",
      "stalled:stalled",
      "review:review-danger",
      "review:review-warning",
    ]);
    expect(queue[0]).toMatchObject({
      kind: "verify_failure",
      severity: "danger",
      href: "/admin/payments?order=verify-failure",
    });
    expect(queue[1]).toMatchObject({
      kind: "stalled_order",
      severity: "danger",
      href: "/admin/orders?order=stalled",
    });
    expect(queue[2]).toMatchObject({
      kind: "payment_review",
      severity: "danger",
      href: "/admin/payments?order=review-danger",
    });
    expect(queue[3].severity).toBe("warning");
  });

  it("deduplicates Verify failures and ignores non-failures", () => {
    const failing = makeOrder({
      id: "fail",
      status: "AWAITING_PAYMENT",
      paymentStatus: "FAILED",
      latestAttempt: makeAttempt({ verifyStatus: "NOT_FOUND" }),
    });
    const duplicate = { ...failing };
    const queue = buildAttentionQueue([], {
      queue: [],
      awaiting: [failing, duplicate],
    }, NOW);
    expect(queue).toHaveLength(1);
    expect(queue[0].id).toBe("verify:fail");
  });

  it("sorts overdue first, then watch, then newest calm orders", () => {
    const overdueOld = makeOrder({
      id: "overdue-old",
      status: "PREPARING",
      statusHistory: [{ status: "PREPARING", at: minutesAgo(40) }],
      updatedAt: minutesAgo(40),
    });
    const overdueNew = makeOrder({
      id: "overdue-new",
      status: "PREPARING",
      statusHistory: [{ status: "PREPARING", at: minutesAgo(20) }],
      updatedAt: minutesAgo(20),
    });
    const watch = makeOrder({
      id: "watch",
      status: "READY",
      statusHistory: [{ status: "READY", at: minutesAgo(5) }],
      updatedAt: minutesAgo(5),
      createdAt: minutesAgo(9),
    });
    const calmOld = makeOrder({
      id: "calm-old",
      status: "PAID",
      paidAt: minutesAgo(1),
      statusHistory: [{ status: "PAID", at: minutesAgo(1) }],
      updatedAt: minutesAgo(1),
      createdAt: minutesAgo(4),
    });
    const calmNew = makeOrder({
      id: "calm-new",
      status: "PAID",
      paidAt: minutesAgo(0.5),
      statusHistory: [{ status: "PAID", at: minutesAgo(0.5) }],
      updatedAt: minutesAgo(0.5),
      createdAt: minutesAgo(0.5),
    });

    const sorted = sortLiveOrders(
      [calmOld, watch, overdueNew, calmNew, overdueOld],
      NOW,
    );
    expect(sorted.map((order) => order.id)).toEqual([
      "overdue-old",
      "overdue-new",
      "watch",
      "calm-new",
      "calm-old",
    ]);
  });
});

describe("next order transitions", () => {
  it("returns the next fulfilment step with trilingual labels", () => {
    const paid = nextOrderActions({ status: "PAID", orderType: "DINE_IN" });
    expect(paid[0]).toMatchObject({ status: "PREPARING", primary: true });
    expect(paid[0].label).toHaveLength(3);
    for (const value of paid[0].label) expect(value.trim()).not.toBe("");

    expect(
      nextOrderActions({ status: "PREPARING", orderType: "DINE_IN" })[0].status,
    ).toBe("READY");
    expect(
      nextOrderActions({ status: "READY", orderType: "DINE_IN" })[0].status,
    ).toBe("COMPLETED");
    expect(
      nextOrderActions({ status: "READY", orderType: "DELIVERY" })[0].status,
    ).toBe("OUT_FOR_DELIVERY");
    expect(
      nextOrderActions({ status: "OUT_FOR_DELIVERY", orderType: "DELIVERY" })[0]
        .status,
    ).toBe("COMPLETED");
    expect(
      nextOrderActions({ status: "COMPLETED", orderType: "DELIVERY" }),
    ).toEqual([]);
    expect(
      nextOrderActions({ status: "CANCELLED", orderType: "DELIVERY" }),
    ).toEqual([]);
  });
});

describe("admin alert store", () => {
  it("prepends, deduplicates by id, and caps at 30 alerts", () => {
    let alerts: AdminAlert[] = [];
    for (let index = 0; index < 35; index += 1) {
      alerts = appendAdminAlert(
        alerts,
        { type: "ORDER_PAID", title: `Order ${index}`, message: "Paid" },
        `id-${index}`,
        new Date(NOW.getTime() - index * MINUTE).toISOString(),
      );
    }
    expect(alerts).toHaveLength(30);
    expect(alerts[0].id).toBe("id-34");

    const deduped = appendAdminAlert(
      alerts,
      { type: "ORDER_PAID", title: "Updated", message: "Paid again" },
      "id-34",
      NOW.toISOString(),
    );
    expect(deduped).toHaveLength(30);
    expect(deduped.filter((alert) => alert.id === "id-34")).toHaveLength(1);
    expect(deduped[0].title).toBe("Updated");
  });

  it("counts unread alerts relative to the last seen timestamp", () => {
    const alerts: AdminAlert[] = [
      {
        id: "a",
        type: "ORDER_PAID",
        title: "New",
        message: "New paid order",
        createdAt: new Date(NOW.getTime() + MINUTE).toISOString(),
      },
      {
        id: "b",
        type: "ORDER_PAID",
        title: "Old",
        message: "Old paid order",
        createdAt: new Date(NOW.getTime() - MINUTE).toISOString(),
      },
    ];
    expect(countUnreadAlerts(alerts, NOW.getTime())).toBe(1);
    expect(countUnreadAlerts(alerts, 0)).toBe(2);
  });

  it("tracks unread state, subscriptions, and clearing in memory", () => {
    resetAdminAlertsState();
    const listener = vi.fn();
    const unsubscribe = subscribeAdminAlerts(listener);

    const pushed = pushAdminAlert({
      type: "PAYMENT_NEEDS_REVIEW",
      title: "Review needed",
      message: "Check payment",
      href: "/admin/payments?order=order-9",
      createdAt: NOW.toISOString(),
    });
    expect(getAdminAlertsSnapshot().alerts[0].id).toBe(pushed.id);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(
      countUnreadAlerts(
        getAdminAlertsSnapshot().alerts,
        getAdminAlertsSnapshot().lastSeenAt,
      ),
    ).toBe(1);

    markAdminAlertsSeen(NOW.getTime());
    expect(
      countUnreadAlerts(
        getAdminAlertsSnapshot().alerts,
        getAdminAlertsSnapshot().lastSeenAt,
      ),
    ).toBe(0);

    clearAdminAlerts();
    expect(getAdminAlertsSnapshot().alerts).toEqual([]);
    unsubscribe();
    resetAdminAlertsState();
  });
});

describe("admin sound preference", () => {
  it("parses persisted mute values", () => {
    expect(parseMutedPreference("1")).toBe(true);
    expect(parseMutedPreference("true")).toBe(true);
    expect(parseMutedPreference("0")).toBe(false);
    expect(parseMutedPreference(null)).toBe(false);
  });

  it("stores the mute preference and safely no-ops audio outside the browser", () => {
    resetAdminSoundState();
    const listener = vi.fn();
    const unsubscribe = subscribeAdminSound(listener);

    expect(isAdminSoundMuted()).toBe(false);
    expect(getAdminSoundSnapshot()).toBe(false);
    expect(playAdminChime()).toBe(false);

    setAdminSoundMuted(true);
    expect(isAdminSoundMuted()).toBe(true);
    expect(getAdminSoundSnapshot()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(playAdminChime()).toBe(false);
    expect(playAdminChime({ force: true })).toBe(false);

    setAdminSoundMuted(false);
    expect(isAdminSoundMuted()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    resetAdminSoundState();
  });
});

describe("SSE invalidation and deep links", () => {
  it("maps notifications to query prefixes", () => {
    const paidKeys = invalidationKeysForEvent("notification", {
      type: "notification",
      notificationType: "ORDER_PAID",
    }).map((key) => key[0]);
    expect(paidKeys).toEqual(
      expect.arrayContaining([
        "adminNotifications",
        "adminNotificationEvents",
        "adminNotificationStatus",
        "adminOrders",
        "adminOrder",
        "adminPayments",
        "adminDashboard",
        "adminReports",
      ]),
    );

    const systemKeys = invalidationKeysForEvent("notification", {
      type: "notification",
      notificationType: "SYSTEM",
    }).map((key) => key[0]);
    expect(systemKeys).toEqual([
      "adminNotifications",
      "adminNotificationEvents",
      "adminNotificationStatus",
    ]);

    const updatedKeys = invalidationKeysForEvent("order-updated", {
      type: "order-updated",
    }).map((key) => key[0]);
    expect(updatedKeys).toContain("adminOrders");
    expect(updatedKeys).not.toContain("adminNotifications");

    const refundedKeys = invalidationKeysForEvent("order-refunded", {
      type: "order-refunded",
    }).map((key) => key[0]);
    expect(refundedKeys).toEqual(
      expect.arrayContaining(["adminPayments", "adminNotifications"]),
    );

    expect(invalidationKeysForEvent("keepalive", {})).toEqual([]);
  });

  it("classifies notification types and toast tones", () => {
    expect(isOrderOrPaymentNotification("ORDER_PAID")).toBe(true);
    expect(isOrderOrPaymentNotification("PAYMENT_FAILED")).toBe(true);
    expect(isOrderOrPaymentNotification("ORDER_CANCEL_REQUESTED")).toBe(true);
    expect(isOrderOrPaymentNotification("SYSTEM")).toBe(false);
    expect(isPaymentNotification("PAYMENT_NEEDS_REVIEW")).toBe(true);
    expect(isPaymentNotification("ORDER_PAID")).toBe(false);
    expect(sseToastType("ORDER_PAID")).toBe("success");
    expect(sseToastType("ORDER_DELIVERED")).toBe("success");
    expect(sseToastType("PAYMENT_NEEDS_REVIEW")).toBe("warning");
    expect(sseToastType("ORDER_CANCEL_REQUESTED")).toBe("warning");
    expect(sseToastType("ORDER_CANCELLED")).toBe("warning");
    expect(sseToastType("ORDER_PREPARING")).toBe("info");

    const cancelRequestKeys = invalidationKeysForEvent("notification", {
      type: "notification",
      notificationType: "ORDER_CANCEL_REQUESTED",
    }).map((key) => key[0]);
    expect(cancelRequestKeys).toEqual(
      expect.arrayContaining(["adminOrders", "adminOrder", "adminNotifications"]),
    );
    expect(
      adminAlertHref({
        notificationType: "ORDER_CANCEL_REQUESTED",
        data: { orderId: "order-10" },
      }),
    ).toBe("/admin/orders?order=order-10");
  });

  it("extracts order refs and builds deep links", () => {
    expect(
      extractOrderRef({
        notificationType: "ORDER_PAID",
        data: { orderId: "order-7", orderNumber: "700" },
      }),
    ).toEqual({ orderId: "order-7", orderNumber: "700" });

    expect(
      adminAlertHref({
        notificationType: "PAYMENT_NEEDS_REVIEW",
        data: { orderId: "order-8" },
      }),
    ).toBe("/admin/payments?order=order-8");

    expect(
      adminAlertHref({
        notificationType: "ORDER_PAID",
        orderId: "order-9",
      }),
    ).toBe("/admin/orders?order=order-9");

    expect(adminAlertHref({ notificationType: "SYSTEM" })).toBeUndefined();
  });
});

describe("payment review helpers", () => {
  it("summarizes Verify.ET outcomes in plain language codes", () => {
    expect(
      summarizeVerifyResult(
        makeOrder({ paymentStatus: "UNPAID", latestAttempt: null }),
      ).code,
    ).toBe("no_attempt");

    const verified = summarizeVerifyResult(
      makeOrder({
        latestAttempt: makeAttempt({
          verifyStatus: "VERIFIED",
          verifiedAmount: 115,
        }),
      }),
    );
    expect(verified.code).toBe("verified");
    expect(verified.tone).toBe("success");
    expect(verified.amountDiff).toBe(0);

    const underpaid = summarizeVerifyResult(
      makeOrder({
        latestAttempt: makeAttempt({
          verifyStatus: "VERIFIED",
          verifiedAmount: 100,
        }),
      }),
    );
    expect(underpaid.code).toBe("amount_mismatch");
    expect(underpaid.tone).toBe("warning");
    expect(underpaid.amountDiff).toBe(-15);

    const receiver = summarizeVerifyResult(
      makeOrder({
        latestAttempt: makeAttempt({
          verifyStatus: "MISMATCH",
          reason: "Receiver account does not match",
          verifiedAmount: 115,
        }),
      }),
    );
    expect(receiver.code).toBe("receiver_mismatch");

    const settlementReceiver = summarizeVerifyResult(
      makeOrder({
        latestAttempt: makeAttempt({
          verifyStatus: "VERIFIED",
          verifiedAmount: 115,
          settlementMatch: { matched: false, reason: "Different receiver" },
        }),
      }),
    );
    expect(settlementReceiver.code).toBe("receiver_mismatch");

    const notFound = summarizeVerifyResult(
      makeOrder({
        latestAttempt: makeAttempt({
          verifyStatus: "NOT_FOUND",
          reason: "Not found",
        }),
      }),
    );
    expect(notFound.code).toBe("not_found");
    expect(notFound.tone).toBe("danger");

    const providerError = summarizeVerifyResult(
      makeOrder({
        latestAttempt: makeAttempt({ verifyStatus: "ERROR" }),
      }),
    );
    expect(providerError.code).toBe("provider_error");
    expect(providerError.tone).toBe("danger");

    const pending = summarizeVerifyResult(
      makeOrder({
        latestAttempt: makeAttempt({ verifyStatus: "PENDING" }),
      }),
    );
    expect(pending.code).toBe("pending");
    expect(pending.tone).toBe("info");
  });

  it("gates approval on a reviewable attempt and mismatch confirmation", () => {
    expect(
      approvalGuardOf(
        makeOrder({ paymentStatus: "UNPAID", latestAttempt: null }),
      ).code,
    ).toBe("no_attempt");

    expect(
      approvalGuardOf(
        makeOrder({
          paymentStatus: "FAILED",
          latestAttempt: makeAttempt({ reviewDecision: "REJECTED" }),
        }),
      ).code,
    ).toBe("not_reviewable");

    const unverified = approvalGuardOf(
      makeOrder({
        paymentStatus: "NEEDS_REVIEW",
        latestAttempt: makeAttempt({ verifyStatus: "ERROR" }),
      }),
    );
    expect(unverified.code).toBe("confirmation_required");
    expect(unverified.requiresConfirmation).toBe(true);

    const mismatched = approvalGuardOf(
      makeOrder({
        paymentStatus: "NEEDS_REVIEW",
        latestAttempt: makeAttempt({
          verifyStatus: "VERIFIED",
          verifiedAmount: 100,
        }),
      }),
    );
    expect(mismatched.code).toBe("confirmation_required");

    const verified = approvalGuardOf(
      makeOrder({
        paymentStatus: "NEEDS_REVIEW",
        latestAttempt: makeAttempt({
          verifyStatus: "VERIFIED",
          verifiedAmount: 115,
        }),
      }),
    );
    expect(verified).toMatchObject({
      code: null,
      requiresConfirmation: false,
    });
  });

  it("builds decision audits for approved, rejected, refunded, and cash", () => {
    const approved = buildDecisionAudit(
      makeOrder({
        paymentStatus: "PAID",
        reviewedByName: "Hanna",
        reviewedAt: NOW.toISOString(),
        reviewNote: "Matched on statement",
        statusHistory: [
          { status: "PAID", at: minutesAgo(10), note: "Payment approved" },
        ],
        latestAttempt: makeAttempt({
          reviewDecision: "APPROVED",
          reviewedByName: "Other",
        }),
      }),
    );
    expect(approved).toMatchObject({
      decision: "approved",
      decidedBy: "Hanna",
      decidedAt: NOW.toISOString(),
      note: "Matched on statement",
      cashRecorded: false,
    });

    const rejected = buildDecisionAudit(
      makeOrder({
        paymentStatus: "FAILED",
        latestAttempt: makeAttempt({
          reviewDecision: "REJECTED",
          reviewedByName: "Dawit",
          reviewedAt: NOW.toISOString(),
          reviewNote: "Reference not found",
        }),
      }),
    );
    expect(rejected).toMatchObject({
      decision: "rejected",
      decidedBy: "Dawit",
      note: "Reference not found",
    });

    const rejectedFromHistory = buildDecisionAudit(
      makeOrder({
        status: "AWAITING_PAYMENT",
        paymentStatus: "FAILED",
        reviewedByName: "Café Owner",
        reviewedAt: NOW.toISOString(),
        statusHistory: [
          { status: "AWAITING_PAYMENT", at: minutesAgo(5), note: "Payment reference submitted" },
          { status: "AWAITING_PAYMENT", at: minutesAgo(1), note: "Payment rejected" },
        ],
        latestAttempt: null,
      }),
    );
    expect(rejectedFromHistory).toMatchObject({
      decision: "rejected",
      decidedBy: "Café Owner",
      note: "Payment rejected",
    });

    const rejectedOrder = makeOrder({
      status: "AWAITING_PAYMENT",
      paymentStatus: "FAILED",
      statusHistory: [
        { status: "AWAITING_PAYMENT", at: minutesAgo(1), note: "Payment rejected" },
      ],
      latestAttempt: null,
    });
    expect(isPaymentRejected(rejectedOrder)).toBe(true);

    const verifyFailed = makeOrder({
      status: "AWAITING_PAYMENT",
      paymentStatus: "FAILED",
      statusHistory: [
        {
          status: "AWAITING_PAYMENT",
          at: minutesAgo(1),
          note: "Payment verification failed: not found",
        },
      ],
      latestAttempt: makeAttempt({ verifyStatus: "NOT_FOUND" }),
    });
    expect(isPaymentRejected(verifyFailed)).toBe(false);

    const needsProof = makeOrder({
      status: "AWAITING_PAYMENT",
      paymentStatus: "NEEDS_PROOF",
      latestAttempt: makeAttempt({ reviewDecision: "REJECTED" }),
    });
    expect(buildDecisionAudit(needsProof).decision).toBe("none");
    expect(isPaymentRejected(needsProof)).toBe(false);

    const refunded = buildDecisionAudit(
      makeOrder({
        paymentStatus: "REFUNDED",
        refundNote: "Returned in cash",
        refundedAt: NOW.toISOString(),
        paymentMethod: "TELEBIRR",
      }),
    );
    expect(refunded.decision).toBe("refunded");
    expect(refunded.cashRecorded).toBe(false);
    expect(refunded.note).toBe("Returned in cash");

    const cash = buildDecisionAudit(
      makeOrder({
        paymentStatus: "PAID",
        paymentMethod: "CASH",
        reviewNote: "Cash payment recorded",
      }),
    );
    expect(cash.decision).toBe("cash");
    expect(cash.cashRecorded).toBe(true);

    const none = buildDecisionAudit(
      makeOrder({ paymentStatus: "UNPAID", latestAttempt: null }),
    );
    expect(none.decision).toBe("none");
  });

  it("picks the default expected account and sorts payment queue by urgency", () => {
    const accounts = [
      {
        provider: "CBE" as const,
        accountName: "Main",
        accountNumber: "1000",
      },
      {
        provider: "TELEBIRR" as const,
        accountName: "Default",
        accountNumber: "0911",
        isDefault: true,
      },
    ];
    expect(pickExpectedAccount(accounts)?.accountNumber).toBe("0911");
    expect(pickExpectedAccount([accounts[0]])?.accountNumber).toBe("1000");
    expect(pickExpectedAccount([])).toBeNull();
    expect(pickExpectedAccount(undefined)).toBeNull();

    const overdue = makeOrder({
      id: "overdue",
      paymentStatus: "NEEDS_REVIEW",
      createdAt: minutesAgo(40),
      latestAttempt: makeAttempt({ createdAt: minutesAgo(20) }),
    });
    const overdueNewer = makeOrder({
      id: "overdue-2",
      paymentStatus: "NEEDS_REVIEW",
      createdAt: minutesAgo(30),
      latestAttempt: makeAttempt({ createdAt: minutesAgo(10) }),
    });
    const watch = makeOrder({
      id: "watch",
      paymentStatus: "NEEDS_REVIEW",
      createdAt: minutesAgo(10),
      latestAttempt: makeAttempt({ createdAt: minutesAgo(4) }),
    });
    const calm = makeOrder({
      id: "calm",
      paymentStatus: "NEEDS_REVIEW",
      createdAt: minutesAgo(4),
      latestAttempt: makeAttempt({ createdAt: minutesAgo(1) }),
    });

    const sorted = sortPaymentQueue(
      [calm, watch, overdueNewer, overdue],
      NOW,
    );
    expect(sorted.map((order) => order.id)).toEqual([
      "overdue",
      "overdue-2",
      "watch",
      "calm",
    ]);
  });

  it("prefers latestAttempt and exposes the latest evidence", () => {
    const older = makeAttempt({ id: "older", createdAt: minutesAgo(10) });
    const newer = makeAttempt({ id: "newer", createdAt: minutesAgo(2) });
    expect(
      latestAttemptOf({ latestAttempt: newer, paymentAttempts: [older, newer] })
        ?.id,
    ).toBe("newer");
    expect(
      latestAttemptOf({ latestAttempt: null, paymentAttempts: [older, newer] })
        ?.id,
    ).toBe("older");
    expect(
      latestAttemptOf({ latestAttempt: null, paymentAttempts: [] }),
    ).toBeNull();
  });
});

describe("admin password change validation", () => {
  it("mirrors backend length and confirmation rules", () => {
    expect(MIN_PASSWORD_LENGTH).toBe(6);
    expect(
      validatePasswordChange({
        currentPassword: "oldpass",
        newPassword: "newpass",
        confirmPassword: "newpass",
      }),
    ).toEqual({});
  });

  it("requires all fields and reports the first invalid field in order", () => {
    const errors = validatePasswordChange({
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    });
    expect(errors).toEqual({
      currentPassword: "required",
      newPassword: "required",
      confirmPassword: "required",
    });
    expect(firstPasswordChangeErrorField(errors)).toBe("currentPassword");
  });

  it("rejects short, unchanged and mismatched passwords", () => {
    const tooShort = validatePasswordChange({
      currentPassword: "oldpass",
      newPassword: "short",
      confirmPassword: "short",
    });
    expect(tooShort.newPassword).toBe("tooShort");

    const same = validatePasswordChange({
      currentPassword: "samepass",
      newPassword: "samepass",
      confirmPassword: "samepass",
    });
    expect(same.newPassword).toBe("sameAsCurrent");

    const mismatch = validatePasswordChange({
      currentPassword: "oldpass",
      newPassword: "newpass1",
      confirmPassword: "newpass2",
    });
    expect(mismatch).toEqual({ confirmPassword: "mismatch" });
    expect(firstPasswordChangeErrorField(mismatch)).toBe("confirmPassword");
    expect(firstPasswordChangeErrorField({})).toBeNull();
  });
});

describe("localized order item display", () => {
  const option: SelectedOrderOption = {
    groupId: "g1",
    groupName: "Size",
    optionId: "o1",
    optionName: "Large",
    optionNameAm: "ትልቅ",
    optionNameOm: "Guddaa",
    priceDelta: 20,
  };

  it("localizes item names and selected options", () => {
    const t = (en: string, am?: string, om?: string) => om || am || en;
    expect(itemOptionName(option, t)).toBe("Guddaa");
    expect(itemOptionName({ ...option, optionNameOm: undefined }, t)).toBe(
      "Large",
    );
    expect(
      itemOptionSummary({ selectedOptions: [option] }, (en) => en),
    ).toBe("Large");
    expect(
      itemOptionSummary({ selectedOptions: [] }, (en) => en),
    ).toBe("");
    expect(
      itemDisplayName(
        { name: "Coffee", nameAm: "ቡና", nameOm: "Buna" },
        t,
      ),
    ).toBe("Buna");
  });
});
