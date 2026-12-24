import type { Food } from "@/types";
import { getActiveOptionGroups } from "@/lib/menu";

export interface CartSelectedOption {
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

export interface CartPricedLike {
  unitPrice: number;
  quantity: number;
}

const roundMoney = (value: number) =>
  Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;

export function normalizeNotes(notes: unknown): string {
  return typeof notes === "string" ? notes.trim().replace(/\s+/g, " ") : "";
}

/**
 * Stable cart line identity: food + sorted option ids + normalized notes.
 * Two identical configurations merge into one line; differing options or
 * notes stay separate lines.
 */
export function cartLineKey(
  foodId: string,
  optionIds: readonly string[] = [],
  notes?: string,
): string {
  const sortedOptions = [...new Set(optionIds.map(String))].sort();
  return `${foodId}|${sortedOptions.join(",")}|${normalizeNotes(notes)}`;
}

export function computeUnitPrice(
  basePrice: number,
  selectedOptions: readonly { priceDelta?: number }[] = [],
): number {
  const base = Number.isFinite(basePrice) ? basePrice : 0;
  const delta = selectedOptions.reduce(
    (sum, option) =>
      sum + (Number.isFinite(option.priceDelta) ? Number(option.priceDelta) : 0),
    0,
  );
  return roundMoney(base + Math.max(0, delta));
}

export function cartTotals(items: readonly CartPricedLike[]): {
  totalItems: number;
  totalAmount: number;
} {
  let totalItems = 0;
  let totalAmount = 0;
  for (const item of items) {
    const quantity = Number.isFinite(item.quantity) ? item.quantity : 0;
    const unitPrice = Number.isFinite(item.unitPrice) ? item.unitPrice : 0;
    totalItems += quantity;
    totalAmount += unitPrice * quantity;
  }
  return { totalItems, totalAmount: roundMoney(totalAmount) };
}

/**
 * Resolve selected option ids into ordered snapshots stored on the cart line.
 * Unknown/inactive/unavailable ids are ignored here (server validates too).
 */
export function buildSelectedOptions(
  food: Food,
  selectedOptionIds: readonly string[],
): CartSelectedOption[] {
  const selected = new Set(selectedOptionIds);
  const snapshots: CartSelectedOption[] = [];
  for (const group of getActiveOptionGroups(food)) {
    for (const option of group.options) {
      if (!selected.has(option.id)) continue;
      snapshots.push({
        groupId: group.id,
        groupName: group.name,
        groupNameAm: group.nameAm,
        groupNameOm: group.nameOm,
        optionId: option.id,
        optionName: option.name,
        optionNameAm: option.nameAm,
        optionNameOm: option.nameOm,
        priceDelta: roundMoney(Math.max(0, Number(option.priceDelta) || 0)),
      });
    }
  }
  return snapshots;
}

export function optionIdsFromSnapshots(
  options: readonly CartSelectedOption[] | undefined,
): string[] {
  return (options ?? []).map((option) => option.optionId);
}

/**
 * Client-side snapshot of the persisted cart (tolerant of legacy entries that
 * predate options, and of corrupt localStorage payloads).
 */
export function normalizeStoredCart(raw: unknown): Array<{
  id: string;
  lineKey: string;
  food: Food;
  quantity: number;
  notes?: string;
  selectedOptions: CartSelectedOption[];
  unitPrice: number;
}> {
  if (!Array.isArray(raw)) return [];
  const out: Array<{
    id: string;
    lineKey: string;
    food: Food;
    quantity: number;
    notes?: string;
    selectedOptions: CartSelectedOption[];
    unitPrice: number;
  }> = [];
  raw.forEach((entry, index) => {
    if (!entry || typeof entry !== "object") return;
    const record = entry as Record<string, unknown>;
    const food = record.food as Food | undefined;
    if (!food || typeof food !== "object" || typeof food.id !== "string") return;
    const quantity = Math.max(
      1,
      Math.floor(Number.isFinite(Number(record.quantity)) ? Number(record.quantity) : 1),
    );
    const selectedOptions = Array.isArray(record.selectedOptions)
      ? (record.selectedOptions as CartSelectedOption[]).filter(
          (option) =>
            option &&
            typeof option.optionId === "string" &&
            typeof option.optionName === "string",
        )
      : [];
    const notes = normalizeNotes(record.notes) || undefined;
    const unitPrice =
      typeof record.unitPrice === "number" && Number.isFinite(record.unitPrice)
        ? record.unitPrice
        : computeUnitPrice(food.price, selectedOptions);
    const lineKey =
      typeof record.lineKey === "string" && record.lineKey
        ? record.lineKey
        : cartLineKey(
            food.id,
            optionIdsFromSnapshots(selectedOptions),
            notes,
          );
    const id =
      typeof record.id === "string" && record.id
        ? record.id
        : `line-${index}-${food.id}-${Date.now().toString(36)}`;
    out.push({
      id,
      lineKey,
      food,
      quantity,
      notes,
      selectedOptions,
      unitPrice,
    });
  });
  return out;
}
