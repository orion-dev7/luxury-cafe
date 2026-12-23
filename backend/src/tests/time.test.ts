import {
  getLocalDateRange,
  getLocalDayBounds,
  getLocalDayStart,
  getZonedParts,
  isValidDateKey,
  localDateKey,
  shiftDateKey,
} from '../utils/time';

const TZ = 'Africa/Addis_Ababa'; // UTC+3, no DST

describe('timezone-aware day helpers', () => {
  it('reports wall-clock parts and date keys in the local timezone', () => {
    const beforeMidnight = new Date('2026-01-01T20:59:59.000Z'); // 23:59:59 EAT
    expect(getZonedParts(beforeMidnight, TZ)).toMatchObject({
      year: 2026,
      month: 1,
      day: 1,
      hour: 23,
      minute: 59,
      second: 59,
    });
    expect(localDateKey(beforeMidnight, TZ)).toBe('2026-01-01');

    const afterMidnight = new Date('2026-01-01T21:00:00.000Z'); // 00:00 EAT next day
    expect(localDateKey(afterMidnight, TZ)).toBe('2026-01-02');
  });

  it('computes local day bounds as UTC instants', () => {
    const bounds = getLocalDayBounds(new Date('2026-01-01T20:00:00.000Z'), TZ);
    expect(bounds.dateKey).toBe('2026-01-01');
    expect(bounds.start.toISOString()).toBe('2025-12-31T21:00:00.000Z');
    expect(bounds.end.toISOString()).toBe('2026-01-01T21:00:00.000Z');
  });

  it('resolves explicit and default date ranges in local time', () => {
    const range = getLocalDateRange('2026-01-01', '2026-01-02', {
      timeZone: TZ,
      now: new Date('2026-01-10T12:00:00.000Z'),
    });
    expect(range.start.toISOString()).toBe('2025-12-31T21:00:00.000Z');
    expect(range.end.toISOString()).toBe('2026-01-02T21:00:00.000Z');
    expect(range.fromKey).toBe('2026-01-01');
    expect(range.toKey).toBe('2026-01-02');

    const defaulted = getLocalDateRange(undefined, undefined, {
      timeZone: TZ,
      now: new Date('2026-01-10T07:00:00.000Z'), // 10:00 EAT
    });
    expect(defaulted.toKey).toBe('2026-01-10');
    expect(defaulted.fromKey).toBe('2026-01-04');
    expect(defaulted.start.toISOString()).toBe('2026-01-03T21:00:00.000Z');
    expect(defaulted.end.toISOString()).toBe('2026-01-10T21:00:00.000Z');
  });

  it('rejects invalid dates and inverted ranges', () => {
    expect(isValidDateKey('2026-02-29')).toBe(false);
    expect(isValidDateKey('2026-13-01')).toBe(false);
    expect(isValidDateKey('2026-1-1')).toBe(false);
    expect(isValidDateKey('2024-02-29')).toBe(true);

    expect(() => getLocalDayStart('not-a-date', TZ)).toThrow(RangeError);
    expect(() => shiftDateKey('2026-01-01', 1)).not.toThrow();
    expect(shiftDateKey('2025-12-31', 1)).toBe('2026-01-01');
    expect(() =>
      getLocalDateRange('2026-01-10', '2026-01-01', { timeZone: TZ })
    ).toThrow(RangeError);
    expect(() => getLocalDateRange('2026-01-01', 'bad', { timeZone: TZ })).toThrow(
      RangeError
    );
  });
});
