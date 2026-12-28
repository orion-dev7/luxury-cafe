import {
  buildHourlyBreakdown,
  buildTopItems,
  summarizeRefunds,
} from '../services/reportMetrics';
import {
  reportExportParamSchema,
  reportQuerySchema,
} from '../validations/report.schema';

describe('report metrics helpers', () => {
  it('groups paid orders by local wall-clock hour in the branch timezone', () => {
    const orders = [
      // 06:15Z = 09:15 in Addis Ababa
      { createdAt: '2026-06-15T06:15:00.000Z', total: 100 },
      // 06:45Z = 09:45 in Addis Ababa
      { createdAt: '2026-06-15T06:45:00.000Z', total: 50 },
      // 13:00Z = 16:00 in Addis Ababa
      { createdAt: '2026-06-15T13:00:00.000Z', total: 200 },
      // 13:30Z = 16:30 in Addis Ababa
      { createdAt: '2026-06-15T13:30:00.000Z', total: 25.5 },
    ];

    expect(buildHourlyBreakdown(orders, 'Africa/Addis_Ababa')).toEqual([
      { hour: 9, orders: 2, revenue: 150 },
      { hour: 16, orders: 2, revenue: 225.5 },
    ]);

    expect(buildHourlyBreakdown(orders, 'UTC')).toEqual([
      { hour: 6, orders: 2, revenue: 150 },
      { hour: 13, orders: 2, revenue: 225.5 },
    ]);
    expect(buildHourlyBreakdown([], 'Africa/Addis_Ababa')).toEqual([]);
  });

  it('ranks top items by quantity, using revenue and name to break ties', () => {
    const items = [
      { foodId: 'f1', name: 'Coffee', quantity: 5, subtotal: 100 },
      { foodId: 'f2', name: 'Tibs', nameAm: 'ጥብስ', quantity: 5, subtotal: 120 },
      { foodId: 'f3', name: 'Cake', quantity: 2, subtotal: 160 },
      { foodId: 'f2', name: 'Tibs', quantity: 1, subtotal: 30 },
      { name: 'Water', quantity: 5, subtotal: 100 },
    ];

    const ranked = buildTopItems(items);
    expect(ranked.map((item) => item.name)).toEqual([
      'Tibs',
      'Coffee',
      'Water',
      'Cake',
    ]);
    expect(ranked[0]).toMatchObject({
      nameAm: 'ጥብስ',
      quantity: 6,
      revenue: 150,
    });
    expect(buildTopItems(items, 2).map((item) => item.name)).toEqual([
      'Tibs',
      'Coffee',
    ]);
    expect(buildTopItems([])).toEqual([]);
  });

  it('summarises refunds separately from paid revenue', () => {
    expect(
      summarizeRefunds([
        { refundedAmount: 120.5, total: 200 },
        { total: 80 },
        { refundedAmount: 0, total: 40 },
      ])
    ).toEqual({ count: 3, amount: 200.5 });
    expect(summarizeRefunds([])).toEqual({ count: 0, amount: 0 });
  });

  it('accepts hours as a report export type but rejects unknown types', () => {
    for (const type of ['orders', 'items', 'days', 'hours', 'payments']) {
      expect(reportExportParamSchema.safeParse({ type }).success).toBe(true);
    }
    expect(reportExportParamSchema.safeParse({ type: 'hours' }).success).toBe(
      true
    );
    expect(reportExportParamSchema.safeParse({ type: 'refunds' }).success).toBe(
      false
    );
    expect(
      reportQuerySchema.safeParse({
        from: '2026-06-01',
        to: '2026-06-07',
        compare: 'true',
      }).success
    ).toBe(true);
  });
});
