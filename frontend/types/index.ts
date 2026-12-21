export * from "./inventory";
export * from "./expense";
export * from "./purchase";
export * from "./report";

export interface OpeningHour {
  dayOfWeek: number;
  openTime?: string;
  closeTime?: string;
  isClosed: boolean;
}

export interface SocialLink {
  platform: string;
  url: string;
  isActive: boolean;
}

export interface RestaurantSettings {
  id?: string;
  name: string;
  nameAm?: string;
  description?: string;
  operatingHours?: string;
  address?: string;
  phone?: string;
  email?: string;
  facebookUrl?: string;
  instagramUrl?: string;
  websiteUrl?: string;
  isOpen?: boolean;
  taxRate?: number;
  bannerUrl?: string;
  openingHours?: OpeningHour[];
  socialLinks?: SocialLink[];
  settings: {
    logoUrl?: string;
    primaryColor?: string;
    secondaryColor?: string;
    bannerUrl?: string;
    printProfile?: {
      paperWidth: number;
      headerText?: string;
      footerText?: string;
      showLogo?: boolean;
      itemNameLanguage?: "en" | "am";
      kitchenCopies?: number;
      autoPrintKitchen?: boolean;
    };
  };
}

export interface Category {
  id: string;
  name: string;
  nameAm?: string;
  displayOrder: number;
  isActive: boolean;
  foodsCount?: number;
  availabilityTimes?: {
    startTime: string;
    endTime: string;
  };
}

export interface Food {
  id: string;
  categoryId: string;
  name: string;
  nameAm?: string;
  description?: string;
  descriptionAm?: string;
  price: number;
  imageUrl?: string;
  imageUrls?: string[];
  thumbnailUrl?: string;
  dietarySummary?: string[];
  isAvailable: boolean;
  isSpicy?: boolean;
  isVegan?: boolean;
  isVegetarian?: boolean;
  isGlutenFree?: boolean;
  isPopular?: boolean;
  isNewItem?: boolean;
  crossSellItemIds?: string[];
}

export interface Promotion {
  id: string;
  title: string;
  titleAm?: string;
  description: string;
  descriptionAm?: string;
  imageUrl?: string;
  discountPercentage?: number;
  startDate?: string;
  endDate?: string;
  isActive: boolean;
  foodId?: string;
}

export interface PublicMenuResponse {
  settings: RestaurantSettings;
  categories: (Category & { foods: Food[] })[];
  promotions: Promotion[];
}

export interface FoodDetail extends Food {
  activePromotion?: Pick<
    Promotion,
    "id" | "title" | "titleAm" | "discountPercentage"
  > | null;
}

export interface AnalyticsData {
  totalScans: number;
  totalFoodViews: number;
  mostViewedFoods: {
    foodId: string;
    name: string;
    views: number;
  }[];
  busyHours: {
    hour: number;
    count: number;
  }[];
}

export interface CartItem {
  food: Food;
  quantity: number;
  selectedOptions?: string[];
}

// NOTE (Phase 2): This OrderStatus/Order pair models the CUSTOMER-FACING
// checkout order (see app/checkout, app/order/[orderId], lib/api/public.ts).
// It does NOT match the Phase 2 admin waiter order workflow — see
// WaiterOrder/WaiterOrderStatus below for that.
export type OrderStatus = "Draft" | "Pending" | "Preparing" | "Ready" | "Completed";
export type PaymentStatus = "Unpaid" | "Paid" | "Failed";

export interface OrderItem {
  foodId: string;
  name: string;
  price: number;
  quantity: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  trackingCode?: string;
  customerName: string;
  tableNumber: string;
  items: OrderItem[];
  totalAmount: number;
  subtotal: number;
  taxAmount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  tx_ref?: string;
  customerFeedback?: {
    rating: number;
    comment?: string;
  };
  createdAt: string;
}

// NOTE (Phase 2): This ServiceRequest is the CUSTOMER-FACING "call waiter"
// signal (see components/customer/CallWaiterButton.tsx). It's minimal
// (no request type, only Active/Resolved). Phase 2 Part 3 uses the richer
// TableServiceRequest type below instead.
export interface ServiceRequest {
  id: string;
  tableNumber: string;
  status: "Active" | "Resolved";
  createdAt: string;
}

/* ======================================================================
   PHASE 2 — PART 1: TABLE MANAGEMENT
   ====================================================================== */

export type TableStatus = "AVAILABLE" | "OCCUPIED" | "RESERVED" | "CLEANING";

/**
 * Lightweight, read-only order summary shown on a table card / table detail.
 * Computed from a WaiterOrder (see below) — not stored independently.
 */
export interface TableOrderSummary {
  id: string;
  itemCount: number;
  total: number;
  openedAt: string; // ISO timestamp
  items?: WaiterOrderItem[];
  status?: WaiterOrderStatus;
  subtotal?: number;
  taxAmount?: number;
  billRequested?: boolean;
  waiterName?: string;
}

export interface Table {
  id: string;
  branchId: string;
  tableNumber: number;
  capacity: number;
  status: TableStatus;
  assignedWaiter?: string;
  assignedWaiterId?: string;
  reservedForName?: string;
  reservedAt?: string;
  activeOrder?: TableOrderSummary | null;
  hasPendingServiceRequest?: boolean;
}

/* ======================================================================
   PHASE 2 — PART 2: ORDERS & WAITER WORKFLOW
   ====================================================================== */

export type WaiterOrderStatus =
  | "DRAFT"
  | "OPEN"
  | "SUBMITTED"
  | "IN_PROGRESS"
  | "SERVED"
  | "COMPLETED"
  | "CANCELLED";

export interface WaiterOrderItem {
  id: string;
  foodId: string;
  name: string;
  price: number;
  quantity: number;
  notes?: string;
  quickNotes?: string[];
}

export interface WaiterOrder {
  id: string;
  branchId: string;
  tableId: string;
  tableNumber: number;
  status: WaiterOrderStatus;
  assignedByCashier?: boolean;
  trackingCode?: string;
  customerName?: string;
  customerPhone?: string;
  items: WaiterOrderItem[];
  subtotal: number;
  taxAmount: number;
  total: number;
  createdAt: string;
  submittedAt?: string;
  servedAt?: string;
  completedAt?: string;
}

/* ======================================================================
   PHASE 2 — PART 3: SERVICE REQUESTS
   ====================================================================== */

export type ServiceRequestType = "CALL_WAITER" | "REQUEST_BILL" | "ASSISTANCE";
export type TableServiceRequestStatus = "PENDING" | "ACCEPTED" | "RESOLVED";

export interface TableServiceRequest {
  id: string;
  branchId: string;
  tableId: string;
  tableNumber: number;
  type: ServiceRequestType;
  status: TableServiceRequestStatus;
  createdAt: string;
}

export interface Organization {
  id: string;
  name: string;
  nameAm?: string;
}

export interface Branch {
  id: string;
  organizationId: string;
  name: string;
  nameAm?: string;
  address?: string;
  phone?: string;
  status: "active" | "inactive";
  isActive?: boolean;
  settings?: {
    logoUrl?: string;
    primaryColor?: string;
    secondaryColor?: string;
    bannerUrl?: string;
  };
}

export type UserRole =
  | "OWNER"
  | "MANAGER"
  | "CASHIER"
  | "WAITER";

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface Staff extends AdminUser {
  branchId?: string;
  isActive: boolean;
  createdAt?: string;
}

export interface ActivityLogEntry {
  id: string;
  userId: string;
  action: "CREATE" | "UPDATE" | "DELETE" | "LOGIN" | "LOGOUT" | "STATUS_CHANGE";
  entityType: string;
  entityId: string;
  description: string;
  metadata?: Record<string, unknown>;
  branchId?: string;
  createdAt: string;
  user?: { id: string; name: string; role: UserRole };
}

export interface StaffActivityResponse {
  logs: ActivityLogEntry[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export interface AuthResponse {
  token: string;
  user: AdminUser;
}