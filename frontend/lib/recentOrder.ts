export const RECENT_ORDER_STORAGE_KEY = "digital_menu_recent_order";

export interface RecentOrder {
  /** Public order token used by /order/[token]. */
  token: string;
  orderNumber?: string;
  branchId?: string;
  total?: number;
  createdAt?: string;
  savedAt?: number;
}

function isRecentOrder(value: unknown): value is RecentOrder {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return typeof record.token === "string" && record.token.trim().length > 0;
}

/** Persist the most recent order so the customer can return to tracking. */
export function saveRecentOrder(input: RecentOrder): RecentOrder | null {
  if (typeof window === "undefined") return null;
  const token = input?.token?.trim();
  if (!token) return null;
  const record: RecentOrder = {
    token,
    orderNumber: input.orderNumber,
    branchId: input.branchId,
    total: input.total,
    createdAt: input.createdAt,
    savedAt: Date.now(),
  };
  try {
    localStorage.setItem(RECENT_ORDER_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Storage unavailable — tracking links remain optional.
  }
  return record;
}

/** Read the last tracked order, ignoring corrupt or incomplete records. */
export function getRecentOrder(): RecentOrder | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(RECENT_ORDER_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecentOrder(parsed)) return null;
    return { ...parsed, token: parsed.token.trim() };
  } catch {
    return null;
  }
}

export function clearRecentOrder(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(RECENT_ORDER_STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
}
