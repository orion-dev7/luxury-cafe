import type {
  Food,
  OrderStatus,
  OrderType,
  PublicOrder,
} from "@/types";
import { buildSelectedOptions, computeUnitPrice } from "@/lib/cart";
import {
  defaultOptionSelection,
  getActiveOptionGroups,
  isFoodSoldOut,
  validateOptionSelection,
} from "@/lib/menu";

/* ─── Adaptive polling ──────────────────────────────────────────────────── */

export const POLL_FAST_MS = 3_000;
export const POLL_MID_MS = 8_000;
export const POLL_SLOW_MS = 20_000;

export function getPollingIntervalMs(
  order: Pick<PublicOrder, "status" | "paymentStatus">,
): number {
  // Completed / closed orders barely change; keep a slow safety refresh.
  if (
    order.status === "COMPLETED" ||
    order.status === "CANCELLED" ||
    order.status === "EXPIRED"
  ) {
    return POLL_SLOW_MS;
  }

  // Payment is still in flight (or was just confirmed and the kitchen is about
  // to start): poll quickly so verification and the first kitchen update land.
  if (
    order.status === "AWAITING_PAYMENT" ||
    order.paymentStatus !== "PAID" ||
    order.status === "PAID"
  ) {
    return POLL_FAST_MS;
  }

  // Mid-order: preparing, ready, or with the rider.
  if (
    order.status === "PREPARING" ||
    order.status === "READY" ||
    order.status === "OUT_FOR_DELIVERY"
  ) {
    return POLL_MID_MS;
  }

  return POLL_SLOW_MS;
}

/* ─── Fulfilment timeline ───────────────────────────────────────────────── */

export const STANDARD_TRACKING_STEPS: readonly OrderStatus[] = [
  "PAID",
  "PREPARING",
  "READY",
  "COMPLETED",
];

export const DELIVERY_TRACKING_STEPS: readonly OrderStatus[] = [
  "PAID",
  "PREPARING",
  "READY",
  "OUT_FOR_DELIVERY",
  "COMPLETED",
];

export function getTrackingStatusSteps(
  orderType: OrderType,
): readonly OrderStatus[] {
  return orderType === "DELIVERY"
    ? DELIVERY_TRACKING_STEPS
    : STANDARD_TRACKING_STEPS;
}

export type TimelineState = "complete" | "current" | "upcoming";

export interface TrackingTimelineStep {
  status: OrderStatus;
  state: TimelineState;
  at?: string;
  note?: string;
}

type TimelineOrder = Pick<
  PublicOrder,
  "orderType" | "status" | "statusHistory" | "createdAt"
> &
  Partial<
    Pick<
      PublicOrder,
      "paidAt" | "updatedAt" | "cancelledAt" | "refundedAt"
    >
  >;

/**
 * Build the paid → completed timeline using statusHistory plus the fallback
 * timestamps on the public order payload. Only completed/current steps carry
 * timestamps, so future stages never look already done.
 */
export function buildTrackingTimeline(
  order: TimelineOrder,
): TrackingTimelineStep[] {
  const steps = getTrackingStatusSteps(order.orderType);
  const currentIndex = steps.indexOf(order.status);
  const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];

  const fallbackTimestamp = (status: OrderStatus): string | undefined => {
    if (status === "PAID") return order.paidAt;
    if (status === "COMPLETED" && order.status === "COMPLETED") {
      return order.updatedAt ?? order.paidAt;
    }
    return undefined;
  };

  return steps.map((status, index) => {
    const events = history.filter((entry) => entry.status === status);
    const event = events.length ? events[events.length - 1] : undefined;
    let state: TimelineState = "upcoming";
    if (currentIndex >= 0) {
      if (index < currentIndex) state = "complete";
      else if (index === currentIndex) state = "current";
    }
    const at =
      state === "upcoming"
        ? undefined
        : event?.at ?? fallbackTimestamp(status);
    return {
      status,
      state,
      ...(at ? { at } : {}),
      ...(state !== "upcoming" && event?.note ? { note: event.note } : {}),
    };
  });
}

/* ─── Order again planning ──────────────────────────────────────────────── */

export interface ReorderLine {
  food: Food;
  quantity: number;
  selectedOptionIds: string[];
  notes?: string;
}

export type ReorderWarning =
  | {
      kind: "skipped_unavailable";
      name: string;
      nameAm?: string;
      nameOm?: string;
    }
  | {
      kind: "skipped_options";
      name: string;
      nameAm?: string;
      nameOm?: string;
    }
  | {
      kind: "options_changed";
      name: string;
      nameAm?: string;
      nameOm?: string;
    }
  | {
      kind: "price_changed";
      name: string;
      nameAm?: string;
      nameOm?: string;
      previousUnitPrice: number;
      currentUnitPrice: number;
    };

export interface ReorderPlan {
  lines: ReorderLine[];
  warnings: ReorderWarning[];
  removedCount: number;
  totalQuantity: number;
}

const normalizeName = (value: string | undefined | null) =>
  String(value ?? "")
    .trim()
    .toLowerCase();

/**
 * Match a past order against the live menu and prefill only what can still be
 * ordered. Unavailable items are skipped, changed options fall back to the
 * closest valid selection (or are skipped), and price changes are surfaced.
 */
export function planReorder(
  order: Pick<PublicOrder, "items">,
  foods: readonly Food[],
): ReorderPlan {
  const byId = new Map(foods.map((food) => [food.id, food]));
  const byName = new Map<string, Food>();
  for (const food of foods) {
    for (const name of [food.name, food.nameAm, food.nameOm]) {
      const key = normalizeName(name);
      if (key && !byName.has(key)) byName.set(key, food);
    }
  }

  const lines: ReorderLine[] = [];
  const warnings: ReorderWarning[] = [];
  let removedCount = 0;

  for (const item of order.items) {
    const current =
      (item.foodId ? byId.get(item.foodId) : undefined) ??
      byName.get(normalizeName(item.name));
    const identity = {
      name: current?.name ?? item.name,
      nameAm: current?.nameAm ?? item.nameAm,
      nameOm: current?.nameOm ?? item.nameOm,
    };

    if (!current || isFoodSoldOut(current)) {
      warnings.push({ kind: "skipped_unavailable", ...identity });
      removedCount += 1;
      continue;
    }

    const requestedIds = (item.selectedOptions ?? []).map(
      (option) => option.optionId,
    );
    const activeOptions = new Map(
      getActiveOptionGroups(current).flatMap((group) =>
        group.options.map((option) => [option.id, option] as const),
      ),
    );
    const validIds = Array.from(new Set(requestedIds)).filter((id) => {
      const option = activeOptions.get(id);
      return Boolean(option) && option?.isAvailable !== false;
    });
    let finalIds = validIds;
    let optionsChanged = validIds.length !== requestedIds.length;
    let validation = validateOptionSelection(current, finalIds);

    if (!validation.valid) {
      const defaults = defaultOptionSelection(current);
      const fallback = validateOptionSelection(current, defaults);
      if (fallback.valid) {
        finalIds = defaults;
        validation = fallback;
        optionsChanged = true;
      } else {
        warnings.push({ kind: "skipped_options", ...identity });
        removedCount += 1;
        continue;
      }
    }

    if (optionsChanged) {
      warnings.push({ kind: "options_changed", ...identity });
    }

    const currentUnitPrice = computeUnitPrice(
      current.price,
      buildSelectedOptions(current, finalIds),
    );
    if (Math.abs(currentUnitPrice - Number(item.unitPrice)) > 0.009) {
      warnings.push({
        kind: "price_changed",
        ...identity,
        previousUnitPrice: Number(item.unitPrice) || 0,
        currentUnitPrice,
      });
    }

    lines.push({
      food: current,
      quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
      selectedOptionIds: finalIds,
      notes: item.notes,
    });
  }

  return {
    lines,
    warnings,
    removedCount,
    totalQuantity: lines.reduce((sum, line) => sum + line.quantity, 0),
  };
}
