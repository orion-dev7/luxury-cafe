import type { LocalizedLabel } from "./labels";
import { normalizeSearch } from "./search";

export interface PaletteNavItem {
  id: string;
  href: string;
  label: LocalizedLabel;
  section?: LocalizedLabel;
  keywords?: readonly string[];
}

export interface PaletteBranchItem {
  id: string;
  name: LocalizedLabel;
  isAll?: boolean;
}

export interface PaletteFoodItem {
  id: string;
  branchId: string;
  categoryId?: string;
  name: string;
  nameAm?: string;
  nameOm?: string;
  categoryName?: string;
}

export interface PaletteOrderItem {
  id: string;
  branchId: string;
  orderNumber: string;
  customerName?: string;
  customerPhone?: string;
}

function queryTokens(query: string): string[] {
  const normalized = normalizeSearch(query);
  return normalized ? normalized.split(" ") : [];
}

function matchesTexts(query: string, texts: Array<string | undefined>): boolean {
  const tokens = queryTokens(query);
  if (tokens.length === 0) return true;
  const haystack = normalizeSearch(texts.filter(Boolean).join(" "));
  return tokens.every((token) => haystack.includes(token));
}

export function filterPaletteNav<T extends PaletteNavItem>(
  query: string,
  items: readonly T[],
): T[] {
  return items.filter((item) =>
    matchesTexts(query, [
      ...item.label,
      ...(item.section ?? []),
      item.href,
      ...(item.keywords ?? []),
    ]),
  );
}

export function filterPaletteBranches<T extends PaletteBranchItem>(
  query: string,
  branches: readonly T[],
): T[] {
  return branches.filter((branch) => matchesTexts(query, [...branch.name]));
}

export function filterPaletteFoods<T extends PaletteFoodItem>(
  query: string,
  foods: readonly T[],
): T[] {
  return foods.filter((food) =>
    matchesTexts(query, [
      food.name,
      food.nameAm,
      food.nameOm,
      food.categoryName,
    ]),
  );
}

const digitsOnly = (value: string): string => value.replace(/\D/g, "");

/** Convert a local 09xxxxxxxx / 07xxxxxxxx number to 2519xxxxxxxx form. */
function normalizePhoneDigits(value: string): string {
  const digits = digitsOnly(value);
  if (digits.length === 10 && digits.startsWith("0")) {
    return `251${digits.slice(1)}`;
  }
  return digits;
}

export function filterPaletteOrders<T extends PaletteOrderItem>(
  query: string,
  orders: readonly T[],
): T[] {
  const tokens = queryTokens(query);
  if (tokens.length === 0) return [];
  return orders.filter((order) => {
    const text = [order.orderNumber, order.customerName, order.customerPhone]
      .filter(Boolean)
      .join(" ");
    const normalized = normalizeSearch(text);
    if (tokens.every((token) => normalized.includes(token))) return true;
    const phoneDigits = normalizePhoneDigits(order.customerPhone ?? "");
    const orderDigits = digitsOnly(order.orderNumber);
    const numericTokens = tokens.filter((token) => /^\d+$/.test(token));
    if (numericTokens.length === 0) return false;
    return numericTokens.every((token) => {
      const normalizedToken = normalizePhoneDigits(token);
      return (
        phoneDigits.includes(token) ||
        phoneDigits.includes(normalizedToken) ||
        orderDigits.includes(token) ||
        normalized.includes(token)
      );
    });
  });
}

/** Wrap-around roving selection index for the arrow-key result list. */
export function nextPaletteIndex(
  current: number,
  delta: number,
  total: number,
): number {
  if (total <= 0) return -1;
  if (current < 0) {
    return delta < 0 ? total - 1 : 0;
  }
  return (((current + delta) % total) + total) % total;
}

export function clampPaletteIndex(index: number, total: number): number {
  if (total <= 0) return -1;
  if (index < 0) return 0;
  if (index >= total) return total - 1;
  return index;
}
