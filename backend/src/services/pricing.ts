/**
 * Single source of truth for order pricing.
 *
 * Money is stored as ETB numbers (VAT-inclusive) for now; integer santim is a
 * later migration. Every calculation rounds to 2 decimal places at each step
 * so the snapshot stored on the order always adds up.
 */

export type PricingErrorCode =
  | 'NO_ITEMS'
  | 'INVALID_QUANTITY'
  | 'FOOD_NOT_FOUND'
  | 'CROSS_BRANCH'
  | 'FOOD_SOLD_OUT'
  | 'DELIVERY_DISABLED'
  | 'INVALID_ZONE'
  | 'MIN_ORDER';

export class PricingError extends Error {
  code: PricingErrorCode;
  status: number;

  constructor(code: PricingErrorCode, message: string, status = 400) {
    super(message);
    this.name = 'PricingError';
    this.code = code;
    this.status = status;
  }
}

export interface PricingZone {
  name: string;
  fee: number;
  minOrder?: number;
  isActive?: boolean;
}

export interface PricingBranch {
  _id?: unknown;
  id?: unknown;
  taxRate?: number;
  deliveryEnabled?: boolean;
  deliveryZones?: PricingZone[];
}

export interface PricingFood {
  _id?: unknown;
  id?: unknown;
  branchId?: unknown;
  name: string;
  nameAm?: string;
  nameOm?: string;
  price: number;
  isAvailable?: boolean;
  isSoldOut?: boolean;
}

export interface PricingItemInput {
  foodId: string;
  quantity: number;
  notes?: string;
}

export interface PricedItem {
  foodId: string;
  name: string;
  nameAm?: string;
  nameOm?: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
  notes?: string;
}

export interface OrderPricing {
  items: PricedItem[];
  subtotal: number;
  deliveryFee: number;
  zoneName?: string;
  taxRate: number;
  /** VAT-inclusive portion of `total` (delivery fee is part of the taxable supply). */
  vat: number;
  /** Net amount excluding VAT (`total - vat`). */
  net: number;
  total: number;
}

export const roundMoney = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

/** Split a VAT-inclusive amount into its net and VAT portions. */
export function extractInclusiveVat(
  inclusiveAmount: number,
  taxRate: number
): { net: number; vat: number } {
  const total = roundMoney(inclusiveAmount);
  const rate = Number.isFinite(taxRate) ? Math.max(0, taxRate) : 0;
  const vat = roundMoney((total * rate) / (100 + rate));
  return { vat, net: roundMoney(total - vat) };
}

const idOf = (value: unknown): string => (value == null ? '' : String(value));

/**
 * Price an order from the branch's own menu data. Never trusts client prices.
 */
export function priceOrder(input: {
  branch: PricingBranch;
  foods: PricingFood[];
  items: PricingItemInput[];
  orderType: 'DINE_IN' | 'PICKUP' | 'DELIVERY';
  deliveryZoneName?: string;
}): OrderPricing {
  const { branch, foods, items, orderType, deliveryZoneName } = input;

  if (!Array.isArray(items) || items.length === 0) {
    throw new PricingError('NO_ITEMS', 'Add at least one item');
  }

  const branchId = idOf(branch._id ?? branch.id);
  const foodById = new Map(foods.map((food) => [idOf(food._id ?? food.id), food]));

  const pricedItems: PricedItem[] = items.map((item) => {
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new PricingError('INVALID_QUANTITY', 'Item quantity must be a positive whole number');
    }

    const food = foodById.get(String(item.foodId));
    if (!food) {
      throw new PricingError(
        'FOOD_NOT_FOUND',
        'One of the items is not on this branch’s menu'
      );
    }

    const foodBranchId = idOf(food.branchId);
    if (branchId && foodBranchId && foodBranchId !== branchId) {
      throw new PricingError(
        'CROSS_BRANCH',
        'One of the items is not on this branch’s menu'
      );
    }

    if (food.isAvailable === false || food.isSoldOut === true) {
      throw new PricingError(
        'FOOD_SOLD_OUT',
        `${food.name} is sold out`,
        409
      );
    }

    const unitPrice = roundMoney(Number(food.price) || 0);
    return {
      foodId: idOf(food._id ?? food.id),
      name: food.name,
      nameAm: food.nameAm,
      nameOm: food.nameOm,
      unitPrice,
      quantity,
      subtotal: roundMoney(unitPrice * quantity),
      notes: typeof item.notes === 'string' && item.notes.trim()
        ? item.notes.trim().slice(0, 300)
        : undefined,
    };
  });

  const subtotal = roundMoney(pricedItems.reduce((sum, item) => sum + item.subtotal, 0));

  let deliveryFee = 0;
  let zoneName: string | undefined;

  if (orderType === 'DELIVERY') {
    if (!branch.deliveryEnabled) {
      throw new PricingError(
        'DELIVERY_DISABLED',
        'Delivery is not available at this branch',
        409
      );
    }

    const zone = (branch.deliveryZones || []).find(
      (item) => item.isActive !== false && item.name === deliveryZoneName
    );
    if (!zone) {
      throw new PricingError('INVALID_ZONE', 'Choose a valid delivery zone');
    }

    if (zone.minOrder && subtotal < zone.minOrder) {
      throw new PricingError(
        'MIN_ORDER',
        `Minimum order for ${zone.name} is ${zone.minOrder} ETB`
      );
    }

    deliveryFee = roundMoney(Number(zone.fee) || 0);
    zoneName = zone.name;
  }

  const total = roundMoney(subtotal + deliveryFee);
  const taxRate = Number.isFinite(Number(branch.taxRate))
    ? Number(branch.taxRate)
    : 15;
  const { net, vat } = extractInclusiveVat(total, taxRate);

  return {
    items: pricedItems,
    subtotal,
    deliveryFee,
    zoneName,
    taxRate,
    vat,
    net,
    total,
  };
}
