import { fetcher } from "./client";
import {
  InventoryItemDetail,
  RestaurantSettings,
  Category,
  Food,
  Promotion,
  AuthResponse,
  AnalyticsData,
  Staff,
  ExpenseSummary,
  StaffActivityResponse,
  Organization,
  Branch,
  Table,
  Expense,
  Purchase,
  InventoryItem,
  WaiterOrder,
  WaiterOrderStatus,
  RestaurantReport,
  TodayReport,
  ActivityLogEntry,
} from "@/types";

/* ────────────────────────────────────────────────────────────────────────
   Admin API response contracts (kept local to the API boundary)
   ──────────────────────────────────────────────────────────────────────── */

export interface AdminServiceRequest {
  id: string;
  branchId: string;
  tableId: { _id?: string; tableNumber?: number };
  type: "CALL_WAITER" | "REQUEST_BILL" | "ASSISTANCE";
  status: "PENDING" | "ACCEPTED" | "RESOLVED";
  createdAt: string;
  acceptedBy?: { _id?: string; name?: string };
  resolvedBy?: { _id?: string; name?: string };
}

export interface AdminOrderItem {
  id: string;
  foodId: string | { id?: string; name?: string; price?: number };
  name?: string;
  unitPrice?: number;
  price?: number;
  quantity: number;
  notes?: string;
  quickNotes?: string[];
  subtotal?: number;
  status?: string;
}

export interface AdminOrder {
  id: string;
  branchId: string | { id?: string; name?: string; nameAm?: string };
  tableId?: string | { id?: string; tableNumber?: number };
  tableNumber?: number;
  orderType?: "DINE_IN" | "WALK_IN";
  waiterId?: string | { id?: string; name?: string };
  orderNumber: string;
  trackingCode?: string;
  status: WaiterOrderStatus;
  assignedByCashier?: boolean;
  customerName?: string;
  customerPhone?: string;
  items: AdminOrderItem[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paymentMethod?: string;
  paymentBreakdown?: { method: "Cash" | "Card" | "Transfer"; amount: number }[];
  notes?: string;
  cashRemittanceStatus?: string;
  tipAmount: number;
  guestsCount?: number;
  voidReason?: string;
  billRequested: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface ShiftSummary {
  id?: string;
  branchId?: string;
  openedAt?: string;
  closedAt?: string | null;
  startingFloat: number;
  expectedCash: number;
  actualCash: number | null;
  overageShortage: number | null;
  cashSales: number;
  cardSales: number;
  transferSales: number;
  settlementsIn: number;
  cashRefunds: number;
  tips: number;
  notes?: string;
  status?: string;
}

export interface WaiterDebtOrder {
  id: string;
  orderNumber: string;
  tableNumber?: number | null;
  total: number;
  createdAt: string;
}

export interface WaiterDebt {
  waiter: { id: string; name: string; email?: string };
  debt: number;
  orderCount: number;
  orders?: WaiterDebtOrder[];
}

export interface CashFlowData {
  startingFloat: number;
  cashRegister: number;
  settlementsIn: number;
  cashRecorded: number;
  cardSales: number;
  transferSales: number;
  cashRefunds: number;
  tips: number;
  expectedCash: number;
  actualCash: number | null;
  overageShortage: number | null;
  status: string;
  openedAt?: string;
}

export interface HandoverLogEntry {
  _id?: string;
  id?: string;
  amount: number;
  createdAt: string;
  waiterId?: { id?: string; name?: string };
  cashierId?: { id?: string; name?: string };
}

export interface SettlementFlowData {
  hasOpenShift: boolean;
  shiftCount: number;
  grouped?: boolean;
  shift?: {
    id?: string;
    branchId?: string;
    branchName?: string;
    openedByName?: string;
    openedAt?: string;
  };
  flow?: CashFlowData | null;
  branches?: {
    id: string;
    name: string;
    shiftId: string;
    openedByName: string;
    openedAt: string;
    flow?: CashFlowData;
  }[];
}

export interface ShiftRow {
  _id?: string;
  id?: string;
  status?: string;
  branchId?: { id?: string; name?: string };
  openedBy?: { id?: string; name?: string };
  closedBy?: { id?: string; name?: string };
  openedAt: string;
  closedAt?: string | null;
  startingFloat: number;
  expectedCash: number;
  actualCash: number | null;
  overageShortage: number | null;
}

export interface ShiftDetailData {
  shift: {
    openedAt: string;
    closedAt?: string | null;
    startingFloat: number;
    expectedCash: number;
    actualCash: number | null;
    overageShortage?: number | null;
    notes?: string;
    openedBy?: { name?: string } | null;
    closedBy?: { name?: string } | null;
    branchId?: { name?: string } | null;
  };
  totalRevenue: number;
  totalTips: number;
  settlementsIn: number;
  cancelledCount: number;
  orders: {
    _id?: string;
    id?: string;
    orderNumber: string;
    total: number;
    tipAmount?: number;
    paymentMethod?: string;
    tableNumber?: number | null;
    waiterName?: string;
    createdAt: string;
  }[];
  handovers: {
    _id?: string;
    amount: number;
    createdAt: string;
    waiterId?: { name?: string };
    cashierId?: { name?: string };
  }[];
  payments: { method: string; count: number; amount: number }[];
}

export interface ZReportData {
  shiftNumber: number;
  restaurantName?: string;
  branchName?: string;
  openedByName?: string;
  closedByName?: string;
  openedAt?: string;
  closedAt?: string;
  startingFloat: number;
  salesByMethod?: { cash: number; card: number; transfer: number };
  settlementsIn: number;
  cashRefunds: number;
  tips: number;
  cashRegister: number;
  expectedCash: number;
  actualCash: number | null;
  overageShortage: number | null;
  grossSales: number;
  totalOrders: number;
  cancelledOrders: number;
  totalOrderItems: number;
  salesByOrders?: { method: string; count: number; amount: number }[];
  status: string;
}

export interface AdminNotification {
  _id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  data?: Record<string, unknown>;
}

export interface OrganizationProfile {
  id: string;
  name: string;
  nameAm?: string;
  email?: string;
  phone?: string;
  website?: string;
  currency?: string;
}

export interface ActivityLogResponse {
  logs: ActivityLogEntry[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export interface DashboardData {
  tables: { total: number; occupied: number; available: number; reserved: number };
  today: {
    revenue: number;
    revenueChange: number;
    orderCount: number;
    orderCountChange: number;
    avgTicket: number;
    avgTicketChange: number;
  };
  week: { revenue: number };
  hourlyRevenue: { label: string; revenue: number; orders: number }[];
  openOrders: number;
  activeOrders: {
    id: string;
    orderNumber: string;
    status: string;
    tableNumber?: number;
    customerName?: string;
    total: number;
    orderType: string;
    createdAt: string;
    waiterName?: string;
  }[];
  topItems: { name: string; revenue: number; quantity: number; orders: number }[];
  waiterPerformance: { name: string; orders: number; revenue: number; tables: number }[];
  lowStock: { name: string; currentQuantity: number; minQuantity: number; unit: string }[];
  pendingRequests: number;
  pendingRequestSummary: { count: number; type: string }[];
}

export interface WaiterPerformanceData {
  waiterId: string;
  waiterName: string;
  range: "TODAY" | "WEEK" | "MONTH";
  tablesServed: number;
  guestsServed: number;
  avgTimePerTableMinutes: number;
  hoursWorked: number;
  totalSales: number;
  tipCount: number;
  tipTotal: number;
  topItems: { name: string; count: number }[];
}

export interface WaiterOrderHistoryRow {
  id: string;
  orderNumber?: string;
  tableNumber: number;
  createdAt: string;
  status: "ACTIVE" | "OPEN_TAB" | "PAID" | "VOIDED";
  paymentMethod: "CASH" | "MOBILE" | null;
  itemSummary: string;
  total: number;
  tip: number;
  voidReason?: string;
}

export interface CashierPerformanceData {
  paymentBreakdown?: { cash: number; card: number; transfer: number };
  totalTransactions?: number;
  walkInsServed?: number;
  topItems?: { name: string; count: number }[];
  chartData?: { label: string; value: number }[];
  waiterBreakdown?: { name: string; orders: number; revenue: number }[];
  shiftHistory?: ShiftRow[];
}

export const adminApi = {
  // 0. Branches & Orgs
  getOrganizations: () => fetcher<Organization[]>("/api/admin/organizations"),
  getOrganizationProfile: async () => {
    const orgs = await fetcher<Organization[]>("/api/admin/organizations");
    return (orgs[0] ?? null) as OrganizationProfile | null;
  },
  updateOrganization: (id: string, data: Partial<OrganizationProfile>) =>
    fetcher<OrganizationProfile>(`/api/admin/organizations/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),
  getBranches: (organizationId?: string) =>
    fetcher<Branch[]>(
      `/api/admin/branches${organizationId ? `?organizationId=${organizationId}` : ""}`,
    ),
  createBranch: (data: {
    name: string;
    organizationId: string;
    nameAm?: string;
    address?: string;
    phone?: string;
    status?: "active" | "inactive";
  }) =>
    fetcher<Branch>("/api/admin/branches", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateBranch: (id: string, data: Partial<Branch>) =>
    fetcher<Branch>(`/api/admin/branches/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),
  getBranchStats: () =>
    fetcher<{
      generatedAt: string;
      branchCount: number;
      today: { revenue: number; orderCount: number };
      branches: {
        id: string;
        name: string;
        nameAm?: string;
        address?: string;
        phone?: string;
        revenue: number;
        orderCount: number;
        avgTicket: number;
        weekRevenue: number;
        revenueChange: number;
        activeOrders: number;
        tables: { total: number; occupied: number };
        staffCount: number;
        lowStockCount: number;
        revenueShare: number;
        lowStock: { name: string; currentQuantity: number; minQuantity: number; unit: string }[];
      }[];
      best: { id: string; name: string; revenue: number; orderCount: number } | null;
      worst: { id: string; name: string; revenue: number; orderCount: number } | null;
      totalLowStock: number;
    }>("/api/admin/dashboard/branch-stats", undefined, { unwrap: true }),

  // Tables
  getTables: (branchId?: string) =>
    fetcher<Table[]>(
      `/api/admin/tables${branchId ? `?branchId=${branchId}` : ""}`,
    ),
  createTable: (data: {
    tableNumber: number;
    capacity: number;
    branchId?: string;
  }) =>
    fetcher<Table>("/api/admin/tables", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  createBatchTables: (data: {
    startingNumber: number;
    count: number;
    capacity: number;
    branchId?: string;
  }) =>
    fetcher<Table[]>("/api/admin/tables/batch", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateTableStatus: (
    tableId: string,
    status: string,
    reservedForName?: string,
  ) =>
    fetcher<Table>(`/api/admin/tables/${tableId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, ...(reservedForName !== undefined ? { reservedForName } : {}) }),
    }),
  assignWaiter: (tableId: string, waiterId: string | null) =>
    fetcher<Table>(`/api/admin/tables/${tableId}/assign-waiter`, {
      method: "PATCH",
      body: JSON.stringify({ waiterId }),
    }),

  // Service Requests
  getServiceRequests: (branchId?: string) =>
    fetcher<AdminServiceRequest[]>(
      `/api/admin/service-requests${branchId ? `?branchId=${branchId}` : ""}`,
    ),
  acceptServiceRequest: (requestId: string) =>
    fetcher<AdminServiceRequest>(`/api/admin/service-requests/${requestId}/accept`, {
      method: "POST",
    }),
  resolveServiceRequest: (requestId: string) =>
    fetcher<AdminServiceRequest>(`/api/admin/service-requests/${requestId}/resolve`, {
      method: "POST",
    }),

  // Staff
  getStaff: (branchId?: string) =>
    fetcher<Staff[]>(
      `/api/admin/staff${branchId ? `?branchId=${branchId}` : ""}`,
    ),
  getStaffActivity: (staffId: string, page = 1, limit = 20) =>
    fetcher<StaffActivityResponse>(
      `/api/admin/staff/${staffId}/activity?page=${page}&limit=${limit}`,
    ),
  getActivityLogs: (params?: {
    branchId?: string;
    action?: string;
    entityType?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) => {
    const searchParams = new URLSearchParams();
    if (params?.branchId) searchParams.append("branchId", params.branchId);
    if (params?.action) searchParams.append("action", params.action);
    if (params?.entityType) searchParams.append("entityType", params.entityType);
    if (params?.search) searchParams.append("search", params.search);
    if (params?.page) searchParams.append("page", String(params.page));
    if (params?.limit) searchParams.append("limit", String(params.limit));
    const queryString = searchParams.toString();
    return fetcher<ActivityLogResponse>(
      `/api/admin/activity${queryString ? `?${queryString}` : ""}`,
    );
  },
  createStaff: (data: {
    name: string;
    email: string;
    password?: string;
    role?: string;
    branchId?: string | null;
    isActive?: boolean;
  }) =>
    fetcher<Staff>("/api/admin/staff", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateStaff: (id: string, data: Omit<Partial<Staff>, "branchId" | "role"> & { password?: string; branchId?: string | null; role?: string }) =>
    fetcher<Staff>(`/api/admin/staff/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),
  deleteStaff: (id: string) =>
    fetcher<void>(`/api/admin/staff/${id}`, {
      method: "DELETE",
    }),

  // Inventory & Orders
  getInventoryItems: (branchId?: string) =>
    fetcher<InventoryItem[]>(
      `/api/admin/inventory${branchId ? `?branchId=${branchId}` : ""}`,
    ),

  getInventoryItemDetail: (id: string) =>
    fetcher<InventoryItemDetail>(
      `/api/admin/inventory/${id}`,
    ),

  createInventoryItem: (data: {
    name: string;
    unit: string;
    currentQuantity?: number;
    minQuantity?: number;
  }) =>
    fetcher<InventoryItem>("/api/admin/inventory", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateInventoryItem: (
    id: string,
    data: Partial<{
      name: string;
      unit: string;
      currentQuantity: number;
      minQuantity: number;
    }>,
  ) =>
    fetcher<InventoryItem>(`/api/admin/inventory/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  deleteInventoryItem: (id: string) =>
    fetcher<void>(`/api/admin/inventory/${id}`, {
      method: "DELETE",
    }),

  // Purchases
  getPurchases: (branchId?: string) =>
    fetcher<Purchase[]>(
      `/api/admin/purchases${branchId ? `?branchId=${branchId}` : ""}`,
    ),

  createPurchase: (data: {
    inventoryItemId: string;
    quantity: number;
    cost: number;
    supplier?: string;
    date?: string;
  }) =>
    fetcher<Purchase>("/api/admin/purchases", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  // Expenses
  getExpenses: (branchId?: string) =>
    fetcher<Expense[]>(
      `/api/admin/expenses${branchId ? `?branchId=${branchId}` : ""}`,
    ),

  getExpenseSummary: (branchId?: string) =>
    fetcher<ExpenseSummary>(
      `/api/admin/expenses/summary${branchId ? `?branchId=${branchId}` : ""}`,
    ),

  createExpense: (data: {
    category: string;
    amount: number;
    description?: string;
    date?: string;
  }) =>
    fetcher<Expense>("/api/admin/expenses", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  deleteExpense: (id: string) =>
    fetcher<void>(`/api/admin/expenses/${id}`, {
      method: "DELETE",
    }),

  // Reports
  getReports: (params: {
    branchId?: string;
    period: "TODAY" | "WEEK" | "MONTH";
  }) => {
    const searchParams = new URLSearchParams();
    if (params.branchId) searchParams.append("branchId", params.branchId);
    searchParams.append("period", params.period);
    return fetcher<RestaurantReport>(`/api/admin/reports?${searchParams.toString()}`);
  },

  getOrders: (params?: {
    branchId?: string;
    status?: string;
    orderType?: string;
    waiterId?: string;
    tableNumber?: string;
    search?: string;
    dateFrom?: string;
    dateTo?: string;
    sort?: string;
    page?: number;
    limit?: number;
  }) => {
    const searchParams = new URLSearchParams();
    if (params?.branchId) searchParams.append("branchId", params.branchId);
    if (params?.status && params.status !== "ALL") searchParams.append("status", params.status);
    if (params?.orderType && params.orderType !== "ALL") searchParams.append("orderType", params.orderType);
    if (params?.waiterId && params.waiterId !== "ALL") searchParams.append("waiterId", params.waiterId);
    if (params?.tableNumber) searchParams.append("tableNumber", params.tableNumber);
    if (params?.search) searchParams.append("search", params.search);
    if (params?.dateFrom) searchParams.append("dateFrom", params.dateFrom);
    if (params?.dateTo) searchParams.append("dateTo", params.dateTo);
    if (params?.sort) searchParams.append("sort", params.sort);
    if (params?.page) searchParams.append("page", String(params.page));
    if (params?.limit) searchParams.append("limit", String(params.limit));
    const qs = searchParams.toString();
    return fetcher<{ success: boolean; data: AdminOrder[]; totalCount: number; page: number; pageSize: number }>(
      `/api/admin/orders${qs ? `?${qs}` : ""}`,
      undefined,
      { unwrap: false },
    );
  },

  getActiveOrder: (tableId: string) =>
    fetcher<AdminOrder | null>(`/api/admin/orders/active/${tableId}`),

  createOrder: (data: {
    branchId: string;
    tableId: string;
    tableNumber: number;
    notes?: string;
  }) =>
    fetcher<AdminOrder>("/api/admin/orders", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  createWalkInOrder: (data: {
    branchId: string;
    customerName: string;
    paymentMethod: string;
    discount?: number;
    tipAmount?: number;
    waiterId?: string | null;
    tableId?: string | null;
    items: Array<{
      foodId: string;
      quantity: number;
      notes?: string;
    }>;
  }) =>
    fetcher<AdminOrder>("/api/admin/orders/walk-in", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  addItemToOrder: (
    orderId: string,
    foodId: string,
    quantity: number,
    notes?: string,
  ) =>
    fetcher<AdminOrder>(`/api/admin/orders/${orderId}/items`, {
      method: "POST",
      body: JSON.stringify({ foodId, quantity, notes }),
    }),

  updateOrderItem: (
    orderId: string,
    itemId: string,
    quantity?: number,
    notes?: string,
    quickNotes?: string[],
  ) =>
    fetcher<AdminOrder>(`/api/admin/orders/${orderId}/items/${itemId}`, {
      method: "PUT",
      body: JSON.stringify({ quantity, notes, quickNotes }),
    }),

  removeOrderItem: (orderId: string, itemId: string) =>
    fetcher<AdminOrder>(`/api/admin/orders/${orderId}/items/${itemId}`, {
      method: "DELETE",
    }),

  // Waiter Active Orders
  getMyActiveOrders: () =>
    fetcher<WaiterOrder[]>("/api/admin/orders/my-active"),

  assignOrderWaiter: (orderId: string, waiterId: string) =>
    fetcher<AdminOrder>(`/api/admin/orders/${orderId}/assign-waiter`, {
      method: "POST",
      body: JSON.stringify({ waiterId }),
    }),

  // Cashier Shifts
  getCurrentShift: () =>
    fetcher<ShiftSummary | null>("/api/admin/cashier/shift"),

  openShift: (startingFloat: number, notes?: string) =>
    fetcher<ShiftSummary>("/api/admin/cashier/shift/open", {
      method: "POST",
      body: JSON.stringify({ startingFloat, notes }),
    }),

  closeShift: (actualCash: number, notes?: string) =>
    fetcher<ShiftSummary>("/api/admin/cashier/shift/close", {
      method: "POST",
      body: JSON.stringify({ actualCash, notes }),
    }),

  splitOrder: (
    orderId: string,
    data: { mode: "amount" | "item"; splitAmount?: string; items?: Record<string, number> },
  ) =>
    fetcher<AdminOrder>(`/api/admin/orders/${orderId}/split`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  submitOrder: (orderId: string) =>
    fetcher<AdminOrder>(`/api/admin/orders/${orderId}/submit`, { method: "POST" }),

  markCooking: (orderId: string) =>
    fetcher<AdminOrder>(`/api/admin/orders/${orderId}/mark-cooking`, { method: "POST" }),

  requestBill: (orderId: string) =>
    fetcher<AdminOrder>(`/api/admin/orders/${orderId}/request-bill`, { method: "POST" }),

  requestVoid: (orderId: string, itemId: string) =>
    fetcher<AdminOrder>(`/api/admin/orders/${orderId}/items/${itemId}/request-void`, { method: "POST" }),

  approveVoid: (orderId: string, itemId: string) =>
    fetcher<AdminOrder>(`/api/admin/orders/${orderId}/items/${itemId}/approve-void`, { method: "POST" }),

  confirmDraftOrder: (orderId: string) =>
    fetcher<AdminOrder>(`/api/admin/orders/${orderId}/confirm`, { method: "PATCH" }),

  markOrderServed: (orderId: string) =>
    fetcher<AdminOrder>(`/api/admin/orders/${orderId}/serve`, { method: "POST" }),

  completeOrder: (
    orderId: string,
    data?: {
      discount?: number;
      paymentMethod?: string;
      collectedByWaiter?: boolean;
      tipAmount?: number;
      splitPayments?: { method: "Cash" | "Card" | "Transfer"; amount: number }[];
    },
  ) =>
    fetcher<AdminOrder>(`/api/admin/orders/${orderId}/complete`, {
      method: "POST",
      body: data ? JSON.stringify(data) : undefined,
    }),

  cancelOrder: (orderId: string) =>
    fetcher<AdminOrder>(`/api/admin/orders/${orderId}/cancel`, { method: "POST" }),

  bulkCancelOrders: (orderIds: string[], voidReason?: string) =>
    fetcher<AdminOrder[]>("/api/admin/orders/bulk-cancel", {
      method: "POST",
      body: JSON.stringify({ orderIds, voidReason }),
    }),

  // Settlements
  getWaiterDebts: () => fetcher<WaiterDebt[]>(
    "/api/admin/settlement/waiter-debts",
  ),

  settleWaiterCash: (waiterId: string) =>
    fetcher<WaiterDebt>("/api/admin/settlement/waiter-debts/settle", {
      method: "POST",
      body: JSON.stringify({ waiterId }),
    }),

  getHandoverLogs: (params?: { shiftId?: string; startDate?: string; endDate?: string }) => {
    const searchParams = new URLSearchParams();
    if (params?.shiftId) searchParams.append("shiftId", params.shiftId);
    if (params?.startDate) searchParams.append("startDate", params.startDate);
    if (params?.endDate) searchParams.append("endDate", params.endDate);
    const qs = searchParams.toString();
    return fetcher<HandoverLogEntry[]>(`/api/admin/settlement/handover-logs${qs ? `?${qs}` : ""}`);
  },

  getSettlementFlow: () =>
    fetcher<SettlementFlowData>("/api/admin/settlement/flow", undefined, { unwrap: true }),

  getZReport: (shiftId?: string) => {
    const qs = shiftId ? `?shiftId=${shiftId}` : "";
    return fetcher<ZReportData>(`/api/admin/settlement/z-report${qs}`, undefined, { unwrap: true });
  },

  getShiftHistory: (params?: {
    branchId?: string;
    status?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  }) => {
    const searchParams = new URLSearchParams();
    if (params?.branchId) searchParams.append("branchId", params.branchId);
    if (params?.status) searchParams.append("status", params.status);
    if (params?.startDate) searchParams.append("startDate", params.startDate);
    if (params?.endDate) searchParams.append("endDate", params.endDate);
    if (params?.page) searchParams.append("page", String(params.page));
    if (params?.limit) searchParams.append("limit", String(params.limit));
    const qs = searchParams.toString();
    return fetcher<{ success: boolean; data: ShiftRow[]; totalCount: number; page: number; pageSize: number }>(`/api/admin/cashier/shifts${qs ? `?${qs}` : ""}`, undefined, { unwrap: false });
  },

  getShiftDetail: (shiftId: string) =>
    fetcher<ShiftDetailData>(`/api/admin/cashier/shifts/${shiftId}`, undefined, { unwrap: true }),

  pingCashier: (message?: string, type?: string) =>
    fetcher<{ message?: string; type?: string }>("/api/admin/cashier/ping", {
      method: "POST",
      body: JSON.stringify({ message, type }),
    }),

  // 1. Auth
  login: (credentials: { email: string; password: string }) =>
    fetcher<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    }),

  logout: () =>
    fetcher<void>("/api/auth/logout", {
      method: "POST",
    }),

  getMe: () => fetcher<AuthResponse["user"]>("/api/auth/me"),

  changePassword: (passwords: {
    currentPassword: string;
    newPassword: string;
  }) =>
    fetcher<void>("/api/auth/password", {
      method: "PATCH",
      body: JSON.stringify(passwords),
    }),

  // 2. Settings & Branding
  getSettings: () => fetcher<RestaurantSettings>("/api/admin/settings"),

  updateSettings: (data: Partial<RestaurantSettings>) =>
    fetcher<RestaurantSettings>("/api/admin/settings", {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  uploadLogo: (formData: FormData) =>
    fetcher<{ logoUrl: string }>("/api/admin/settings/logo", {
      method: "POST",
      body: formData,
    }),

  uploadBanner: (formData: FormData) =>
    fetcher<{ bannerUrl: string }>("/api/admin/settings/banner", {
      method: "POST",
      body: formData,
    }),

  // 3. Categories
  getCategories: () => fetcher<Category[]>("/api/admin/categories"),

  getCategory: (id: string) => fetcher<Category>(`/api/admin/categories/${id}`),

  createCategory: (data: Partial<Category>) =>
    fetcher<Category>("/api/admin/categories", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateCategory: (id: string, data: Partial<Category>) =>
    fetcher<Category>(`/api/admin/categories/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deleteCategory: (id: string) =>
    fetcher<void>(`/api/admin/categories/${id}`, {
      method: "DELETE",
    }),

  reorderCategories: (order: { id: string; displayOrder: number }[]) =>
    fetcher<void>("/api/admin/categories/reorder", {
      method: "PATCH",
      body: JSON.stringify({ order }),
    }),

  // 4. Foods
  getFoods: (categoryId?: string) =>
    fetcher<Food[]>(
      `/api/admin/foods${categoryId ? `?categoryId=${categoryId}` : ""}`,
    ),

  getFood: (id: string) => fetcher<Food>(`/api/admin/foods/${id}`),

  createFood: (data: Partial<Food>) =>
    fetcher<Food>("/api/admin/foods", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateFood: (id: string, data: Partial<Food>) =>
    fetcher<Food>(`/api/admin/foods/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deleteFood: (id: string) =>
    fetcher<void>(`/api/admin/foods/${id}`, {
      method: "DELETE",
    }),

  setFoodAvailability: (id: string, isAvailable: boolean) =>
    fetcher<{ id: string; isAvailable: boolean }>(
      `/api/admin/foods/${id}/availability`,
      {
        method: "PATCH",
        body: JSON.stringify({ isAvailable }),
      },
    ),

  uploadFoodImage: (id: string, formData: FormData) =>
    fetcher<{ id: string; imageUrl: string }>(`/api/admin/foods/${id}/image`, {
      method: "POST",
      body: formData,
    }),

  deleteFoodImage: (id: string) =>
    fetcher<void>(`/api/admin/foods/${id}/image`, {
      method: "DELETE",
    }),

  // 5. Promotions
  getPromotions: () => fetcher<Promotion[]>("/api/admin/promotions"),

  getPromotion: (id: string) =>
    fetcher<Promotion>(`/api/admin/promotions/${id}`),

  createPromotion: (data: Partial<Promotion>) =>
    fetcher<Promotion>("/api/admin/promotions", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updatePromotion: (id: string, data: Partial<Promotion>) =>
    fetcher<Promotion>(`/api/admin/promotions/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deletePromotion: (id: string) =>
    fetcher<void>(`/api/admin/promotions/${id}`, {
      method: "DELETE",
    }),

  // QR
  getQrCode: (branchId?: string) =>
    fetcher<
      {
        _id: string;
        menuUrl: string;
        qrCodeImageUrl: string;
        isActive: boolean;
      }[]
    >(`/api/admin/qrcode${branchId ? `?branchId=${branchId}` : ""}`),
  generateQrCode: (menuUrl: string, branchId?: string) =>
    fetcher<{
      _id: string;
      menuUrl: string;
      qrCodeImageUrl: string;
      isActive: boolean;
    }>("/api/admin/qrcode", {
      method: "POST",
      body: JSON.stringify({ menuUrl, ...(branchId ? { branchId } : {}) }),
    }),
  deleteQrCode: (id: string) =>
    fetcher<void>(`/api/admin/qrcode/${id}`, {
      method: "DELETE",
    }),

  // 7. Analytics
  getAnalytics: (startDate?: string, endDate?: string) => {
    const params = new URLSearchParams();
    if (startDate) params.append("startDate", startDate);
    if (endDate) params.append("endDate", endDate);
    const queryString = params.toString();
    return fetcher<AnalyticsData>(
      `/api/admin/analytics${queryString ? `?${queryString}` : ""}`,
    );
  },

  getWaiterPerformance: (params: { branchId: string; waiterId: string; range: string }) => {
    const searchParams = new URLSearchParams();
    if (params.branchId) searchParams.append("branchId", params.branchId);
    if (params.waiterId) searchParams.append("waiterId", params.waiterId);
    if (params.range) searchParams.append("range", params.range);
    
    return fetcher<WaiterPerformanceData>(`/api/admin/analytics/waiter-performance?${searchParams.toString()}`);
  },

  getWaiterOrders: (params: { branchId: string; waiterId: string; range: string }) => {
    const searchParams = new URLSearchParams();
    if (params.branchId) searchParams.append("branchId", params.branchId);
    if (params.waiterId) searchParams.append("waiterId", params.waiterId);
    if (params.range) searchParams.append("range", params.range);
    
    return fetcher<WaiterOrderHistoryRow[]>(`/api/admin/analytics/waiter-orders?${searchParams.toString()}`);
  },

  getCashierPerformance: (params: { branchId: string; range: string; cashierId?: string }) => {
    const searchParams = new URLSearchParams();
    if (params.branchId) searchParams.append("branchId", params.branchId);
    if (params.range) searchParams.append("range", params.range);
    if (params.cashierId) searchParams.append("cashierId", params.cashierId);
    
    return fetcher<{ data: CashierPerformanceData }>(`/api/admin/analytics/cashier-performance?${searchParams.toString()}`);
  },

  // 8. Dashboard (single aggregated call)
  getDashboard: (branchId?: string) => {
    const params = branchId ? `?branchId=${branchId}` : "";
    return fetcher<{ success: boolean; data: DashboardData }>(
      `/api/admin/dashboard${params}`,
      undefined,
      { unwrap: false },
    );
  },

  // Reports (Phase 10)
  getTodayReport: (branchId?: string) => {
    const params = branchId ? `?branchId=${branchId}` : "";
    return fetcher<TodayReport>(`/api/admin/reports/today${params}`);
  },

  // 9. Notifications
  getNotifications: (params?: { limit?: number; unreadOnly?: boolean; type?: string }) => {
    const searchParams = new URLSearchParams();
    if (params?.limit) searchParams.append("limit", String(params.limit));
    if (params?.unreadOnly) searchParams.append("unreadOnly", "true");
    if (params?.type) searchParams.append("type", params.type);
    const queryString = searchParams.toString();
    return fetcher<{
      data: AdminNotification[];
      totalCount: number;
      unreadCount: number;
      pageSize: number;
    }>(
      `/api/admin/notifications${queryString ? `?${queryString}` : ""}`,
      undefined,
      { unwrap: false },
    );
  },
  markNotificationRead: (id: string) =>
    fetcher<{ success: boolean }>(`/api/admin/notifications/${id}/read`, {
      method: "PATCH",
    }),
  markAllNotificationsRead: () =>
    fetcher<{ success: boolean }>("/api/admin/notifications/read-all", {
      method: "PATCH",
    }),
};
