export const CHECKOUT_MEMORY_STORAGE_KEY = "digital_menu_checkout_memory";

export interface CheckoutMemory {
  customerName: string;
  customerPhone: string;
  deliveryZoneName: string;
  deliveryLine1: string;
  deliveryLandmark: string;
}

const LIMITS = {
  customerName: 120,
  customerPhone: 20,
  deliveryZoneName: 120,
  deliveryLine1: 300,
  deliveryLandmark: 200,
} as const;

function cleanField(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

/** Normalise an untrusted stored record, returning null when nothing was saved. */
export function normalizeCheckoutMemory(value: unknown): CheckoutMemory | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const memory: CheckoutMemory = {
    customerName: cleanField(record.customerName, LIMITS.customerName),
    customerPhone: cleanField(record.customerPhone, LIMITS.customerPhone),
    deliveryZoneName: cleanField(
      record.deliveryZoneName,
      LIMITS.deliveryZoneName,
    ),
    deliveryLine1: cleanField(record.deliveryLine1, LIMITS.deliveryLine1),
    deliveryLandmark: cleanField(
      record.deliveryLandmark,
      LIMITS.deliveryLandmark,
    ),
  };
  const hasAny = Object.values(memory).some((field) => field.length > 0);
  return hasAny ? memory : null;
}

/**
 * Drop a remembered delivery zone that is no longer offered by the active
 * branch, keeping the rest of the remembered customer details.
 */
export function filterCheckoutMemoryZones(
  memory: CheckoutMemory | null,
  zoneNames: readonly string[],
): CheckoutMemory | null {
  if (!memory || !memory.deliveryZoneName) return memory;
  if (zoneNames.includes(memory.deliveryZoneName)) return memory;
  return { ...memory, deliveryZoneName: "" };
}

/** Read remembered customer details, ignoring corrupt or unavailable storage. */
export function loadCheckoutMemory(): CheckoutMemory | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CHECKOUT_MEMORY_STORAGE_KEY);
    if (!raw) return null;
    return normalizeCheckoutMemory(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

/** Persist customer details for the next checkout visit. */
export function saveCheckoutMemory(
  input: Partial<CheckoutMemory>,
): CheckoutMemory | null {
  if (typeof window === "undefined") return null;
  const memory = normalizeCheckoutMemory(input);
  if (!memory) return null;
  try {
    window.localStorage.setItem(
      CHECKOUT_MEMORY_STORAGE_KEY,
      JSON.stringify(memory),
    );
  } catch {
    // Storage unavailable — checkout still works for this session.
  }
  return memory;
}

export function clearCheckoutMemory(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(CHECKOUT_MEMORY_STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
}
