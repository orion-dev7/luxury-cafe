import { getZonedParts } from '../utils/time';

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface ReportHourRow {
  hour: number;
  orders: number;
  revenue: number;
}

export interface ReportItemRow {
  name: string;
  nameAm?: string;
  nameOm?: string;
  quantity: number;
  revenue: number;
}

export interface ReportRefundSummary {
  count: number;
  amount: number;
}

/** Orders and revenue grouped by local wall-clock hour in the branch timezone. */
export const buildHourlyBreakdown = (
  orders: any[],
  timeZone: string
): ReportHourRow[] => {
  const hours = new Map<number, ReportHourRow>();
  for (const order of orders) {
    const hour = getZonedParts(new Date(order.createdAt), timeZone).hour;
    const entry = hours.get(hour) || { hour, orders: 0, revenue: 0 };
    entry.orders += 1;
    entry.revenue = round2(entry.revenue + (order.total || 0));
    hours.set(hour, entry);
  }
  return [...hours.values()].sort((a, b) => a.hour - b.hour);
};

/**
 * Aggregate sold line items and rank the best sellers by quantity (revenue
 * breaks ties), capped to `limit` rows for the report payload.
 */
export const buildTopItems = (
  items: any[],
  limit: number = 10
): ReportItemRow[] => {
  const itemMap = new Map<string, ReportItemRow>();
  for (const item of items) {
    const key = item.foodId ? String(item.foodId) : item.name;
    const entry = itemMap.get(key) || {
      name: item.name,
      nameAm: item.nameAm,
      nameOm: item.nameOm,
      quantity: 0,
      revenue: 0,
    };
    if (!entry.nameAm && item.nameAm) entry.nameAm = item.nameAm;
    if (!entry.nameOm && item.nameOm) entry.nameOm = item.nameOm;
    entry.quantity += item.quantity || 0;
    entry.revenue = round2(entry.revenue + (item.subtotal || 0));
    itemMap.set(key, entry);
  }
  return [...itemMap.values()]
    .sort((a, b) => {
      if (b.quantity !== a.quantity) return b.quantity - a.quantity;
      if (b.revenue !== a.revenue) return b.revenue - a.revenue;
      return a.name.localeCompare(b.name);
    })
    .slice(0, limit);
};

/** Refunded orders are excluded from paid revenue; report them separately. */
export const summarizeRefunds = (refundedOrders: any[]): ReportRefundSummary => ({
  count: refundedOrders.length,
  amount: round2(
    refundedOrders.reduce(
      (sum, order) => sum + (order.refundedAmount ?? order.total ?? 0),
      0
    )
  ),
});
