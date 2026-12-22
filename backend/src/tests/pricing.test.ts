import {
  extractInclusiveVat,
  priceOrder,
  PricingError,
  roundMoney,
} from '../services/pricing';

const BRANCH_ID = 'branch-1';

const makeBranch = (overrides: Record<string, unknown> = {}) => ({
  _id: BRANCH_ID,
  taxRate: 15,
  deliveryEnabled: true,
  deliveryZones: [
    { name: 'Bole', fee: 40, minOrder: 150, isActive: true },
    { name: 'Old Airport', fee: 60, minOrder: 250, isActive: true },
    { name: 'Closed Zone', fee: 10, minOrder: 0, isActive: false },
  ],
  ...overrides,
});

const foods = [
  {
    _id: 'food-1',
    branchId: BRANCH_ID,
    name: 'Doro Wat',
    nameAm: 'ዶሮ ወጥ',
    price: 420,
    isAvailable: true,
    isSoldOut: false,
  },
  {
    _id: 'food-2',
    branchId: BRANCH_ID,
    name: 'Coffee',
    nameAm: 'ቡና',
    price: 90,
    isAvailable: true,
    isSoldOut: false,
  },
  {
    _id: 'food-3',
    branchId: BRANCH_ID,
    name: 'Sold Out Cake',
    price: 150,
    isAvailable: true,
    isSoldOut: true,
  },
  {
    _id: 'food-4',
    branchId: BRANCH_ID,
    name: 'Hidden Item',
    price: 100,
    isAvailable: false,
    isSoldOut: false,
  },
  {
    _id: 'food-other-branch',
    branchId: 'branch-2',
    name: 'Other Branch Tibs',
    price: 460,
    isAvailable: true,
    isSoldOut: false,
  },
];

const expectPricingError = (code: string, fn: () => unknown) => {
  try {
    fn();
    throw new Error('Expected PricingError');
  } catch (error) {
    expect(error).toBeInstanceOf(PricingError);
    expect((error as PricingError).code).toBe(code);
  }
};

describe('roundMoney', () => {
  it('rounds to two decimal places', () => {
    expect(roundMoney(10.005)).toBe(10.01);
    expect(roundMoney(1.004)).toBe(1);
    expect(roundMoney(299.999)).toBe(300);
  });
});

describe('extractInclusiveVat', () => {
  it('extracts 15% VAT from a VAT-inclusive amount', () => {
    expect(extractInclusiveVat(115, 15)).toEqual({ vat: 15, net: 100 });
  });

  it('handles a 0% tax rate', () => {
    expect(extractInclusiveVat(200, 0)).toEqual({ vat: 0, net: 200 });
  });

  it('rounds VAT and keeps net + vat equal to total', () => {
    const { net, vat } = extractInclusiveVat(220, 15);
    expect(vat).toBe(28.7);
    expect(net).toBe(191.3);
    expect(roundMoney(net + vat)).toBe(220);
  });
});

describe('priceOrder', () => {
  it('prices items from database prices and snapshots line subtotals', () => {
    const result = priceOrder({
      branch: makeBranch(),
      foods,
      items: [
        { foodId: 'food-1', quantity: 2 },
        { foodId: 'food-2', quantity: 3, notes: '  no sugar  ' },
      ],
      orderType: 'DINE_IN',
    });

    expect(result.subtotal).toBe(1110);
    expect(result.deliveryFee).toBe(0);
    expect(result.total).toBe(1110);
    expect(result.vat).toBe(roundMoney((1110 * 15) / 115));
    expect(result.net).toBe(roundMoney(1110 - result.vat));
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({
      foodId: 'food-1',
      name: 'Doro Wat',
      unitPrice: 420,
      quantity: 2,
      subtotal: 840,
    });
    expect(result.items[1].notes).toBe('no sugar');
  });

  it('rejects an empty item list', () => {
    expectPricingError('NO_ITEMS', () =>
      priceOrder({
        branch: makeBranch(),
        foods,
        items: [],
        orderType: 'DINE_IN',
      })
    );
  });

  it('rejects a non-positive or fractional quantity', () => {
    expectPricingError('INVALID_QUANTITY', () =>
      priceOrder({
        branch: makeBranch(),
        foods,
        items: [{ foodId: 'food-1', quantity: 0 }],
        orderType: 'DINE_IN',
      })
    );
    expectPricingError('INVALID_QUANTITY', () =>
      priceOrder({
        branch: makeBranch(),
        foods,
        items: [{ foodId: 'food-1', quantity: 1.5 }],
        orderType: 'DINE_IN',
      })
    );
  });

  it('rejects an unknown food', () => {
    expectPricingError('FOOD_NOT_FOUND', () =>
      priceOrder({
        branch: makeBranch(),
        foods,
        items: [{ foodId: 'missing', quantity: 1 }],
        orderType: 'DINE_IN',
      })
    );
  });

  it('rejects a food from another branch', () => {
    expectPricingError('CROSS_BRANCH', () =>
      priceOrder({
        branch: makeBranch(),
        foods,
        items: [{ foodId: 'food-other-branch', quantity: 1 }],
        orderType: 'PICKUP',
      })
    );
  });

  it('rejects sold-out and unavailable foods', () => {
    expectPricingError('FOOD_SOLD_OUT', () =>
      priceOrder({
        branch: makeBranch(),
        foods,
        items: [{ foodId: 'food-3', quantity: 1 }],
        orderType: 'DINE_IN',
      })
    );
    expectPricingError('FOOD_SOLD_OUT', () =>
      priceOrder({
        branch: makeBranch(),
        foods,
        items: [{ foodId: 'food-4', quantity: 1 }],
        orderType: 'DINE_IN',
      })
    );
  });

  it('rejects delivery when disabled at the branch', () => {
    expectPricingError('DELIVERY_DISABLED', () =>
      priceOrder({
        branch: makeBranch({ deliveryEnabled: false }),
        foods,
        items: [{ foodId: 'food-2', quantity: 2 }],
        orderType: 'DELIVERY',
        deliveryZoneName: 'Bole',
      })
    );
  });

  it('rejects an unknown or inactive delivery zone', () => {
    expectPricingError('INVALID_ZONE', () =>
      priceOrder({
        branch: makeBranch(),
        foods,
        items: [{ foodId: 'food-2', quantity: 2 }],
        orderType: 'DELIVERY',
        deliveryZoneName: 'Nowhere',
      })
    );
    expectPricingError('INVALID_ZONE', () =>
      priceOrder({
        branch: makeBranch(),
        foods,
        items: [{ foodId: 'food-2', quantity: 2 }],
        orderType: 'DELIVERY',
        deliveryZoneName: 'Closed Zone',
      })
    );
  });

  it('enforces the zone minimum against the items subtotal', () => {
    expectPricingError('MIN_ORDER', () =>
      priceOrder({
        branch: makeBranch(),
        foods,
        items: [{ foodId: 'food-2', quantity: 1 }],
        orderType: 'DELIVERY',
        deliveryZoneName: 'Bole',
      })
    );
  });

  it('adds the delivery fee and extracts VAT from the full taxable total', () => {
    const result = priceOrder({
      branch: makeBranch(),
      foods,
      items: [{ foodId: 'food-1', quantity: 1 }],
      orderType: 'DELIVERY',
      deliveryZoneName: 'Bole',
    });

    expect(result.subtotal).toBe(420);
    expect(result.deliveryFee).toBe(40);
    expect(result.zoneName).toBe('Bole');
    expect(result.total).toBe(460);
    expect(result.vat).toBe(roundMoney((460 * 15) / 115));
    expect(result.net).toBe(roundMoney(460 - result.vat));
  });

  it('rounds line items and totals consistently for decimal prices', () => {
    const result = priceOrder({
      branch: makeBranch({ taxRate: 15 }),
      foods: [
        {
          _id: 'decimal',
          branchId: BRANCH_ID,
          name: 'Decimal Item',
          price: 99.99,
          isAvailable: true,
          isSoldOut: false,
        },
      ],
      items: [{ foodId: 'decimal', quantity: 3 }],
      orderType: 'PICKUP',
    });

    expect(result.subtotal).toBe(299.97);
    expect(result.total).toBe(299.97);
    expect(result.vat).toBe(roundMoney((299.97 * 15) / 115));
  });
});
