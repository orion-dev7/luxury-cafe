import { OrderStatus, OrderType, PaymentStatus } from '../models/Order';
import { priceOrder, PricingError, roundMoney } from '../services/pricing';
import { serializePublicOrder } from '../services/orderView';
import {
  buildDashboardComparison,
  percentChange,
  previousDayBounds,
} from '../services/dashboardMetrics';
import { previousPeriodRange, summarizeOrders } from '../services/reportPeriod';
import { createFoodSchema } from '../validations/food.schema';
import { createPublicOrderSchema } from '../validations/order.schema';
import { buildOrderKeyboard } from '../services/notify/telegram';
import { ALLERGENS } from '../models/Food';

const BRANCH_ID = '64b7f0c2a1b2c3d4e5f60718';
const FOOD_ID = '64b7f0c2a1b2c3d4e5f60719';
const ORDER_ID = '64b7f0c2a1b2c3d4e5f60720';

const branch = { _id: BRANCH_ID, taxRate: 15, deliveryEnabled: false };

const foodWithOptions = {
  _id: FOOD_ID,
  branchId: BRANCH_ID,
  name: 'Doro Wat',
  price: 300,
  isAvailable: true,
  isSoldOut: false,
  optionGroups: [
    {
      id: 'spice',
      name: 'Spice level',
      required: true,
      minSelections: 1,
      maxSelections: 1,
      sortOrder: 0,
      isActive: true,
      options: [
        { id: 'mild', name: 'Mild', priceDelta: 0, isAvailable: true, sortOrder: 0 },
        { id: 'hot', name: 'Hot', priceDelta: 50, isAvailable: true, sortOrder: 1 },
        { id: 'extreme', name: 'Extreme', priceDelta: 100, isAvailable: false, sortOrder: 2 },
      ],
    },
    {
      id: 'extras',
      name: 'Extras',
      required: false,
      minSelections: 0,
      maxSelections: 2,
      sortOrder: 1,
      isActive: true,
      options: [
        { id: 'injera', name: 'Extra injera', priceDelta: 20, isAvailable: true, sortOrder: 0 },
        { id: 'ayib', name: 'Ayib', priceDelta: 30, isAvailable: true, sortOrder: 1 },
        { id: 'butter', name: 'Spiced butter', priceDelta: 25, isAvailable: true, sortOrder: 2 },
      ],
    },
    {
      id: 'hidden',
      name: 'Inactive group',
      required: false,
      isActive: false,
      options: [{ id: 'secret', name: 'Secret', priceDelta: 999, isAvailable: true }],
    },
  ],
};

const expectError = (code: string, fn: () => unknown) => {
  try {
    fn();
    throw new Error('Expected PricingError');
  } catch (error) {
    expect(error).toBeInstanceOf(PricingError);
    expect((error as PricingError).code).toBe(code);
  }
};

describe('pricing with options (9F)', () => {
  it('adds server-resolved option deltas and snapshots selected options', () => {
    const result = priceOrder({
      branch,
      foods: [foodWithOptions],
      orderType: 'DINE_IN',
      items: [
        {
          foodId: FOOD_ID,
          quantity: 2,
          notes: 'less oil',
          selectedOptionIds: ['hot', 'injera', 'ayib'],
        },
      ],
    });
    expect(result.items[0]).toMatchObject({
      basePrice: 300,
      optionsPrice: 100,
      unitPrice: 400,
      quantity: 2,
      subtotal: 800,
    });
    expect(result.items[0].selectedOptions.map((o) => o.optionId)).toEqual([
      'hot',
      'injera',
      'ayib',
    ]);
    expect(result.items[0].selectedOptions[0]).toMatchObject({
      groupId: 'spice',
      groupName: 'Spice level',
      optionName: 'Hot',
      priceDelta: 50,
    });
    expect(result.subtotal).toBe(800);
    expect(result.total).toBe(800);
    expect(result.vat).toBe(roundMoney((800 * 15) / 115));
  });

  it('keeps legacy option-free items working', () => {
    const legacy = { ...foodWithOptions, optionGroups: [] };
    const result = priceOrder({
      branch,
      foods: [legacy],
      orderType: 'DINE_IN',
      items: [{ foodId: FOOD_ID, quantity: 1 }],
    });
    expect(result.items[0]).toMatchObject({
      basePrice: 300,
      optionsPrice: 0,
      unitPrice: 300,
      selectedOptions: [],
    });
  });

  it('rejects missing required options, minimums, maximums and unknown selections', () => {
    expectError('OPTION_REQUIRED', () =>
      priceOrder({
        branch,
        foods: [foodWithOptions],
        orderType: 'DINE_IN',
        items: [{ foodId: FOOD_ID, quantity: 1 }],
      })
    );

    const minGroupFood = {
      ...foodWithOptions,
      optionGroups: [
        {
          ...foodWithOptions.optionGroups[0],
          required: false,
          minSelections: 1,
        },
      ],
    };
    expectError('OPTION_MIN', () =>
      priceOrder({
        branch,
        foods: [minGroupFood],
        orderType: 'DINE_IN',
        items: [{ foodId: FOOD_ID, quantity: 1 }],
      })
    );

    expectError('OPTION_MAX', () =>
      priceOrder({
        branch,
        foods: [foodWithOptions],
        orderType: 'DINE_IN',
        items: [
          {
            foodId: FOOD_ID,
            quantity: 1,
            selectedOptionIds: ['mild', 'injera', 'ayib', 'butter'],
          },
        ],
      })
    );

    expectError('INVALID_OPTIONS', () =>
      priceOrder({
        branch,
        foods: [foodWithOptions],
        orderType: 'DINE_IN',
        items: [{ foodId: FOOD_ID, quantity: 1, selectedOptionIds: ['mild', 'made-up'] }],
      })
    );

    expectError('INVALID_OPTIONS', () =>
      priceOrder({
        branch,
        foods: [foodWithOptions],
        orderType: 'DINE_IN',
        items: [{ foodId: FOOD_ID, quantity: 1, selectedOptionIds: ['mild', 'mild'] }],
      })
    );

    expectError('INVALID_OPTIONS', () =>
      priceOrder({
        branch,
        foods: [foodWithOptions],
        orderType: 'DINE_IN',
        items: [{ foodId: FOOD_ID, quantity: 1, selectedOptionIds: ['mild', 'secret'] }],
      })
    );
  });

  it('rejects unavailable options', () => {
    expectError('OPTION_UNAVAILABLE', () =>
      priceOrder({
        branch,
        foods: [foodWithOptions],
        orderType: 'DINE_IN',
        items: [{ foodId: FOOD_ID, quantity: 1, selectedOptionIds: ['extreme'] }],
      })
    );
  });
});

describe('food and order option schemas (9F)', () => {
  const baseFood = {
    name: 'Tibs',
    categoryId: BRANCH_ID,
    price: 420,
  };

  it('accepts option groups, allergens, prep time and related dishes', () => {
    const parsed = createFoodSchema.parse({
      ...baseFood,
      allergens: ['NUTS', 'SESAME'],
      prepMinutes: 25,
      relatedFoodIds: [FOOD_ID],
      optionGroups: [
        {
          name: 'Size',
          required: true,
          minSelections: 1,
          maxSelections: 1,
          options: [
            { name: 'Regular', priceDelta: 0 },
            { name: 'Large', priceDelta: 80 },
          ],
        },
      ],
    });
    expect(parsed.allergens).toEqual(['NUTS', 'SESAME']);
    expect(parsed.optionGroups[0].options).toHaveLength(2);
    expect(parsed.optionGroups[0].required).toBe(true);
  });

  it('rejects invalid allergens, too many related dishes, negative deltas and bad min/max', () => {
    expect(() =>
      createFoodSchema.parse({ ...baseFood, allergens: ['DUST'] })
    ).toThrow();
    expect(() =>
      createFoodSchema.parse({
        ...baseFood,
        relatedFoodIds: [FOOD_ID, FOOD_ID, FOOD_ID, FOOD_ID, FOOD_ID],
      })
    ).toThrow();
    expect(() =>
      createFoodSchema.parse({
        ...baseFood,
        optionGroups: [
          {
            name: 'Size',
            options: [{ name: 'Large', priceDelta: -5 }],
          },
        ],
      })
    ).toThrow();
    expect(() =>
      createFoodSchema.parse({
        ...baseFood,
        optionGroups: [
          {
            name: 'Size',
            minSelections: 2,
            maxSelections: 1,
            options: [{ name: 'Regular' }],
          },
        ],
      })
    ).toThrow();
    expect(ALLERGENS).toContain('GLUTEN');
  });

  it('accepts selected option ids on public order items', () => {
    const parsed = createPublicOrderSchema.parse({
      branchId: BRANCH_ID,
      orderType: 'PICKUP',
      customerName: 'Hana',
      customerPhone: '+251911234567',
      items: [
        {
          foodId: FOOD_ID,
          quantity: 1,
          selectedOptionIds: ['hot', 'injera'],
        },
      ],
    });
    expect(parsed.items[0].selectedOptionIds).toEqual(['hot', 'injera']);
  });
});

describe('public order serializer (9F)', () => {
  it('exposes safe status history, timestamps, options and proof request note', () => {
    const at = new Date('2026-01-01T10:00:00Z');
    const payload = serializePublicOrder(
      {
        _id: ORDER_ID,
        orderNumber: '20260101-1234',
        publicToken: 'tok',
        orderType: OrderType.PICKUP,
        status: OrderStatus.AWAITING_PAYMENT,
        paymentStatus: PaymentStatus.NEEDS_PROOF,
        customerName: 'Hana',
        subtotal: 400,
        vat: 52.17,
        deliveryFee: 0,
        total: 400,
        reviewNote: 'Receipt is unreadable',
        cancelRequestedAt: at,
        cancelRequestNote: 'Ordered by mistake',
        createdAt: at,
        updatedAt: at,
        statusHistory: [
          { status: OrderStatus.AWAITING_PAYMENT, at, note: 'created', by: 'admin-secret' },
        ],
      },
      [
        {
          _id: 'item-1',
          foodId: FOOD_ID,
          name: 'Doro Wat',
          basePrice: 300,
          optionsPrice: 100,
          unitPrice: 400,
          quantity: 1,
          subtotal: 400,
          selectedOptions: [
            {
              groupId: 'spice',
              groupName: 'Spice level',
              optionId: 'hot',
              optionName: 'Hot',
              priceDelta: 50,
            },
          ],
        },
      ],
      { _id: BRANCH_ID, name: 'Bole', paymentAccounts: [] },
      null
    );

    expect(payload.proofRequestNote).toBe('Receipt is unreadable');
    expect(payload.cancelRequestedAt).toEqual(at);
    expect(payload.cancelRequestNote).toBe('Ordered by mistake');
    expect(payload.statusHistory).toEqual([
      { status: OrderStatus.AWAITING_PAYMENT, at, code: 'ORDER_CREATED' },
    ]);
    expect(payload.statusHistory[0]).not.toHaveProperty('by');
    expect(payload.statusHistory[0]).not.toHaveProperty('note');
    expect(payload.paymentRejected).toBe(false);
    expect(payload.rejectionReason).toBeUndefined();
    expect(payload.items[0].foodId).toBe(FOOD_ID);
    expect(payload.items[0].selectedOptions[0]).toMatchObject({
      optionName: 'Hot',
      priceDelta: 50,
    });
    expect(payload.paidAt).toBeUndefined();
  });

  it('never leaks internal notes and exposes explicit rejection state safely', () => {
    const at = new Date('2026-01-01T10:00:00Z');
    const payload = serializePublicOrder(
      {
        _id: ORDER_ID,
        orderNumber: '20260101-1235',
        publicToken: 'tok',
        orderType: OrderType.PICKUP,
        status: OrderStatus.AWAITING_PAYMENT,
        paymentStatus: PaymentStatus.FAILED,
        customerName: 'Hana',
        subtotal: 400,
        vat: 52.17,
        deliveryFee: 0,
        total: 400,
        reviewNote: 'Internal fraud suspicion',
        rejectionReason: 'The reference could not be confirmed.',
        createdAt: at,
        updatedAt: at,
        statusHistory: [
          {
            status: OrderStatus.AWAITING_PAYMENT,
            at,
            note: 'Payment rejected: internal fraud suspicion',
            code: 'PAYMENT_REJECTED',
            by: 'admin-secret',
          },
        ],
      },
      [],
      { _id: BRANCH_ID, name: 'Bole', paymentAccounts: [] },
      { _id: 'attempt-1', bank: 'telebirr', referenceRaw: 'FT1', verifyStatus: 'VERIFIED', reviewDecision: 'REJECTED', reason: 'verified' }
    );

    expect(payload.paymentRejected).toBe(true);
    expect(payload.rejectionReason).toBe('The reference could not be confirmed.');
    expect(payload.statusHistory).toEqual([
      { status: OrderStatus.AWAITING_PAYMENT, at, code: 'PAYMENT_REJECTED' },
    ]);
    expect(JSON.stringify(payload)).not.toContain('Internal fraud suspicion');
    expect(JSON.stringify(payload)).not.toContain('admin-secret');
    expect(payload.proofRequestNote).toBeUndefined();
  });

  it('maps legacy free-text history notes to safe codes', () => {
    const at = new Date('2026-01-01T10:00:00Z');
    const payload = serializePublicOrder(
      {
        _id: ORDER_ID,
        orderNumber: '20260101-1236',
        publicToken: 'tok',
        orderType: OrderType.PICKUP,
        status: OrderStatus.AWAITING_PAYMENT,
        paymentStatus: PaymentStatus.FAILED,
        customerName: 'Abebe',
        subtotal: 100,
        vat: 0,
        deliveryFee: 0,
        total: 100,
        createdAt: at,
        statusHistory: [
          { status: OrderStatus.AWAITING_PAYMENT, at, note: 'Order created — awaiting payment' },
          { status: OrderStatus.AWAITING_PAYMENT, at, note: 'Payment rejected: bad reference' },
        ],
      },
      [],
      { _id: BRANCH_ID, name: 'Bole', paymentAccounts: [] }
    );
    expect(payload.statusHistory.map((entry: any) => entry.code)).toEqual([
      'ORDER_CREATED',
      'PAYMENT_REJECTED',
    ]);
    expect(payload.paymentRejected).toBe(true);
    expect(JSON.stringify(payload)).not.toContain('bad reference');
  });

  it('serializes legacy items without option snapshots', () => {
    const payload = serializePublicOrder(
      {
        _id: ORDER_ID,
        orderNumber: '20260101-0001',
        publicToken: 'tok',
        orderType: OrderType.PICKUP,
        status: OrderStatus.PAID,
        paymentStatus: PaymentStatus.PAID,
        customerName: 'Abebe',
        subtotal: 100,
        vat: 13.04,
        deliveryFee: 0,
        total: 100,
        createdAt: new Date(),
        statusHistory: [],
      },
      [
        {
          _id: 'legacy',
          name: 'Coffee',
          unitPrice: 100,
          quantity: 1,
          subtotal: 100,
        },
      ],
      { _id: BRANCH_ID, name: 'Bole', paymentAccounts: [] }
    );
    expect(payload.items[0]).toMatchObject({
      basePrice: 100,
      optionsPrice: 0,
      selectedOptions: [],
      unitPrice: 100,
    });
  });
});

describe('dashboard comparison metrics (9D)', () => {
  it('computes percent deltas and handles a zero baseline', () => {
    expect(percentChange(120, 100)).toBe(20);
    expect(percentChange(50, 100)).toBe(-50);
    expect(percentChange(0, 0)).toBe(0);
    expect(percentChange(10, 0)).toBeNull();
  });

  it('resolves the previous local day in Addis Ababa', () => {
    const now = new Date('2026-01-02T08:00:00Z');
    const bounds = previousDayBounds(now, 'Africa/Addis_Ababa');
    expect(bounds.dateKey).toBe('2026-01-01');
    expect(bounds.start.toISOString()).toBe('2025-12-31T21:00:00.000Z');
    expect(bounds.end.toISOString()).toBe('2026-01-01T21:00:00.000Z');
  });

  it('builds the comparison block', () => {
    const today = { revenue: 1200, orderCount: 4, avgOrder: 300, needsReview: 1 };
    const previous = { revenue: 1000, orderCount: 5, avgOrder: 200, needsReview: 2 };
    const comparison = buildDashboardComparison(today, previous, '2026-01-01');
    expect(comparison.delta).toEqual({
      revenuePct: 20,
      orderCountPct: -20,
      avgOrderPct: 50,
    });
    expect(comparison.previous.needsReview).toBe(2);
  });
});

describe('report comparison period (9E)', () => {
  it('builds the immediately preceding period of equal length', () => {
    const range = {
      start: new Date('2026-01-08T00:00:00Z'),
      end: new Date('2026-01-15T00:00:00Z'),
    };
    const previous = previousPeriodRange(range);
    expect(previous.start.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(previous.end.toISOString()).toBe('2026-01-08T00:00:00.000Z');
  });

  it('summarizes orders for a range', () => {
    const summary = summarizeOrders(
      [
        { total: 115, vat: 15, deliveryFee: 40 },
        { total: 230, vat: 30, deliveryFee: 0 },
      ],
      {
        start: new Date('2026-01-01T00:00:00Z'),
        end: new Date('2026-01-02T00:00:00Z'),
      }
    );
    expect(summary).toMatchObject({
      orderCount: 2,
      revenue: 345,
      vat: 45,
      deliveryFees: 40,
      avgOrder: 172.5,
    });
  });
});

describe('Telegram View deep link (9D)', () => {
  it('points directly at the specific order drawer', () => {
    const keyboard = buildOrderKeyboard({ _id: ORDER_ID, status: OrderStatus.PAID });
    const view = keyboard?.inline_keyboard.at(-1)?.[0];
    expect(view?.url).toContain(`/admin/orders?order=${ORDER_ID}`);
  });
});
