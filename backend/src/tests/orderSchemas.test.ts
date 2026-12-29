import {
  cancelRequestSchema,
  createPublicOrderSchema,
  quotePublicOrderSchema,
} from '../validations/order.schema';

const FOOD_ID = '64b7c9a1f2a3b4c5d6e7f801';

const validOrder = (overrides: Record<string, unknown> = {}) => ({
  branchSlug: 'bole',
  orderType: 'PICKUP',
  customerName: '  Test Guest  ',
  customerPhone: '+251911234567',
  items: [{ foodId: FOOD_ID, quantity: 1 }],
  clientRequestId: 'req-12345678',
  ...overrides,
});

describe('public order schemas', () => {
  it('accepts a valid checkout payload and trims the customer name', () => {
    const parsed = createPublicOrderSchema.safeParse(validOrder());
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.customerName).toBe('Test Guest');
      expect(parsed.data.clientRequestId).toBe('req-12345678');
      expect(parsed.data.orderType).toBe('PICKUP');
    }
  });

  it('accepts an optional table number for dine-in and optional clientRequestId', () => {
    const parsed = createPublicOrderSchema.safeParse(
      validOrder({
        orderType: 'DINE_IN',
        tableNumber: 7,
        clientRequestId: undefined,
      })
    );
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.tableNumber).toBe(7);
      expect(parsed.data.clientRequestId).toBeUndefined();
    }

    const withoutTable = createPublicOrderSchema.safeParse(
      validOrder({ orderType: 'DINE_IN' })
    );
    expect(withoutTable.success).toBe(true);
    if (withoutTable.success) {
      expect(withoutTable.data.tableNumber).toBeUndefined();
    }
  });

  it('rejects invalid dine-in table numbers when supplied', () => {
    expect(
      createPublicOrderSchema.safeParse(
        validOrder({ orderType: 'DINE_IN', tableNumber: 0 })
      ).success
    ).toBe(false);
    expect(
      createPublicOrderSchema.safeParse(
        validOrder({ orderType: 'DINE_IN', tableNumber: 1.5 })
      ).success
    ).toBe(false);
  });

  it('requires a branch reference', () => {
    const parsed = createPublicOrderSchema.safeParse(
      validOrder({ branchSlug: undefined })
    );
    expect(parsed.success).toBe(false);
  });

  it('requires at least one item', () => {
    const parsed = createPublicOrderSchema.safeParse(validOrder({ items: [] }));
    expect(parsed.success).toBe(false);
  });

  it('requires a phone number for pickup and dine-in orders', () => {
    expect(
      createPublicOrderSchema.safeParse(
        validOrder({ orderType: 'PICKUP', customerPhone: undefined })
      ).success
    ).toBe(false);
    expect(
      createPublicOrderSchema.safeParse(
        validOrder({
          orderType: 'DINE_IN',
          customerPhone: undefined,
        })
      ).success
    ).toBe(false);
    expect(
      createPublicOrderSchema.safeParse(
        validOrder({
          orderType: 'DINE_IN',
          tableNumber: 7,
          customerPhone: undefined,
        })
      ).success
    ).toBe(false);
  });

  it('requires a phone number for delivery orders', () => {
    const base = {
      branchSlug: 'bole',
      orderType: 'DELIVERY',
      customerName: 'Test Guest',
      deliveryAddress: { line1: 'Bole Road, Building 4' },
      deliveryZoneName: 'Bole',
      items: [{ foodId: FOOD_ID, quantity: 2 }],
    };

    expect(createPublicOrderSchema.safeParse(base).success).toBe(false);
    expect(
      createPublicOrderSchema.safeParse({
        ...base,
        customerPhone: '+251911234567',
      }).success
    ).toBe(true);
    expect(
      createPublicOrderSchema.safeParse({
        ...base,
        deliveryAddress: { line1: 'Bole Road, Building 4', phone: '+251911234567' },
      }).success
    ).toBe(true);
  });

  it('trims and caps the optional customer cancellation note', () => {
    expect(cancelRequestSchema.parse({}).note).toBeUndefined();
    expect(cancelRequestSchema.parse({ note: '  Ordered by mistake  ' }).note).toBe(
      'Ordered by mistake'
    );
    expect(cancelRequestSchema.safeParse({ note: 'x'.repeat(301) }).success).toBe(
      false
    );
  });

  it('validates quote payloads the same way as order items', () => {
    expect(
      quotePublicOrderSchema.safeParse({
        branchSlug: 'bole',
        orderType: 'DELIVERY',
        deliveryZoneName: 'Bole',
        items: [{ foodId: FOOD_ID, quantity: 2 }],
      }).success
    ).toBe(true);
    expect(
      quotePublicOrderSchema.safeParse({
        branchSlug: 'bole',
        items: [],
      }).success
    ).toBe(false);
  });
});
