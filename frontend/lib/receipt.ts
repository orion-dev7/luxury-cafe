import type {
  OrderStatus,
  OrderType,
  PaymentStatus,
  PrintProfile,
  PublicOrder,
} from "@/types";

export type ReceiptItemLanguage = "en" | "am" | "om";

export interface ReceiptNamedItem {
  name: string;
  nameAm?: string;
  nameOm?: string;
}

export interface ReceiptNamedOption {
  optionName: string;
  optionNameAm?: string;
  optionNameOm?: string;
}

export interface ReceiptItemView {
  id: string;
  name: string;
  nameAm?: string;
  nameOm?: string;
  quantity: number;
  subtotal: number;
  selectedOptions?: ReceiptNamedOption[];
  notes?: string;
}

export interface ReceiptBranchView {
  name?: string;
  nameAm?: string;
  nameOm?: string;
  address?: string;
  phone?: string;
  tin?: string;
  logoUrl?: string | null;
  taxRate?: number;
  printProfile?: PrintProfile | null;
}

/** Shared view model rendered by both the thermal receipt and settings preview. */
export interface ReceiptOrderView {
  orderNumber: string;
  createdAt: string | number | Date;
  orderType: OrderType;
  tableNumber?: number;
  customerName: string;
  customerPhone?: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  items: ReceiptItemView[];
  subtotal: number;
  deliveryFee: number;
  net?: number;
  vat: number;
  taxRate?: number;
  total: number;
  notes?: string;
  branch?: ReceiptBranchView | null;
}

/** Net amount excluding VAT, derived from the VAT-inclusive total. */
export function receiptNetTotal(total: number, vat: number): number {
  const safeTotal = Number.isFinite(total) ? total : 0;
  const safeVat = Number.isFinite(vat) ? vat : 0;
  return Math.max(0, Math.round((safeTotal - safeVat) * 100) / 100);
}

/** Pick an item name in the branch's configured receipt language. */
export function selectReceiptItemName(
  item: ReceiptNamedItem,
  language: ReceiptItemLanguage,
): string {
  if (language === "am") return item.nameAm || item.name;
  if (language === "om") return item.nameOm || item.name;
  return item.name;
}

/** Pick a selected option's name in the configured receipt language. */
export function selectReceiptOptionName(
  option: ReceiptNamedOption,
  language: ReceiptItemLanguage,
): string {
  if (language === "am") return option.optionNameAm || option.optionName;
  if (language === "om") return option.optionNameOm || option.optionName;
  return option.optionName;
}

/** Only 58mm and 80mm paper widths are supported; anything else falls back to 80mm. */
export function receiptPaperWidth(
  profile?: Pick<PrintProfile, "paperWidth"> | null,
): 58 | 80 {
  return profile?.paperWidth === 58 ? 58 : 80;
}

export function buildReceiptOrderView(order: PublicOrder): ReceiptOrderView {
  return {
    orderNumber: order.orderNumber,
    createdAt: order.createdAt,
    orderType: order.orderType,
    tableNumber: order.tableNumber,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    status: order.status,
    paymentStatus: order.paymentStatus,
    items: order.items,
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    net: order.net,
    vat: order.vat,
    taxRate: order.taxRate,
    total: order.total,
    notes: order.notes,
    branch: order.branch,
  };
}
