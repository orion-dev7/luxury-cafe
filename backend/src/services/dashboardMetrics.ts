import { env } from '../config/env';
import { getLocalDayBounds, getLocalDayStart, shiftDateKey } from '../utils/time';

export interface DashboardMetricValues {
  revenue: number;
  orderCount: number;
  avgOrder: number;
  needsReview: number;
}

export interface DashboardComparison {
  label: 'yesterday';
  dateKey: string;
  previous: DashboardMetricValues;
  delta: {
    revenuePct: number | null;
    orderCountPct: number | null;
    avgOrderPct: number | null;
  };
}

const round1 = (value: number) => Math.round(value * 10) / 10;

/** Percent change vs. the previous period; null means "no baseline yet". */
export const percentChange = (current: number, previous: number): number | null => {
  const cur = Number.isFinite(current) ? current : 0;
  const prev = Number.isFinite(previous) ? previous : 0;
  if (prev === 0) return cur === 0 ? 0 : null;
  return round1(((cur - prev) / prev) * 100);
};

/** Bounds of the local calendar day before `now`. */
export const previousDayBounds = (
  now: Date = new Date(),
  timeZone: string = env.ORDER_TIMEZONE
) => {
  const today = getLocalDayBounds(now, timeZone);
  const dateKey = shiftDateKey(today.dateKey, -1);
  return {
    dateKey,
    start: getLocalDayStart(dateKey, timeZone),
    end: today.start,
  };
};

/** Pure comparison block attached to the dashboard payload. */
export const buildDashboardComparison = (
  today: DashboardMetricValues,
  previous: DashboardMetricValues,
  dateKey: string
): DashboardComparison => ({
  label: 'yesterday',
  dateKey,
  previous,
  delta: {
    revenuePct: percentChange(today.revenue, previous.revenue),
    orderCountPct: percentChange(today.orderCount, previous.orderCount),
    avgOrderPct: percentChange(today.avgOrder, previous.avgOrder),
  },
});
