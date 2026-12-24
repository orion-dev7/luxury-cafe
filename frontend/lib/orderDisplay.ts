import type { AdminOrderItem, SelectedOrderOption } from "@/types";

export type TranslateFn = (en: string, am?: string, om?: string) => string;

/** Localized display name for a selected order option snapshot. */
export function itemOptionName(
  option: SelectedOrderOption,
  t: TranslateFn,
): string {
  const fallback =
    option.optionName || option.optionNameAm || option.optionNameOm || "";
  return t(
    option.optionName || fallback,
    option.optionNameAm || option.optionName || fallback,
    option.optionNameOm || option.optionName || fallback,
  );
}

/** Comma-separated localized option names for an order item. */
export function itemOptionSummary(
  item: Pick<AdminOrderItem, "selectedOptions">,
  t: TranslateFn,
): string {
  if (!item.selectedOptions || item.selectedOptions.length === 0) return "";
  return item.selectedOptions.map((option) => itemOptionName(option, t)).join(", ");
}

/** Localized order item name. */
export function itemDisplayName(
  item: Pick<AdminOrderItem, "name" | "nameAm" | "nameOm">,
  t: TranslateFn,
): string {
  return t(
    item.name,
    item.nameAm || item.name,
    item.nameOm || item.name,
  );
}
