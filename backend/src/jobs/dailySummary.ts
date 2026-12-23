import Branch from '../models/Branch';
import Order, { PaymentStatus } from '../models/Order';
import { NotificationType } from '../models/Notification';
import { env } from '../config/env';
import { createNotification } from '../utils/notification';

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/** Wall-clock parts of an instant in a given IANA timezone. */
export const getZonedParts = (date: Date, timeZone: string): ZonedParts => {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts: Record<string, number> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
  };
};

const offsetAt = (date: Date, timeZone: string): number => {
  const p = getZonedParts(date, timeZone);
  const localAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return localAsUtc - date.getTime();
};

/** Next instant (>= now) at which the local clock reaches `hour:00`. */
export const computeNextDailyRunAt = (
  now: Date,
  hour: number = 21,
  timeZone: string = env.ORDER_TIMEZONE
): Date => {
  const p = getZonedParts(now, timeZone);
  const offset = offsetAt(now, timeZone);
  let candidate =
    Date.UTC(p.year, p.month - 1, p.day, hour, 0, 0) - offset;
  if (candidate <= now.getTime()) {
    candidate =
      Date.UTC(p.year, p.month - 1, p.day + 1, hour, 0, 0) - offset;
  }
  return new Date(candidate);
};

/** Local calendar day bounds [start, end) as UTC instants. */
export const getLocalDayBounds = (
  now: Date,
  timeZone: string = env.ORDER_TIMEZONE
): { start: Date; end: Date; dateKey: string } => {
  const p = getZonedParts(now, timeZone);
  const offset = offsetAt(now, timeZone);
  const startMs = Date.UTC(p.year, p.month - 1, p.day, 0, 0, 0) - offset;
  const dateKey = `${p.year}-${String(p.month).padStart(2, '0')}-${String(
    p.day
  ).padStart(2, '0')}`;
  return {
    start: new Date(startMs),
    end: new Date(startMs + 24 * 60 * 60 * 1000),
    dateKey,
  };
};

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
