export interface DateRangeBounds {
  start: Date;
  end: Date;
}

export interface ReportSummaryValues {
  orderCount: number;
  revenue: number;
  vat: number;
  deliveryFees: number;
  avgOrder: number;
  from: string;
  to: string;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Immediately preceding period with the same duration as `range`. */
export const previousPeriodRange = (range: DateRangeBounds): DateRangeBounds => {
  const duration = Math.max(0, range.end.getTime() - range.start.getTime());
  return {
    start: new Date(range.start.getTime() - duration),
    end: new Date(range.start.getTime()),
  };
};

/** Pure summary builder shared by reports and the compare period. */
export const summarizeOrders = (
  orders: any[],
  range: DateRangeBounds
): ReportSummaryValues => {
  const revenue = round2(orders.reduce((sum, order) => sum + (order.total || 0), 0));
  const orderCount = orders.length;
  return {
    orderCount,
    revenue,
    vat: round2(orders.reduce((sum, order) => sum + (order.vat || 0), 0)),
    deliveryFees: round2(
      orders.reduce((sum, order) => sum + (order.deliveryFee || 0), 0)
    ),
    avgOrder: orderCount ? round2(revenue / orderCount) : 0,
    from: range.start.toISOString(),
    to: new Date(range.end.getTime() - 1).toISOString(),
  };
};
