import { fetcher } from "./client";
import type {
  Category,
  CompleteMenuResponse,
  Food,
  OrderType,
  PublicBranch,
  PublicOrder,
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

export interface CreateOrderInput {
  branchId?: string;
  branchSlug?: string;
  orderType: OrderType;
  customerName: string;
  customerPhone?: string;
  tableId?: string;
  tableNumber?: number;
  deliveryAddress?: {
    line1: string;
    landmark?: string;
    phone?: string;
  };
  deliveryZoneName?: string;
  items: Array<{ foodId: string; quantity: number; notes?: string }>;
  notes?: string;
}

export const publicApi = {
  getBranches: () => fetcher<PublicBranch[]>("/api/menu/branches"),

  getMenu: (params?: { branchId?: string; slug?: string }) =>
    fetcher<CompleteMenuResponse>(
      `/api/menu${toQuery({ branchId: params?.branchId, slug: params?.slug })}`,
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

  /** Creates an AWAITING_PAYMENT order — never sent to the kitchen until paid. */
  createOrder: (input: CreateOrderInput) =>
    fetcher<PublicOrder>("/api/orders", {
      method: "POST",
      body: JSON.stringify(input),
    }),

  /** Customer order tracking by unguessable public token. */
  getOrder: (token: string) =>
    fetcher<PublicOrder>(`/api/orders/${encodeURIComponent(token)}`),
};
