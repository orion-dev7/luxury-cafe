import type { Food, OrderQuote, OrderType } from "@/types";
import { buildSelectedOptions, computeUnitPrice } from "@/lib/cart";
import { isFoodSoldOut, validateOptionSelection } from "@/lib/menu";

export type CheckoutField =
  | "orderType"
  | "tableNumber"
  | "deliveryZoneName"
  | "deliveryLine1"
  | "customerName"
  | "customerPhone"
  | "items"
  | "quote";

export type CheckoutFieldError =
  | "branchClosed"
  | "deliveryDisabled"
  | "zoneRequired"
  | "addressRequired"
  | "addressTooShort"
  | "tableRequired"
  | "tableInvalid"
  | "nameRequired"
  | "nameTooShort"
  | "phoneRequired"
  | "phoneInvalid"
  | "itemsEmpty"
  | "itemsChanged"
  | "minOrder"
  | "quotePending"
  | "quoteError"
  | "serverGeneric";

export type CheckoutFieldErrors = Partial<
  Record<CheckoutField, CheckoutFieldError>
>;

export const CHECKOUT_FIELD_ORDER: readonly CheckoutField[] = [
  "orderType",
  "tableNumber",
  "deliveryZoneName",
  "deliveryLine1",
  "customerName",
  "customerPhone",
  "items",
  "quote",
];

export const CHECKOUT_FIELD_IDS: Record<CheckoutField, string> = {
  orderType: "checkout-order-type",
  tableNumber: "checkout-table",
  deliveryZoneName: "delivery-zone",
  deliveryLine1: "delivery-line1",
  customerName: "customer-name",
  customerPhone: "customer-phone",
  items: "checkout-items",
  quote: "checkout-summary",
};

/* ─── Phone input mask + validation ─────────────────────────────────────── */

export function stripPhoneDigits(value: unknown): string {
  return typeof value === "string" ? value.replace(/\D/g, "") : "";
}

/**
 * Format common Ethiopian mobile input as the customer types:
 *  - local: 0911 234 567
 *  - international: +251 911 234 567
 *  - bare mobile (9/7…): prefixed as 09… / 07…
 */
export function formatPhoneInput(value: string): string {
  const raw = typeof value === "string" ? value.trimStart() : "";
  const digits = raw.replace(/\D/g, "");
  if (!digits) return raw.startsWith("+") ? "+" : "";

  if (raw.startsWith("+") || digits.startsWith("251")) {
    const subscriber = (
      digits.startsWith("251") ? digits.slice(3) : digits
    ).slice(0, 9);
    const groups = [
      subscriber.slice(0, 3),
      subscriber.slice(3, 6),
      subscriber.slice(6, 9),
    ].filter(Boolean);
    return ["+251", ...groups].join(" ");
  }

  let local = digits;
  if (local.startsWith("0")) {
    local = local.slice(0, 10);
  } else if (local.startsWith("7") || local.startsWith("9")) {
    local = `0${local}`.slice(0, 10);
  } else {
    local = local.slice(0, 10);
  }
  const groups = [
    local.slice(0, 4),
    local.slice(4, 7),
    local.slice(7, 10),
  ].filter(Boolean);
  return groups.join(" ");
}

/** True for Ethiopian mobile shapes accepted by the backend normalizer. */
export function isValidPhone(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const digits = value.replace(/\D/g, "");
  if (!digits) return false;
  if (digits.startsWith("251")) return /^251[79]\d{8}$/.test(digits);
  if (digits.startsWith("0")) return /^0[79]\d{8}$/.test(digits);
  return /^[79]\d{8}$/.test(digits);
}

export function isValidTableNumber(value: string): boolean {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return false;
  const parsed = Number(trimmed);
  return Number.isInteger(parsed) && parsed >= 1;
}

/* ─── Inline validation ─────────────────────────────────────────────────── */

export interface CheckoutValidationInput {
  customerName: string;
  customerPhone: string;
  orderType: OrderType;
  tableNumber: string;
  hasTableToken?: boolean;
  deliveryEnabled: boolean;
  zoneNames: readonly string[];
  deliveryZoneName: string;
  deliveryLine1: string;
  itemCount: number;
}

export function validateCheckout(
  input: CheckoutValidationInput,
): CheckoutFieldErrors {
  const errors: CheckoutFieldErrors = {};

  const name = input.customerName.trim();
  if (!name) errors.customerName = "nameRequired";
  else if (name.length < 2) errors.customerName = "nameTooShort";

  const phone = input.customerPhone.trim();
  const phoneOptional =
    input.orderType === "DINE_IN" && Boolean(input.hasTableToken);
  if (!phone) {
    if (!phoneOptional) errors.customerPhone = "phoneRequired";
  } else if (!isValidPhone(phone)) {
    errors.customerPhone = "phoneInvalid";
  }

  if (input.orderType === "DINE_IN") {
    const hasToken = Boolean(input.hasTableToken);
    if (!hasToken && !input.tableNumber.trim()) {
      errors.tableNumber = "tableRequired";
    } else if (!hasToken && !isValidTableNumber(input.tableNumber)) {
      errors.tableNumber = "tableInvalid";
    }
  }

  if (input.orderType === "DELIVERY") {
    if (!input.deliveryEnabled) {
      errors.orderType = "deliveryDisabled";
    } else {
      if (
        !input.deliveryZoneName ||
        !input.zoneNames.includes(input.deliveryZoneName)
      ) {
        errors.deliveryZoneName = "zoneRequired";
      }
      const line = input.deliveryLine1.trim();
      if (!line) errors.deliveryLine1 = "addressRequired";
      else if (line.length < 5) errors.deliveryLine1 = "addressTooShort";
    }
  }

  if (input.itemCount <= 0) errors.items = "itemsEmpty";
  return errors;
}

export function firstInvalidCheckoutField(
  errors: CheckoutFieldErrors,
): CheckoutField | null {
  for (const field of CHECKOUT_FIELD_ORDER) {
    if (errors[field]) return field;
  }
  return null;
}

/**
 * Order creation must wait for a fresh server quote. While the quote is still
 * loading (or refetching for changed items) it blocks with `quotePending`;
 * otherwise a quote failure blocks with its mapped error code.
 */
export function resolveQuoteGateError(
  quotePending: boolean,
  quoteErrorCode: CheckoutFieldError | null,
): CheckoutFieldError | null {
  if (quotePending) return "quotePending";
  return quoteErrorCode;
}

/* ─── Local estimate while the server quote loads ───────────────────────── */

export interface LocalQuoteInput {
  subtotal: number;
  itemCount: number;
  deliveryFee?: number;
  zoneName?: string;
  taxRate?: number;
}

const roundMoney = (value: number) =>
  Math.round(((Number.isFinite(value) ? value : 0) + Number.EPSILON) * 100) /
  100;

/**
 * Build an instant, VAT-inclusive estimate from the local cart. The server
 * quote remains the source of truth when it arrives, and order creation always
 * re-prices on the server; this only prevents blocking the UI on a refetch.
 */
export function calculateLocalQuote(input: LocalQuoteInput): OrderQuote {
  const subtotal = roundMoney(input.subtotal);
  const deliveryFee = roundMoney(
    Math.max(
      0,
      typeof input.deliveryFee === "number" && Number.isFinite(input.deliveryFee)
        ? input.deliveryFee
        : 0,
    ),
  );
  const total = roundMoney(subtotal + deliveryFee);
  const taxRate =
    typeof input.taxRate === "number" && Number.isFinite(input.taxRate)
      ? Math.max(0, input.taxRate)
      : 15;
  const vat = roundMoney((total * taxRate) / (100 + taxRate));
  const net = roundMoney(total - vat);
  const itemCount =
    typeof input.itemCount === "number" && Number.isFinite(input.itemCount)
      ? Math.max(0, Math.round(input.itemCount))
      : 0;
  return {
    subtotal,
    vat,
    net,
    deliveryFee,
    total,
    zoneName: input.zoneName?.trim() || undefined,
    taxRate,
    itemCount,
  };
}

/* ─── Server error mapping ──────────────────────────────────────────────── */

export interface CheckoutServerErrorLike {
  message?: string;
  code?: string;
  status?: number;
}

export interface MappedCheckoutError {
  field: CheckoutField | null;
  code: CheckoutFieldError;
}

export function mapCheckoutServerError(
  error: CheckoutServerErrorLike,
): MappedCheckoutError {
  const code = String(error.code ?? "").toUpperCase();
  const message = String(error.message ?? "").toLowerCase();

  switch (code) {
    case "FOOD_SOLD_OUT":
    case "FOOD_NOT_FOUND":
    case "INVALID_OPTIONS":
    case "OPTION_REQUIRED":
    case "OPTION_MIN":
    case "OPTION_MAX":
    case "OPTION_UNAVAILABLE":
    case "CROSS_BRANCH":
    case "NO_ITEMS":
    case "INVALID_QUANTITY":
      return { field: "items", code: "itemsChanged" };
    case "MIN_ORDER":
      return { field: "items", code: "minOrder" };
    case "INVALID_ZONE":
      return { field: "deliveryZoneName", code: "zoneRequired" };
    case "DELIVERY_DISABLED":
      return { field: "orderType", code: "deliveryDisabled" };
    default:
      break;
  }

  if (message.includes("not accepting") || message.includes("closed")) {
    return { field: null, code: "branchClosed" };
  }
  if (
    message.includes("option") ||
    message.includes("sold out") ||
    message.includes("no longer available") ||
    message.includes("not available")
  ) {
    return { field: "items", code: "itemsChanged" };
  }
  if (message.includes("minimum order") || message.includes("minimum")) {
    return { field: "items", code: "minOrder" };
  }
  if (message.includes("delivery zone") || message.includes("zone")) {
    return { field: "deliveryZoneName", code: "zoneRequired" };
  }
  if (message.includes("address")) {
    return { field: "deliveryLine1", code: "addressRequired" };
  }
  if (message.includes("table")) {
    return { field: "tableNumber", code: "tableRequired" };
  }
  if (message.includes("phone")) {
    return { field: "customerPhone", code: "phoneInvalid" };
  }
  if (message.includes("name")) {
    return { field: "customerName", code: "nameRequired" };
  }
  return { field: null, code: "serverGeneric" };
}

/* ─── Cart vs live-menu checks (sold out / changed price or options) ────── */

export interface CheckoutCartLineLike {
  id: string;
  food: Food;
  quantity: number;
  unitPrice: number;
  selectedOptions?: ReadonlyArray<{ optionId: string }>;
}

export type CartMenuIssue =
  | {
      kind: "unavailable";
      lineId: string;
      name: string;
      nameAm?: string;
      nameOm?: string;
    }
  | {
      kind: "options_changed";
      lineId: string;
      name: string;
      nameAm?: string;
      nameOm?: string;
    }
  | {
      kind: "price_changed";
      lineId: string;
      name: string;
      nameAm?: string;
      nameOm?: string;
      previousUnitPrice: number;
      currentUnitPrice: number;
    };

/**
 * Compare persisted cart lines with the latest branch menu. The server remains
 * the source of truth for totals; these notices explain why the quote changed.
 */
export function analyzeCartAgainstMenu(
  cart: readonly CheckoutCartLineLike[],
  foods: readonly Food[],
): CartMenuIssue[] {
  const byId = new Map(foods.map((food) => [food.id, food]));
  const issues: CartMenuIssue[] = [];

  for (const line of cart) {
    const current = byId.get(line.food.id);
    const identity = {
      lineId: line.id,
      name: current?.name ?? line.food.name,
      nameAm: current?.nameAm ?? line.food.nameAm,
      nameOm: current?.nameOm ?? line.food.nameOm,
    };
    if (!current || isFoodSoldOut(current)) {
      issues.push({ kind: "unavailable", ...identity });
      continue;
    }

    const optionIds = (line.selectedOptions ?? []).map(
      (option) => option.optionId,
    );
    const validation = validateOptionSelection(current, optionIds);
    if (!validation.valid) {
      issues.push({ kind: "options_changed", ...identity });
      continue;
    }

    const currentUnitPrice = computeUnitPrice(
      current.price,
      buildSelectedOptions(current, optionIds),
    );
    if (Math.abs(currentUnitPrice - line.unitPrice) > 0.009) {
      issues.push({
        kind: "price_changed",
        ...identity,
        previousUnitPrice: line.unitPrice,
        currentUnitPrice,
      });
    }
  }

  return issues;
}
