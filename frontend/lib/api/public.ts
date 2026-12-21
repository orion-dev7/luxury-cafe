import { fetcher } from "./client";
import { Category, Food, Promotion, RestaurantSettings } from "@/types";

export interface PublicOrderItem {
  id?: string;
  foodId?: { title?: string; name?: string; price?: number } | string;
  name?: string;
  price?: number;
  unitPrice?: number;
  quantity?: number;
}

export interface PublicOrder {
  id: string;
  orderNumber: string;
  trackingCode?: string;
  customerName?: string;
  tableNumber?: number;
  tableId?: { tableNumber?: number };
  branchId?: string;
  items?: PublicOrderItem[];
  subtotal?: number;
  tax?: number;
  taxRate?: number;
  taxAmount?: number;
  total?: number;
  totalAmount?: number;
  status?: string;
  paymentStatus?: string;
  paymentMethod?: string;
  paymentBreakdown?: Array<{ method: string; amount: number }>;
  createdAt?: string;
}

export const publicApi = {
  getRestaurant: (branchId?: string) =>
    fetcher<RestaurantSettings>(
      `/api/menu/restaurant${branchId ? `?branchId=${branchId}` : ""}`,
    ),

  getCategories: (branchId?: string) =>
    fetcher<Category[]>(`/api/menu/categories${branchId ? `?branchId=${branchId}` : ""}`),

  getFoods: (categoryId?: string, branchId?: string) => {
    const params = new URLSearchParams();
    if (categoryId) params.append("categoryId", categoryId);
    if (branchId) params.append("branchId", branchId);
    const qs = params.toString();
    return fetcher<Food[]>(`/api/menu/foods${qs ? `?${qs}` : ""}`);
  },

  getFoodDetail: (foodId: string, branchId?: string) =>
    fetcher<Food>(
      `/api/menu/foods/${foodId}${branchId ? `?branchId=${branchId}` : ""}`,
    ),

  getPromotions: (branchId?: string) =>
    fetcher<Promotion[]>(`/api/menu/promotions${branchId ? `?branchId=${branchId}` : ""}`),

  trackMenuView: (branchId: string) =>
    fetcher<void>("/api/analytics/event", {
      method: "POST",
      body: JSON.stringify({ eventType: "QR_SCAN", branchId }),
    }),

  trackFoodView: (foodId: string, branchId: string) =>
    fetcher<void>("/api/analytics/event", {
      method: "POST",
      body: JSON.stringify({ eventType: "FOOD_VIEW", foodId, branchId }),
    }),

  callWaiter: (tableNumber: string) =>
    fetcher<void>("/api/waiter-call", {
      method: "POST",
      body: JSON.stringify({ tableNumber }),
    }),

  submitDraftOrder: (data: { tableNumber: number; branchId?: string; customerName?: string; phoneNumber?: string; items: { foodId: string; quantity: number }[] }) =>
    fetcher<PublicOrder>("/api/orders/draft", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  getOrderById: (orderId: string) =>
    fetcher<PublicOrder>(`/api/orders/${orderId}`),

  submitFeedback: (orderId: string, data: { rating: number; comment?: string }) =>
    fetcher<{ success: boolean }>(`/api/orders/${orderId}/feedback`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
};
