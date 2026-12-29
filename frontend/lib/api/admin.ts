import { fetcher, ApiError } from "./client";
import type {
  AdminOrder,
  AdminOrderItem,
  AdminUser,
  Allergen,
  AuthResponse,
  Branch,
  Category,
  DashboardData,
  DeliveryZone,
  Food,
  FoodOptionGroup,
  DeliveryStatus,
  NotificationChannel,
  NotificationChannelStatus,
  NotificationEventItem,
  NotificationEventsResponse,
  NotificationItem,
  NotificationsResponse,
  OpeningHour,
  PushConfig,
  TelegramPairingCode,
  OrderStatus,
  OrderType,
  PaymentAccount,
  ReportsData,
  RestaurantSettings,
  SocialLink,
  Staff,
  Table,
  TableQrSheet,
  UserRole,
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

function resolveApiBaseUrl(): string {
  let baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001";
  if (
    typeof window !== "undefined" &&
    window.location.hostname !== "localhost" &&
    baseUrl.includes("localhost")
  ) {
    baseUrl = baseUrl.replace("localhost", window.location.hostname);
  }
  return baseUrl;
}

/* ─── Auth ──────────────────────────────────────────────────────────── */

export interface LoginInput {
  email: string;
  password: string;
}

export interface StaffInput {
  name: string;
  email: string;
  password?: string;
  role?: UserRole;
  branchIds?: string[];
  isActive?: boolean;
}

/* ─── Branches ──────────────────────────────────────────────────────── */

export interface BranchInput {
  name: string;
  nameAm?: string;
  nameOm?: string;
  tin?: string;
  slug?: string;
  description?: string;
  address?: string;
  phone?: string;
  email?: string;
  websiteUrl?: string;
  taxRate?: number;
  operatingHours?: string;
  isOpen?: boolean;
  isAcceptingOrders?: boolean;
  isActive?: boolean;
  settings?: {
    logoUrl?: string;
    primaryColor?: string;
    secondaryColor?: string;
    bannerUrl?: string;
    printProfile?: {
      paperWidth?: number;
      headerText?: string;
      footerText?: string;
      showLogo?: boolean;
      itemNameLanguage?: "en" | "am" | "om";
    };
  };
  openingHours?: OpeningHour[];
  socialLinks?: SocialLink[];
  paymentAccounts?: PaymentAccount[];
  deliveryEnabled?: boolean;
  deliveryZones?: DeliveryZone[];
  deliveryHours?: string;
  telegramGroupId?: string;
}

export type UpdateBranchInput = Partial<BranchInput>;

/* ─── Categories ────────────────────────────────────────────────────── */

export interface CategoryInput {
  name: string;
  nameAm?: string;
  nameOm?: string;
  displayOrder?: number;
  isActive?: boolean;
}

/* ─── Foods ─────────────────────────────────────────────────────────── */

export interface FoodInput {
  name: string;
  nameAm?: string;
  nameOm?: string;
  categoryId: string;
  description?: string;
  descriptionAm?: string;
  descriptionOm?: string;
  price: number;
  imageUrls?: string[];
  sortOrder?: number;
  isAvailable?: boolean;
  isSoldOut?: boolean;
  isPopular?: boolean;
  isChefRecommended?: boolean;
  isNewItem?: boolean;
  isVegetarian?: boolean;
  isVegan?: boolean;
  isHalal?: boolean;
  isSpicy?: boolean;
  containsNuts?: boolean;
  isGlutenFree?: boolean;
  optionGroups?: FoodOptionGroup[];
  allergens?: Allergen[];
  prepMinutes?: number;
  relatedFoodIds?: string[];
}

/* ─── Settings ──────────────────────────────────────────────────────── */

export interface SettingsInput {
  name?: string;
  nameAm?: string;
  nameOm?: string;
  tin?: string;
  description?: string;
  websiteUrl?: string;
  address?: string;
  phone?: string;
  email?: string;
  operatingHours?: string;
  taxRate?: number;
  isOpen?: boolean;
  isAcceptingOrders?: boolean;
  settings?: {
    logoUrl?: string;
    primaryColor?: string;
    secondaryColor?: string;
    bannerUrl?: string;
    printProfile?: {
      paperWidth?: number;
      headerText?: string;
      footerText?: string;
      showLogo?: boolean;
      itemNameLanguage?: "en" | "am" | "om";
    };
  };
  openingHours?: OpeningHour[];
  socialLinks?: SocialLink[];
  paymentAccounts?: PaymentAccount[];
  deliveryEnabled?: boolean;
  deliveryZones?: DeliveryZone[];
  deliveryHours?: string;
  telegramGroupId?: string;
}

/* ─── Tables ────────────────────────────────────────────────────────── */

export interface TableInput {
  tableNumber: number;
  label?: string;
  capacity?: number;
  isActive?: boolean;
}

export interface BatchTableInput {
  startingNumber: number;
  count: number;
  capacity?: number;
}

/* ─── Orders ────────────────────────────────────────────────────────── */

export interface OrderQueryParams {
  page?: number;
  limit?: number;
  status?: OrderStatus | "";
  paymentStatus?: string;
  orderType?: OrderType | "";
  search?: string;
  /** Local calendar date (YYYY-MM-DD) in the restaurant timezone. */
  from?: string;
  /** Local calendar date (YYYY-MM-DD) in the restaurant timezone. */
  to?: string;
}

export interface OrdersResponse {
  orders: AdminOrder[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PaymentsResponse {
  queue: AdminOrder[];
  awaiting: AdminOrder[];
}

export interface PaymentsSummary {
  needsReviewCount: number;
  queueCount: number;
  awaitingCount: number;
}

export interface ApprovePaymentInput {
  note?: string;
  reference?: string;
  account?: string;
  confirmMismatch?: boolean;
}

export interface RefundPaymentInput {
  note: string;
  method: string;
  reference: string;
}

export interface RecordCashPaymentInput {
  amount?: number;
  note: string;
  reference?: string;
}

/* ─── Notifications ─────────────────────────────────────────────────── */

export interface NotificationQueryParams {
  limit?: number;
  unreadOnly?: boolean;
  type?: string;
}

export interface NotificationEventsQueryParams {
  limit?: number;
  type?: string;
  channel?: NotificationChannel | "";
  status?: DeliveryStatus | "";
}

export interface SendTestNotificationInput {
  channel: NotificationChannel;
  phone?: string;
  message?: string;
  language?: "en" | "am" | "om";
}

export interface RetryDeliveryResponse {
  event: NotificationEventItem;
  outcome: { sent: boolean; failed: boolean; skipped: boolean };
}

export interface PushSubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  userAgent?: string;
}

/* ─── Reports ───────────────────────────────────────────────────────── */

export interface ReportQueryParams {
  from?: string;
  to?: string;
  compare?: boolean;
}

export type ReportExportType =
  | "orders"
  | "items"
  | "days"
  | "hours"
  | "payments";

/* ─── Admin API client ──────────────────────────────────────────────── */

export const adminApi = {
  /* Auth */
  login: (data: LoginInput) =>
    fetcher<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  logout: () => fetcher<null>("/api/auth/logout", { method: "POST" }),

  getMe: () => fetcher<AdminUser>("/api/auth/me"),

  changePassword: (data: { currentPassword: string; newPassword: string }) =>
    fetcher<null>(
      "/api/auth/password",
      {
        method: "PATCH",
        body: JSON.stringify(data),
      },
      { skipAuthRedirect: true },
    ),

  /* Branches */
  getBranches: () => fetcher<Branch[]>("/api/admin/branches"),

  getBranch: (id: string) => fetcher<Branch>(`/api/admin/branches/${id}`),

  createBranch: (data: BranchInput) =>
    fetcher<Branch>("/api/admin/branches", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateBranch: (id: string, data: UpdateBranchInput) =>
    fetcher<Branch>(`/api/admin/branches/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  deleteBranch: (id: string) =>
    fetcher<Branch>(`/api/admin/branches/${id}`, { method: "DELETE" }),

  copyBranchMenu: (
    targetBranchId: string,
    sourceBranchId: string,
    replaceExisting = false,
  ) =>
    fetcher<{
      targetBranchId: string;
      sourceBranchId: string;
      copiedCategories: number;
      copiedFoods: number;
    }>(`/api/admin/branches/${targetBranchId}/copy-menu`, {
      method: "POST",
      body: JSON.stringify({ sourceBranchId, replaceExisting }),
    }),

  /* Staff */
  getStaff: () => fetcher<Staff[]>("/api/admin/staff"),

  createStaff: (data: StaffInput) =>
    fetcher<Staff>("/api/admin/staff", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateStaff: (id: string, data: Partial<StaffInput>) =>
    fetcher<Staff>(`/api/admin/staff/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  deleteStaff: (id: string) =>
    fetcher<unknown>(`/api/admin/staff/${id}`, { method: "DELETE" }),

  /* Categories */
  getCategories: () => fetcher<Category[]>("/api/admin/categories"),

  createCategory: (data: CategoryInput) =>
    fetcher<Category>("/api/admin/categories", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateCategory: (id: string, data: Partial<CategoryInput>) =>
    fetcher<Category>(`/api/admin/categories/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deleteCategory: (id: string) =>
    fetcher<null>(`/api/admin/categories/${id}`, { method: "DELETE" }),

  reorderCategories: (order: Array<{ id: string; displayOrder: number }>) =>
    fetcher<null>("/api/admin/categories/reorder", {
      method: "PATCH",
      body: JSON.stringify({ order }),
    }),

  /* Foods */
  getFoods: (params?: { categoryId?: string }) =>
    fetcher<Food[]>(`/api/admin/foods${toQuery({ categoryId: params?.categoryId })}`),

  createFood: (data: FoodInput) =>
    fetcher<Food>("/api/admin/foods", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateFood: (id: string, data: Partial<FoodInput>) =>
    fetcher<Food>(`/api/admin/foods/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deleteFood: (id: string) =>
    fetcher<null>(`/api/admin/foods/${id}`, { method: "DELETE" }),

  duplicateFood: (id: string) =>
    fetcher<Food>(`/api/admin/foods/${id}/duplicate`, { method: "POST" }),

  toggleFoodAvailability: (
    id: string,
    input: boolean | { isAvailable?: boolean; isSoldOut?: boolean },
  ) =>
    fetcher<{ id: string; isAvailable: boolean; isSoldOut: boolean }>(
      `/api/admin/foods/${id}/availability`,
      {
        method: "PATCH",
        body: JSON.stringify(
          typeof input === "boolean" ? { isAvailable: input } : input,
        ),
      },
    ),

  reorderFoods: (order: Array<{ id: string; sortOrder: number }>) =>
    fetcher<null>("/api/admin/foods/reorder", {
      method: "PATCH",
      body: JSON.stringify({ order }),
    }),

  uploadFoodImages: (foodId: string, files: File[], existingImageUrls: string[]) => {
    const form = new FormData();
    files.forEach((file) => form.append("images", file));
    existingImageUrls.forEach((url) => form.append("existingImageUrls", url));
    return fetcher<{ id: string; imageUrls: string[] }>(
      `/api/admin/foods/${foodId}/image`,
      { method: "POST", body: form },
    );
  },

  deleteFoodImages: (foodId: string) =>
    fetcher<null>(`/api/admin/foods/${foodId}/image`, { method: "DELETE" }),

  /* Settings */
  getSettings: () => fetcher<RestaurantSettings>("/api/admin/settings"),

  updateSettings: (data: SettingsInput) =>
    fetcher<RestaurantSettings>("/api/admin/settings", {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  uploadLogo: (file: File) => {
    const form = new FormData();
    form.append("logo", file);
    return fetcher<{ logoUrl: string }>("/api/admin/settings/logo", {
      method: "POST",
      body: form,
    });
  },

  deleteLogo: () =>
    fetcher<null>("/api/admin/settings/logo", { method: "DELETE" }),

  uploadBanner: (file: File) => {
    const form = new FormData();
    form.append("banner", file);
    return fetcher<{ bannerUrl: string }>("/api/admin/settings/banner", {
      method: "POST",
      body: form,
    });
  },

  deleteBanner: () =>
    fetcher<null>("/api/admin/settings/banner", { method: "DELETE" }),

  /* Tables */
  getTables: () => fetcher<Table[]>("/api/admin/tables"),

  createTable: (data: TableInput) =>
    fetcher<Table>("/api/admin/tables", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  createBatchTables: (data: BatchTableInput) =>
    fetcher<{ created: Table[]; skipped: number[] }>("/api/admin/tables/batch", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateTable: (id: string, data: Partial<TableInput>) =>
    fetcher<Table>(`/api/admin/tables/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  deleteTable: (id: string) =>
    fetcher<unknown>(`/api/admin/tables/${id}`, { method: "DELETE" }),

  rotateTableToken: (id: string) =>
    fetcher<Table>(`/api/admin/tables/${id}/rotate-token`, {
      method: "POST",
    }),

  getTableQrSheet: () => fetcher<TableQrSheet>("/api/admin/tables/qr-sheet"),

  getTableQrBlob: async (id: string): Promise<Blob> => {
    const branchId =
      typeof window !== "undefined"
        ? localStorage.getItem("selectedBranchId")
        : null;

    const headers = new Headers();
    if (branchId) headers.set("x-branch-id", branchId);

    const response = await fetch(
      `${resolveApiBaseUrl()}/api/admin/tables/${id}/qr`,
      { headers, cache: "no-store", credentials: "include" },
    );

    if (!response.ok) {
      let message = "Could not generate the QR code";
      try {
        const data = await response.json();
        if (typeof data?.message === "string") message = data.message;
      } catch {
        /* non-JSON error body */
      }
      throw new ApiError(message, response.status);
    }

    return response.blob();
  },

  /* Orders (paid order board only — unpaid orders are never listed) */
  getOrders: (params?: OrderQueryParams) =>
    fetcher<OrdersResponse>(
      `/api/admin/orders${toQuery({
        page: params?.page,
        limit: params?.limit,
        status: params?.status,
        paymentStatus: params?.paymentStatus,
        orderType: params?.orderType,
        search: params?.search,
        from: params?.from,
        to: params?.to,
      })}`,
    ),

  getTodayOrders: () => fetcher<AdminOrder[]>("/api/admin/orders/today"),

  getOrder: (id: string) => fetcher<AdminOrder>(`/api/admin/orders/${id}`),

  updateOrderStatus: (id: string, data: { status: OrderStatus; note?: string }) =>
    fetcher<AdminOrder>(`/api/admin/orders/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  cancelOrder: (id: string, reason?: string) =>
    fetcher<AdminOrder>(`/api/admin/orders/${id}/cancel`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    }),

  approveCancelRequest: (id: string, note?: string) =>
    fetcher<AdminOrder>(`/api/admin/orders/${id}/cancel-request/approve`, {
      method: "POST",
      body: JSON.stringify(note?.trim() ? { note: note.trim() } : {}),
    }),

  declineCancelRequest: (id: string, note?: string) =>
    fetcher<AdminOrder>(`/api/admin/orders/${id}/cancel-request/decline`, {
      method: "POST",
      body: JSON.stringify(note?.trim() ? { note: note.trim() } : {}),
    }),

  /** Dev-only: mark an unpaid order as paid to test the kitchen flow. */
  devMarkOrderPaid: (id: string) =>
    fetcher<AdminOrder>(`/api/admin/orders/${id}/mark-paid`, {
      method: "POST",
    }),

  /* Payments — manual review queue */
  getPayments: () => fetcher<PaymentsResponse>("/api/admin/payments"),

  getPaymentsSummary: () =>
    fetcher<PaymentsSummary>("/api/admin/payments/summary"),

  approvePayment: (orderId: string, data?: ApprovePaymentInput) =>
    fetcher<AdminOrder>(`/api/admin/payments/${orderId}/approve`, {
      method: "POST",
      body: JSON.stringify(data ?? {}),
    }),

  rejectPayment: (orderId: string, note?: string) =>
    fetcher<AdminOrder>(`/api/admin/payments/${orderId}/reject`, {
      method: "POST",
      body: JSON.stringify(note?.trim() ? { note: note.trim() } : {}),
    }),

  requestPaymentProof: (orderId: string, note?: string) =>
    fetcher<AdminOrder>(`/api/admin/payments/${orderId}/request-proof`, {
      method: "POST",
      body: JSON.stringify({ note: note?.trim() || undefined }),
    }),

  reopenExpiredOrder: (orderId: string, note: string) =>
    fetcher<AdminOrder>(`/api/admin/payments/${orderId}/reopen`, {
      method: "POST",
      body: JSON.stringify({ note: note.trim() }),
    }),

  refundPayment: (orderId: string, data: RefundPaymentInput) =>
    fetcher<AdminOrder>(`/api/admin/payments/${orderId}/refund`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  recordCashPayment: (orderId: string, data?: RecordCashPaymentInput) =>
    fetcher<AdminOrder>(`/api/admin/payments/${orderId}/cash`, {
      method: "POST",
      body: JSON.stringify(data ?? {}),
    }),

  /* Dashboard */
  getDashboard: () => fetcher<DashboardData>("/api/admin/dashboard"),

  /* Reports */
  getReports: (params?: ReportQueryParams) =>
    fetcher<ReportsData>(
      `/api/admin/reports${toQuery({
        from: params?.from,
        to: params?.to,
        compare: params?.compare ? true : undefined,
      })}`,
    ),

  getTodayReport: () => fetcher<ReportsData>("/api/admin/reports/today"),

  downloadReportCsv: async (
    type: ReportExportType,
    params?: ReportQueryParams,
  ): Promise<Blob> => {
    const branchId =
      typeof window !== "undefined"
        ? localStorage.getItem("selectedBranchId")
        : null;

    const headers = new Headers();
    if (branchId) headers.set("x-branch-id", branchId);

    const response = await fetch(
      `${resolveApiBaseUrl()}/api/admin/reports/export/${type}${toQuery({
        from: params?.from,
        to: params?.to,
        compare: params?.compare ? true : undefined,
      })}`,
      { headers, credentials: "include" },
    );

    if (!response.ok) {
      let message = "Failed to export report";
      try {
        const data = await response.json();
        if (typeof data?.message === "string") message = data.message;
      } catch {
        /* non-JSON error body */
      }
      throw new ApiError(message, response.status);
    }

    return response.blob();
  },

  /* Notifications */
  getNotifications: (params?: NotificationQueryParams) =>
    fetcher<NotificationsResponse>(
      `/api/admin/notifications${toQuery({
        limit: params?.limit,
        unreadOnly: params?.unreadOnly ? "true" : undefined,
        type: params?.type,
      })}`,
      {},
      { unwrap: false },
    ),

  markNotificationRead: (id: string) =>
    fetcher<NotificationItem>(`/api/admin/notifications/${id}/read`, {
      method: "PATCH",
    }),

  markAllNotificationsRead: () =>
    fetcher<{ modified: number }>("/api/admin/notifications/read-all", {
      method: "PATCH",
    }),

  getNotificationStatus: () =>
    fetcher<NotificationChannelStatus>("/api/admin/notifications/status"),

  getNotificationEvents: (params?: NotificationEventsQueryParams) =>
    fetcher<NotificationEventsResponse>(
      `/api/admin/notifications/events${toQuery({
        limit: params?.limit,
        type: params?.type,
        channel: params?.channel,
        status: params?.status,
      })}`,
    ),

  sendTestNotification: (data: SendTestNotificationInput) =>
    fetcher<{ event: NotificationEventItem | null }>(
      "/api/admin/notifications/test",
      {
        method: "POST",
        body: JSON.stringify({ channel: data.channel, phone: data.phone, message: data.message, language: data.language }),
      },
    ),

  retryNotificationDelivery: (eventId: string, deliveryId: string) =>
    fetcher<RetryDeliveryResponse>(
      `/api/admin/notifications/events/${eventId}/deliveries/${deliveryId}/retry`,
      { method: "POST" },
    ),

  createTelegramPairing: (purpose: "OWNER" | "BRANCH") =>
    fetcher<TelegramPairingCode>("/api/admin/notifications/telegram/pairing", {
      method: "POST",
      body: JSON.stringify({ purpose }),
    }),

  getPushConfig: () =>
    fetcher<PushConfig>("/api/admin/notifications/push/config"),

  subscribePush: (data: PushSubscriptionInput) =>
    fetcher<{ id: string; endpoint: string; isActive: boolean }>(
      "/api/admin/notifications/push/subscribe",
      {
        method: "POST",
        body: JSON.stringify(data),
      },
    ),

  unsubscribePush: (endpoint: string) =>
    fetcher<{ removed: number }>("/api/admin/notifications/push/unsubscribe", {
      method: "POST",
      body: JSON.stringify({ endpoint }),
    }),
};

export type { AdminOrder, AdminOrderItem };
