export interface NormalizedOrderItem {
  key: string;
  name: string;
  price: number;
  quantity: number;
  total: number;
}

export interface NormalizedOrder {
  id: string;
  orderNumber: string;
  trackingCode?: string;
  customerName: string;
  tableNumber: string;
  branchId?: string;
  items: NormalizedOrderItem[];
  subtotal: number;
  tax: number;
  taxRate?: number;
  total: number;
  status: string;
  paymentStatus: string;
  createdAt: string;
}

interface RawOrderItem {
  id?: string;
  foodId?: { title?: string; name?: string; price?: number } | string;
  name?: string;
  price?: number;
  unitPrice?: number;
  quantity?: number;
}

export interface RawPublicOrder {
  id?: string;
  _id?: string;
  orderNumber?: string;
  trackingCode?: string;
  customerName?: string;
  tableNumber?: number;
  tableId?: { tableNumber?: number };
  branchId?: string;
  items?: RawOrderItem[];
  subtotal?: number;
  tax?: number;
  taxRate?: number;
  taxAmount?: number;
  total?: number;
  totalAmount?: number;
  status?: string;
  paymentStatus?: string;
  paymentMethod?: string;
  paymentBreakdown?: unknown[];
  createdAt?: string;
}

const toNumber = (value: unknown, fallback = 0): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

export function normalizePublicOrder(raw: RawPublicOrder): NormalizedOrder {
  const id: string = typeof raw?.id === "string" ? raw.id : String(raw?._id ?? "");

  const items: NormalizedOrderItem[] = (raw?.items ?? []).map(
    (item, index) => {
      const food = item?.foodId && typeof item.foodId === "object" ? item.foodId : {};
      const name = food.title || food.name || item?.name || "Item";
      const price = toNumber(food.price ?? item?.unitPrice ?? item?.price);
      const quantity = toNumber(item?.quantity, 1);
      return {
        key: `${item?.id ?? index}-${index}`,
        name,
        price,
        quantity,
        total: price * quantity,
      };
    },
  );

  const subtotal = toNumber(raw?.subtotal ?? items.reduce((s, i) => s + i.total, 0));
  const tax = toNumber(raw?.tax ?? raw?.taxAmount);
  const total = toNumber(raw?.total ?? raw?.totalAmount ?? subtotal + tax);
  const taxRate = raw?.taxRate != null ? Number(raw.taxRate) : undefined;

  const paid =
    raw?.paymentMethod != null ||
    (Array.isArray(raw?.paymentBreakdown) && raw.paymentBreakdown.length > 0) ||
    raw?.paymentStatus === "Paid";
  const paymentStatus = raw?.paymentStatus ?? (paid ? "Paid" : "Pending");

  const table =
    raw?.tableId && typeof raw.tableId === "object"
      ? raw.tableId.tableNumber
      : raw?.tableNumber;

  return {
    id,
    orderNumber: raw?.orderNumber ?? `#${id.slice(-5).toUpperCase()}`,
    trackingCode: raw?.trackingCode,
    customerName: raw?.customerName ?? "",
    tableNumber: table != null ? String(table) : "—",
    branchId: raw?.branchId,
    items,
    subtotal,
    tax,
    taxRate,
    total,
    status: raw?.status ?? "DRAFT",
    paymentStatus,
    createdAt:
      typeof raw?.createdAt === "string"
        ? raw.createdAt
        : new Date().toISOString(),
  };
}