import { env } from '../config/env';

export interface ZonedParts {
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

/** Offset (ms) of the timezone at the given instant: local wall clock - UTC. */
export const getZonedOffsetMs = (date: Date, timeZone: string): number => {
  const p = getZonedParts(date, timeZone);
  const localAsUtc = Date.UTC(
    p.year,
    p.month - 1,
    p.day,
    p.hour,
    p.minute,
    p.second
  );
  return localAsUtc - date.getTime();
};

/** Next instant (>= now) at which the local clock reaches `hour:00`. */
export const computeNextDailyRunAt = (
  now: Date,
  hour: number = 21,
  timeZone: string = env.ORDER_TIMEZONE
): Date => {
  const p = getZonedParts(now, timeZone);
  const offset = getZonedOffsetMs(now, timeZone);
  let candidate = Date.UTC(p.year, p.month - 1, p.day, hour, 0, 0) - offset;
  if (candidate <= now.getTime()) {
    candidate =
      Date.UTC(p.year, p.month - 1, p.day + 1, hour, 0, 0) - offset;
  }
  return new Date(candidate);
};

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real calendar date in YYYY-MM-DD form. */
export const isValidDateKey = (value: unknown): value is string => {
  if (typeof value !== 'string') return false;
  const match = DATE_KEY_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

const pad2 = (value: number) => String(value).padStart(2, '0');

/** Local calendar date key (YYYY-MM-DD) of an instant in a timezone. */
export const localDateKey = (
  date: Date,
  timeZone: string = env.ORDER_TIMEZONE
): string => {
  const p = getZonedParts(date, timeZone);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
};

/** Shift a YYYY-MM-DD calendar date by whole days. */
export const shiftDateKey = (dateKey: string, days: number): string => {
  if (!isValidDateKey(dateKey)) {
    throw new RangeError(`Invalid date key: ${dateKey}`);
  }
  const [year, month, day] = dateKey.split('-').map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(
    shifted.getUTCDate()
  )}`;
};

/** UTC instant of local midnight for a YYYY-MM-DD date key in a timezone. */
export const getLocalDayStart = (
  dateKey: string,
  timeZone: string = env.ORDER_TIMEZONE
): Date => {
  if (!isValidDateKey(dateKey)) {
    throw new RangeError(`Invalid date key: ${dateKey}`);
  }
  const [year, month, day] = dateKey.split('-').map(Number);
  const utcMidnight = Date.UTC(year, month - 1, day);
  // Use a nearby instant to estimate the offset, then refine once at the
  // candidate midnight so DST transitions still resolve correctly.
  const initialOffset = getZonedOffsetMs(
    new Date(Date.UTC(year, month - 1, day, 12, 0, 0)),
    timeZone
  );
  let start = utcMidnight - initialOffset;
  const refinedOffset = getZonedOffsetMs(new Date(start), timeZone);
  start = utcMidnight - refinedOffset;
  return new Date(start);
};

export interface LocalDayBounds {
  start: Date;
  end: Date;
  dateKey: string;
}

/** Local calendar day bounds [start, end) as UTC instants. */
export const getLocalDayBounds = (
  now: Date = new Date(),
  timeZone: string = env.ORDER_TIMEZONE
): LocalDayBounds => {
  const dateKey = localDateKey(now, timeZone);
  return {
    start: getLocalDayStart(dateKey, timeZone),
    end: getLocalDayStart(shiftDateKey(dateKey, 1), timeZone),
    dateKey,
  };
};

export interface LocalDateRange {
  /** Inclusive start instant. */
  start: Date;
  /** Exclusive end instant. */
  end: Date;
  fromKey: string;
  toKey: string;
}

/**
 * Resolve optional YYYY-MM-DD from/to query keys into timezone-aware local day
 * bounds. Defaults to the last 7 local days ending at `to` (or today).
 */
export const getLocalDateRange = (
  fromKey?: string,
  toKey?: string,
  options: { now?: Date; timeZone?: string } = {}
): LocalDateRange => {
  const timeZone = options.timeZone ?? env.ORDER_TIMEZONE;
  const now = options.now ?? new Date();

  const resolvedTo = toKey ? toKey : localDateKey(now, timeZone);
  if (!isValidDateKey(resolvedTo)) {
    throw new RangeError('Invalid "to" date — expected YYYY-MM-DD');
  }
  const resolvedFrom = fromKey ? fromKey : shiftDateKey(resolvedTo, -6);
  if (!isValidDateKey(resolvedFrom)) {
    throw new RangeError('Invalid "from" date — expected YYYY-MM-DD');
  }
  if (resolvedFrom > resolvedTo) {
    throw new RangeError('The start date must be on or before the end date');
  }

  return {
    start: getLocalDayStart(resolvedFrom, timeZone),
    end: getLocalDayStart(shiftDateKey(resolvedTo, 1), timeZone),
    fromKey: resolvedFrom,
    toKey: resolvedTo,
  };
};
