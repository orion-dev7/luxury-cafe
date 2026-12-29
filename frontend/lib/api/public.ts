import { ApiError, fetcher, mapObjectId, resolveApiBaseUrl } from "./client";
import type {
  Category,
  CompleteMenuResponse,
  Food,
  OrderQuote,
  OrderType,
  PublicBranch,
  PublicOrder,
  ResolvedTable,
  RestaurantSettings,
} from "@/types";

type QueryValue = string | number | boolean | undefined | null;

function toQuery(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

export interface CreateOrderItemInput {
  foodId: string;
  quantity: number;
  notes?: string;
  /** Option ids within the food's option groups; server owns all pricing. */
  selectedOptionIds?: string[];
}

export interface QuoteOrderInput {
  branchId?: string;
  branchSlug?: string;
  orderType: OrderType;
  deliveryZoneName?: string;
  items: CreateOrderItemInput[];
}

export interface CreateOrderInput extends QuoteOrderInput {
  customerName: string;
  customerPhone?: string;
  tableId?: string;
  tableNumber?: number;
  /** Raw table QR token resolved server-side (preferred over tableNumber). */
  tableToken?: string;
  deliveryAddress?: {
    line1: string;
    landmark?: string;
    phone?: string;
  };
  notes?: string;
  /** Client-generated idempotency key: retries return the same order. */
  clientRequestId?: string;
}

export interface SubmitPaymentInput {
  bank: string;
  reference: string;
  phone?: string;
  screenshot?: File | null;
}

export interface MenuFetchResult {
  menu: CompleteMenuResponse | null;
  etag: string | null;
  notModified: boolean;
}

/** Fetch the branch menu with ETag support (returns notModified on 304). */
export async function fetchMenu(
  params?: { branchId?: string; slug?: string },
  options?: { ifNoneMatch?: string },
): Promise<MenuFetchResult> {
  const headers = new Headers();
  if (options?.ifNoneMatch) headers.set("If-None-Match", options.ifNoneMatch);

  const response = await fetch(
    `${resolveApiBaseUrl()}/api/menu${toQuery({
      branchId: params?.branchId,
      slug: params?.slug,
    })}`,
    { headers, cache: "no-store" },
  );

  if (response.status === 304) {
    return {
      menu: null,
      etag: response.headers.get("etag"),
      notModified: true,
    };
  }

  if (!response.ok) {
    let message = "Could not load the menu";
    try {
      const errorData = await response.json();
      if (typeof errorData?.message === "string") message = errorData.message;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(message, response.status);
  }

  const json = await response.json();
  const menu = mapObjectId(
    json && typeof json === "object" && "data" in json ? json.data : json,
  ) as CompleteMenuResponse;

  return {
    menu,
    etag: response.headers.get("etag"),
    notModified: false,
  };
}

export const publicApi = {
  getBranches: () => fetcher<PublicBranch[]>("/api/menu/branches"),

  getMenu: async (params?: { branchId?: string; slug?: string }) => {
    const result = await fetchMenu(params);
    return result.menu as CompleteMenuResponse;
  },

  /** Resolve a table QR token (from /b/<slug>?t=<token>) to a branch table. */
  resolveTable: (slug: string, token: string) =>
    fetcher<ResolvedTable>(
      `/api/menu/table${toQuery({ slug, t: token })}`,
    ),

  getRestaurant: (branchId?: string) =>
    fetcher<RestaurantSettings>(
      `/api/menu/restaurant${toQuery({ branchId })}`,
    ),

  getCategories: (branchId?: string) =>
    fetcher<Category[]>(`/api/menu/categories${toQuery({ branchId })}`),

  getFoods: (params?: {
    branchId?: string;
    categoryId?: string;
    search?: string;
    availability?: boolean;
  }) =>
    fetcher<Food[]>(
      `/api/menu/foods${toQuery({
        branchId: params?.branchId,
        categoryId: params?.categoryId,
        search: params?.search,
        availability: params?.availability ? "true" : undefined,
      })}`,
    ),

  getFoodDetail: (foodId: string, branchId?: string) =>
    fetcher<Food>(
      `/api/menu/foods/${foodId}${toQuery({ branchId })}`,
    ),

  /** Server-quoted totals (VAT-inclusive, delivery fee and zone minimum). */
  quoteOrder: (input: QuoteOrderInput) =>
    fetcher<OrderQuote>("/api/public/orders/quote", {
      method: "POST",
      body: JSON.stringify(input),
    }),

  /** Creates an AWAITING_PAYMENT order — never sent to the kitchen until paid. */
  createOrder: (input: CreateOrderInput) =>
    fetcher<PublicOrder>("/api/public/orders", {
      method: "POST",
      body: JSON.stringify(input),
    }),

  /** Customer order tracking by unguessable public token. */
  getOrder: (token: string) =>
    fetcher<PublicOrder>(`/api/public/orders/${encodeURIComponent(token)}`),

  /**
   * Cancel an unpaid order immediately, or ask the branch to review a
   * cancellation for an order with money involved.
   */
  requestCancel: (token: string, note?: string) =>
    fetcher<PublicOrder>(
      `/api/public/orders/${encodeURIComponent(token)}/cancel-request`,
      {
        method: "POST",
        body: JSON.stringify(note?.trim() ? { note: note.trim() } : {}),
      },
    ),

  /** Withdraw a pending cancellation request — the order stays active. */
  withdrawCancel: (token: string) =>
    fetcher<PublicOrder>(
      `/api/public/orders/${encodeURIComponent(token)}/cancel-request/withdraw`,
      {
        method: "POST",
        body: JSON.stringify({}),
      },
    ),

  /** Submit a transaction reference (+ optional receipt screenshot) for verification. */
  submitPayment: (token: string, input: SubmitPaymentInput) => {
    const form = new FormData();
    form.append("bank", input.bank);
    form.append("reference", input.reference);
    if (input.phone?.trim()) form.append("phone", input.phone.trim());
    if (input.screenshot) form.append("screenshot", input.screenshot);
    return fetcher<PublicOrder>(
      `/api/public/orders/${encodeURIComponent(token)}/payment`,
      { method: "POST", body: form },
    );
  },
};
