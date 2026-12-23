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
  | 'MIN_ORDER'
  | 'INVALID_OPTIONS'
  | 'OPTION_REQUIRED'
  | 'OPTION_MIN'
  | 'OPTION_MAX'
  | 'OPTION_UNAVAILABLE';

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

export interface PricingFoodOption {
  id?: string;
  name: string;
  nameAm?: string;
  nameOm?: string;
  priceDelta?: number;
  isDefault?: boolean;
  isAvailable?: boolean;
  sortOrder?: number;
}

export interface PricingFoodOptionGroup {
  id?: string;
  name: string;
  nameAm?: string;
  nameOm?: string;
  required?: boolean;
  minSelections?: number;
  maxSelections?: number;
  sortOrder?: number;
  isActive?: boolean;
  options?: PricingFoodOption[];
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
  optionGroups?: PricingFoodOptionGroup[];
}

export interface PricingItemInput {
  foodId: string;
  quantity: number;
  notes?: string;
  /** Client-selected option ids. Prices are always resolved server-side. */
  selectedOptionIds?: string[];
}

export interface PricedSelectedOption {
  groupId: string;
  groupName: string;
  groupNameAm?: string;
  groupNameOm?: string;
  optionId: string;
  optionName: string;
  optionNameAm?: string;
  optionNameOm?: string;
  priceDelta: number;
}

export interface PricedItem {
  foodId: string;
  name: string;
  nameAm?: string;
  nameOm?: string;
  basePrice: number;
  optionsPrice: number;
  selectedOptions: PricedSelectedOption[];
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

const optionKey = (group: PricingFoodOptionGroup, index: number, option?: PricingFoodOption, optionIndex?: number) => {
  const fallbackGroup = `group-${index}`;
  const groupId = group.id ? String(group.id) : fallbackGroup;
  if (option === undefined || optionIndex === undefined) return groupId;
  return option.id ? String(option.id) : `${groupId}-option-${optionIndex}`;
};

const resolveSelectedOptions = (
  food: PricingFood,
  selectedOptionIds: unknown
): { selectedOptions: PricedSelectedOption[]; optionsPrice: number } => {
  if (selectedOptionIds !== undefined && !Array.isArray(selectedOptionIds)) {
    throw new PricingError('INVALID_OPTIONS', 'Selected options must be a list');
  }
  const ids = ((selectedOptionIds as unknown[]) || []).map((value) => String(value));
  const seen = new Set<string>();
  for (const id of ids) {
    if (!id || seen.has(id)) {
      throw new PricingError('INVALID_OPTIONS', 'Duplicate or empty option selection');
    }
    seen.add(id);
  }

  const groups = (Array.isArray(food.optionGroups) ? food.optionGroups : [])
    .map((group, index) => ({
      group,
      index,
      groupId: optionKey(group, index),
      active: group.isActive !== false,
    }))
    .filter((entry) => entry.active)
    .sort((a, b) => (a.group.sortOrder ?? a.index) - (b.group.sortOrder ?? b.index));

  const resolved: {
    groupId: string;
    group: PricingFoodOptionGroup;
    option: PricingFoodOption;
    optionId: string;
    sortGroup: number;
    sortOption: number;
  }[] = [];
  const groupCounts = new Map<string, number>();

  for (const id of ids) {
    let found: (typeof resolved)[number] | undefined;
    for (const entry of groups) {
      const options = Array.isArray(entry.group.options) ? entry.group.options : [];
      for (let oi = 0; oi < options.length; oi++) {
        if (optionKey(entry.group, entry.index, options[oi], oi) === id) {
          found = {
            groupId: entry.groupId,
            group: entry.group,
            option: options[oi],
            optionId: id,
            sortGroup: entry.group.sortOrder ?? entry.index,
            sortOption: options[oi].sortOrder ?? oi,
          };
          break;
        }
      }
      if (found) break;
    }
    if (!found) {
      throw new PricingError(
        'INVALID_OPTIONS',
        `One of the selected options is not available for ${food.name}`
      );
    }
    if (found.option.isAvailable === false) {
      throw new PricingError(
        'OPTION_UNAVAILABLE',
        `${found.option.name} is not available for ${food.name}`,
        409
      );
    }
    groupCounts.set(found.groupId, (groupCounts.get(found.groupId) || 0) + 1);
    resolved.push(found);
  }

  for (const entry of groups) {
    const { group, groupId } = entry;
    const count = groupCounts.get(groupId) || 0;
    const minSelections = Math.max(
      group.required ? 1 : 0,
      Number.isFinite(Number(group.minSelections)) ? Number(group.minSelections) : 0
    );
    const configuredMax = Number(group.maxSelections);
    const maxSelections = Number.isFinite(configuredMax) && configuredMax > 0
      ? configuredMax
      : group.required
        ? 1
        : Math.max(1, (group.options || []).length);
    if (group.required && count === 0) {
      throw new PricingError(
        'OPTION_REQUIRED',
        `Choose an option for ${group.name}`,
        400
      );
    }
    if (count < minSelections) {
      throw new PricingError(
        'OPTION_MIN',
        `Choose at least ${minSelections} option${minSelections === 1 ? '' : 's'} for ${group.name}`,
        400
      );
    }
    if (count > maxSelections) {
      throw new PricingError(
        'OPTION_MAX',
        `Choose at most ${maxSelections} option${maxSelections === 1 ? '' : 's'} for ${group.name}`,
        400
      );
    }
  }

  const sorted = resolved.sort(
    (a, b) => a.sortGroup - b.sortGroup || a.sortOption - b.sortOption
  );
  const selectedOptions: PricedSelectedOption[] = sorted.map(
    ({ group, option, groupId, optionId }) => ({
      groupId,
      groupName: group.name,
      groupNameAm: group.nameAm,
      groupNameOm: group.nameOm,
      optionId,
      optionName: option.name,
      optionNameAm: option.nameAm,
      optionNameOm: option.nameOm,
      priceDelta: roundMoney(Math.max(0, Number(option.priceDelta) || 0)),
    })
  );
  const optionsPrice = roundMoney(
    selectedOptions.reduce((sum, option) => sum + option.priceDelta, 0)
  );
  return { selectedOptions, optionsPrice };
};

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

    const basePrice = roundMoney(Number(food.price) || 0);
    const { selectedOptions, optionsPrice } = resolveSelectedOptions(
      food,
      item.selectedOptionIds
    );
    const unitPrice = roundMoney(basePrice + optionsPrice);
    return {
      foodId: idOf(food._id ?? food.id),
      name: food.name,
      nameAm: food.nameAm,
      nameOm: food.nameOm,
      basePrice,
      optionsPrice,
      selectedOptions,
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
