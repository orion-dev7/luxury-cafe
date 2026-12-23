import Branch from '../models/Branch';
import Order, { PaymentStatus } from '../models/Order';
import { NotificationType } from '../models/Notification';
import { env } from '../config/env';
import { createNotification } from '../utils/notification';
import {
  computeNextDailyRunAt,
  getLocalDayBounds,
  getZonedParts,
} from '../utils/time';

export { computeNextDailyRunAt, getLocalDayBounds, getZonedParts };

export interface DailySummaryResult {
  branchId: string;
  orders: number;
  revenue: number;
  needsReview: number;
  dateKey: string;
}

/**
 * Build and enqueue the 21:00 daily summary for every active branch. Sends to
 * the owner Telegram channel (see channel matrix) and is deduped per branch/day.
 */
export const sendDailySummaries = async (
  now: Date = new Date()
): Promise<DailySummaryResult[]> => {
  const branches = await Branch.find({ isActive: true }).select('_id name').lean();
  const { start, end, dateKey } = getLocalDayBounds(now, env.ORDER_TIMEZONE);
  const results: DailySummaryResult[] = [];

  for (const branch of branches as any[]) {
    const [stats] = await Order.aggregate([
      {
        $match: {
          branchId: branch._id,
          paymentStatus: PaymentStatus.PAID,
          paidAt: { $gte: start, $lt: end },
        },
      },
      {
        $group: {
          _id: null,
          orders: { $sum: 1 },
          revenue: { $sum: '$total' },
        },
      },
    ]);
    const orders = Number(stats?.orders || 0);
    const revenue = Math.round(Number(stats?.revenue || 0) * 100) / 100;
    const needsReview = await Order.countDocuments({
      branchId: branch._id,
      paymentStatus: PaymentStatus.NEEDS_REVIEW,
    });

    const message = `${orders} paid order${orders === 1 ? '' : 's'} · ${revenue.toFixed(
      2
    )} ETB${needsReview > 0 ? ` · ${needsReview} payment(s) need review` : ''}`;

    await createNotification({
      branchId: branch._id,
      type: NotificationType.DAILY_SUMMARY,
      title: `${branch.name} daily summary`,
      message,
      data: {
        branchId: String(branch._id),
        branchName: branch.name,
        summaryDate: dateKey,
        orders,
        revenue,
        needsReview,
      },
      dedupeKey: `DAILY_SUMMARY:${String(branch._id)}:${dateKey}`,
    });

    results.push({
      branchId: String(branch._id),
      orders,
      revenue,
      needsReview,
      dateKey,
    });
  }

  return results;
};

let timer: NodeJS.Timeout | null = null;

const scheduleNext = (hour: number, timeZone: string) => {
  const delay = Math.max(1_000, computeNextDailyRunAt(new Date(), hour, timeZone).getTime() - Date.now());
  timer = setTimeout(async () => {
    try {
      await sendDailySummaries(new Date());
    } catch (error) {
      console.error('[jobs/dailySummary] Run failed:', error);
    } finally {
      scheduleNext(hour, timeZone);
    }
  }, delay);
  timer.unref?.();
};

/** Schedule the daily owner summary (default 21:00 Africa/Addis_Ababa). */
export const startDailySummaryJob = (
  hour: number = 21,
  timeZone: string = env.ORDER_TIMEZONE
): void => {
  if (timer) return;
  scheduleNext(hour, timeZone);
};

export const stopDailySummaryJob = (): void => {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
};
