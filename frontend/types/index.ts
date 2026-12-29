/* ────────────────────────────────────────────────────────────────────────
   Core domain types — Luxury Café multi-branch digital menu.

   Products are simple ETB numbers (VAT-inclusive); integer santim is a
   later-phase migration. Keep every shape aligned with the backend
   controllers in `backend/src/controllers`.
   ──────────────────────────────────────────────────────────────────────── */

export type UserRole = "OWNER" | "ADMIN";

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  /** Branches this user may manage. Empty for an OWNER (all branches). */
  branchIds: string[];
}

export interface AuthResponse {
  admin: AdminUser;
}

/* ─── Branch & settings ─────────────────────────────────────────────── */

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

export type PaymentProvider = "TELEBIRR" | "CBE" | "OTHER";

export interface PaymentAccount {
  provider: PaymentProvider;
  accountName: string;
  accountNumber: string;
  isDefault?: boolean;
  instructions?: string;
}

export interface DeliveryZone {
  name: string;
  fee: number;
  minOrder: number;
  isActive: boolean;
}

export interface PrintProfile {
  paperWidth: number;
  headerText?: string;
  footerText?: string;
  showLogo?: boolean;
  itemNameLanguage?: "en" | "am" | "om";
}

export interface BranchSettings {
  logoUrl?: string | null;
  primaryColor?: string;
  secondaryColor?: string;
  bannerUrl?: string | null;
  printProfile?: PrintProfile | null;
}

export interface RestaurantSettings {
  id?: string;
  name: string;
  nameAm?: string;
  nameOm?: string;
  tin?: string;
  slug?: string;
  description?: string;
  operatingHours?: string;
  address?: string;
  phone?: string;
  email?: string;
  websiteUrl?: string;
  facebookUrl?: string;
  instagramUrl?: string;
  youtubeUrl?: string;
  tiktokUrl?: string;
  xUrl?: string;
  isOpen?: boolean;
  isAcceptingOrders?: boolean;
  taxRate?: number;
  bannerUrl?: string | null;
  openingHours?: OpeningHour[];
  socialLinks?: SocialLink[];
  paymentAccounts?: PaymentAccount[];
  deliveryEnabled?: boolean;
  deliveryZones?: DeliveryZone[];
  deliveryHours?: string;
  telegramGroupId?: string;
  settings: BranchSettings;
}

export interface Branch {
  id: string;
  name: string;
  nameAm?: string;
  nameOm?: string;
  tin?: string;
  slug: string;
  description?: string;
  address?: string;
  phone?: string;
  email?: string;
  websiteUrl?: string;
  taxRate: number;
  operatingHours?: string;
  isOpen: boolean;
  isAcceptingOrders: boolean;
  bannerUrl?: string | null;
  settings?: BranchSettings;
  openingHours?: OpeningHour[];
  socialLinks?: SocialLink[];
  paymentAccounts?: PaymentAccount[];
  deliveryEnabled: boolean;
  deliveryZones?: DeliveryZone[];
  deliveryHours?: string;
  telegramGroupId?: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface PublicBranch {
  id: string;
  name: string;
  nameAm?: string;
  nameOm?: string;
  slug: string;
  address?: string;
  phone?: string;
  bannerUrl?: string | null;
  logoUrl?: string | null;
  isOpen: boolean;
  isAcceptingOrders: boolean;
  deliveryEnabled: boolean;
}

/* ─── Menu ──────────────────────────────────────────────────────────── */

export interface Category {
  id: string;
  branchId: string;
  name: string;
  nameAm?: string;
  nameOm?: string;
  displayOrder: number;
  isActive: boolean;
  foods?: Food[];
  createdAt?: string;
  updatedAt?: string;
}

export type Allergen =
  | "NUTS"
  | "GLUTEN"
  | "DAIRY"
  | "EGGS"
  | "SOY"
  | "SESAME"
  | "FISH"
  | "SHELLFISH";

export interface FoodOption {
  id: string;
  name: string;
  nameAm?: string;
  nameOm?: string;
  priceDelta: number;
  isDefault?: boolean;
  isAvailable?: boolean;
  sortOrder?: number;
}

export interface FoodOptionGroup {
  id: string;
  name: string;
  nameAm?: string;
  nameOm?: string;
  description?: string;
  descriptionAm?: string;
  descriptionOm?: string;
  required?: boolean;
  minSelections?: number;
  maxSelections?: number;
  sortOrder?: number;
  isActive?: boolean;
  options: FoodOption[];
}

export interface Food {
  id: string;
  branchId: string;
  categoryId: string;
  name: string;
  nameAm?: string;
  nameOm?: string;
  description?: string;
  descriptionAm?: string;
  descriptionOm?: string;
  price: number;
  imageUrls: string[];
  sortOrder?: number;
  isAvailable: boolean;
  isSoldOut?: boolean;
  isPopular: boolean;
  isChefRecommended: boolean;
  isNewItem: boolean;
  isVegetarian: boolean;
  isVegan: boolean;
  isHalal: boolean;
  isSpicy: boolean;
  containsNuts: boolean;
  isGlutenFree: boolean;
  optionGroups?: FoodOptionGroup[];
  allergens?: Allergen[];
  prepMinutes?: number;
  relatedFoodIds?: string[];
  /** Server-enriched first image for fast card rendering. */
  thumbnailUrl?: string;
  /** Server-enriched display-ready dietary labels. */
  dietarySummary?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CompleteMenuResponse {
  restaurant: RestaurantSettings;
  categories: Category[];
  foods: Food[];
  updatedAt?: string;
}

export interface ResolvedTable {
  branchId: string;
  branchSlug: string;
  branchName: string;
  branchNameAm?: string;
  branchNameOm?: string;
  tableId: string;
  tableNumber: number;
  label?: string;
  capacity?: number;
}

/* ─── Orders & payments ─────────────────────────────────────────────── */

export type OrderStatus =
  | "AWAITING_PAYMENT"
  | "PAID"
  | "PREPARING"
  | "READY"
  | "OUT_FOR_DELIVERY"
  | "COMPLETED"
  | "CANCELLED"
  | "EXPIRED";

export type PaymentStatus =
  | "UNPAID"
  | "SUBMITTED"
  | "VERIFYING"
  | "NEEDS_REVIEW"
  | "NEEDS_PROOF"
  | "PAID"
  | "FAILED"
  | "REFUNDED";

export type CancelRequestStatus =
  | "PENDING"
  | "APPROVED"
  | "DECLINED"
  | "WITHDRAWN";

export type OrderType = "DINE_IN" | "PICKUP" | "DELIVERY";

export interface DeliveryAddress {
  line1: string;
  landmark?: string;
  phone?: string;
}

export interface OrderStatusEvent {
  status: OrderStatus;
  at: string;
  /** Customer-safe machine code used on the public tracking timeline. */
  code?: string;
  note?: string;
  by?: string;
}

export interface SelectedOrderOption {
  groupId: string;
  groupName: string;
  groupNameAm?: string;
  groupNameOm?: string;
  optionId: string;
  optionName: string;
  optionNameAm?: string;
  optionNameOm?: string;
  priceDelta: number;
}

export interface AdminOrderItem {
  id: string;
  orderId?: string;
  foodId?: string;
  name: string;
  nameAm?: string;
  nameOm?: string;
  basePrice?: number;
  optionsPrice?: number;
  selectedOptions?: SelectedOrderOption[];
  unitPrice: number;
  quantity: number;
  subtotal: number;
  notes?: string;
}

export type VerifyStatus =
  | "PENDING"
  | "VERIFIED"
  | "NOT_FOUND"
  | "MISMATCH"
  | "ERROR";

export interface SettlementMatch {
  matched?: boolean;
  confidence?: number;
  ambiguous?: boolean;
  reason?: string;
}

export interface PaymentAttemptEvidence {
  id: string;
  orderId?: string;
  branchId?: string;
  bank: string;
  reference: string;
  referenceRaw?: string;
  phone?: string;
  screenshotUrl?: string;
  submittedBy?: "CUSTOMER" | "ADMIN";
  idempotencyKey?: string;
  verifyRequestId?: string;
  verifyStatus: VerifyStatus;
  verifyHttpStatus?: number;
  reason?: string;
  verifiedAmount?: number;
  currency?: string;
  senderName?: string;
  receiverName?: string;
  settlementMatch?: SettlementMatch;
  rawSubmit?: Record<string, unknown>;
  rawResult?: unknown;
  reviewDecision?: "APPROVED" | "REJECTED" | "REFUNDED";
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNote?: string;
  createdAt: string;
}

export interface AdminOrder {
  id: string;
  branchId: string;
  orderNumber: string;
  publicToken: string;
  orderType: OrderType;
  tableId?: string;
  tableNumber?: number;
  customerName: string;
  customerPhone?: string;
  deliveryAddress?: DeliveryAddress;
  deliveryZoneName?: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  subtotal: number;
  vat: number;
  deliveryFee: number;
  total: number;
  notes?: string;
  paymentReference?: string;
  paymentMethod?: string;
  paymentAccount?: string;
  paidAt?: string;
  paidAmount?: number;
  refundedAmount?: number;
  refundMethod?: string;
  refundReference?: string;
  refundNote?: string;
  refundedAt?: string;
  reviewNote?: string;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  /** Customer-safe rejection explanation (never the internal review note). */
  rejectionReason?: string;
  expiresAt?: string;
  cancelRequestedAt?: string;
  cancelRequestNote?: string;
  cancelRequestStatus?: CancelRequestStatus;
  cancelRequestResolvedAt?: string;
  cancelRequestDecisionNote?: string;
  cancelledAt?: string;
  cancelReason?: string;
  statusHistory?: OrderStatusEvent[];
  items: AdminOrderItem[];
  paymentAttempts?: PaymentAttemptEvidence[];
  latestAttempt?: PaymentAttemptEvidence | null;
  createdAt: string;
  updatedAt?: string;
}

export interface PublicOrderItem {
  id: string;
  foodId?: string;
  name: string;
  nameAm?: string;
  nameOm?: string;
  basePrice?: number;
  optionsPrice?: number;
  selectedOptions?: SelectedOrderOption[];
  unitPrice: number;
  quantity: number;
  subtotal: number;
  notes?: string;
}

export interface PublicOrderBranch {
  id: string;
  name: string;
  nameAm?: string;
  nameOm?: string;
  slug?: string;
  phone?: string;
  address?: string;
  tin?: string;
  logoUrl?: string | null;
  taxRate?: number;
  printProfile?: PrintProfile | null;
  paymentAccounts: Array<{
    provider: PaymentProvider;
    accountName: string;
    accountNumber: string;
    isDefault?: boolean;
    instructions?: string;
  }>;
}

export interface PublicPaymentAttempt {
  id: string;
  bank: string;
  reference: string;
  verifyStatus: VerifyStatus;
  reason?: string;
  createdAt: string;
}

export interface PublicOrder {
  id: string;
  orderNumber: string;
  publicToken: string;
  orderType: OrderType;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  /** True when staff explicitly rejected the submitted payment. */
  paymentRejected?: boolean;
  /** Optional customer-safe rejection message from the branch. */
  rejectionReason?: string;
  customerName: string;
  customerPhone?: string;
  tableNumber?: number;
  deliveryAddress?: DeliveryAddress;
  deliveryZoneName?: string;
  subtotal: number;
  net?: number;
  vat: number;
  taxRate?: number;
  deliveryFee: number;
  total: number;
  notes?: string;
  expiresAt?: string;
  createdAt: string;
  updatedAt?: string;
  paidAt?: string;
  cancelRequestedAt?: string;
  cancelRequestNote?: string;
  cancelRequestStatus?: CancelRequestStatus;
  cancelRequestResolvedAt?: string;
  cancelRequestDecisionNote?: string;
  cancelledAt?: string;
  refundedAt?: string;
  paymentMethod?: string;
  paymentReference?: string;
  proofRequestNote?: string;
  statusHistory?: OrderStatusEvent[];
  latestPaymentAttempt?: PublicPaymentAttempt | null;
  branch: PublicOrderBranch;
  items: PublicOrderItem[];
}

export interface OrderQuote {
  subtotal: number;
  vat: number;
  net: number;
  deliveryFee: number;
  total: number;
  zoneName?: string;
  taxRate: number;
  itemCount: number;
}

/* ─── Staff, tables, notifications ─────────────────────────────────── */

export interface Staff {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  branchIds: string[];
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Table {
  id: string;
  branchId: string;
  tableNumber: number;
  label?: string;
  capacity: number;
  isActive: boolean;
  /** Whether a QR token is stored (raw token is never exposed). */
  hasToken?: boolean;
  lastTokenRotatedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TableQrSheetItem {
  id: string;
  tableNumber: number;
  label?: string;
  capacity: number;
  isActive: boolean;
  url: string;
  qrDataUrl: string;
}

export interface TableQrSheet {
  branch: {
    id: string;
    name: string;
    nameAm?: string;
    slug: string;
  };
  generatedAt: string;
  tables: TableQrSheetItem[];
}

export type NotificationType =
  | "ORDER_PAID"
  | "PAYMENT_NEEDS_REVIEW"
  | "PAYMENT_FAILED"
  | "ORDER_PREPARING"
  | "ORDER_READY"
  | "ORDER_OUT_FOR_DELIVERY"
  | "ORDER_DELIVERED"
  | "ORDER_CANCEL_REQUESTED"
  | "ORDER_CANCELLED"
  | "DAILY_SUMMARY"
  | "SYSTEM";

export type NotificationChannel =
  | "SSE"
  | "PUSH"
  | "TELEGRAM_OWNER"
  | "TELEGRAM_BRANCH"
  | "SMS";

export type DeliveryStatus =
  | "PENDING"
  | "SENT"
  | "FAILED"
  | "DEAD"
  | "SKIPPED";

export interface NotificationDelivery {
  id: string;
  channel: NotificationChannel;
  status: DeliveryStatus;
  attempts: number;
  nextAttemptAt?: string;
  leaseUntil?: string;
  lockedBy?: string;
  lastError?: string;
  providerMessageId?: string;
  target?: string;
  sentAt?: string;
  deliveredAt?: string;
  dlrStatus?: string;
}

export interface NotificationEventItem {
  id: string;
  type: NotificationType | string;
  branchId: string;
  orderId?: string;
  dedupeKey: string;
  title: string;
  message: string;
  payload?: Record<string, unknown>;
  sseEvent?: string;
  deliveries: NotificationDelivery[];
  createdAt: string;
  updatedAt?: string;
}

export interface NotificationEventsResponse {
  events: NotificationEventItem[];
  totalCount: number;
}

export interface NotificationChannelStatus {
  branchId: string | null;
  orderTimezone: string;
  telegram: {
    configured: boolean;
    webhookSecretConfigured: boolean;
    botUsername: string | null;
    ownerPaired: boolean;
    ownerChatCount: number;
    branchGroupPaired: boolean;
    branchGroupId: string | null;
  };
  sms: {
    provider: string;
    configured: boolean;
    senderId: string | null;
  };
  push: {
    configured: boolean;
    publicKey: string | null;
    activeSubscriptions: number;
    mySubscriptions: number;
  };
  sse: {
    connectedClients: number;
  };
}

export interface TelegramPairingCode {
  code: string;
  purpose: "OWNER" | "BRANCH";
  expiresAt: string;
  botUsername: string | null;
  deepLink: string | null;
  command: string;
}

export interface PushConfig {
  configured: boolean;
  publicKey: string | null;
  activeSubscriptions: number;
  mySubscriptions: number;
}

export interface NotificationItem {
  id: string;
  branchId?: string;
  userId?: string;
  type: NotificationType | string;
  title: string;
  message: string;
  data?: Record<string, unknown>;
  isRead: boolean;
  readAt?: string;
  createdAt: string;
}

export interface NotificationsResponse {
  success: boolean;
  data: NotificationItem[];
  totalCount: number;
  unreadCount: number;
  pageSize: number;
}

/* ─── Dashboard & reports ───────────────────────────────────────────── */

export interface DashboardTopItem {
  name: string;
  nameAm?: string;
  nameOm?: string;
  quantity: number;
  revenue: number;
}

export interface DashboardBranch {
  id: string;
  name: string;
  nameAm?: string;
  nameOm?: string;
  isOpen: boolean;
  isAcceptingOrders: boolean;
  deliveryEnabled: boolean;
}

export interface DashboardComparison {
  label: "yesterday";
  dateKey: string;
  previous: {
    revenue: number;
    orderCount: number;
    avgOrder: number;
    needsReview: number;
  };
  delta: {
    revenuePct: number | null;
    orderCountPct: number | null;
    avgOrderPct: number | null;
  };
}

export interface DashboardData {
  todayOrders: number;
  todayRevenue: number;
  avgOrder: number;
  activeOrders: number;
  awaitingPayment: number;
  needsReview: number;
  comparison?: DashboardComparison;
  topItems: DashboardTopItem[];
  recentOrders: AdminOrder[];
  liveOrders?: AdminOrder[];
  branchCount: number;
  branch: DashboardBranch | null;
}

export interface ReportSummary {
  orderCount: number;
  revenue: number;
  vat: number;
  deliveryFees: number;
  avgOrder: number;
  from: string;
  to: string;
}

export interface ReportDayRow {
  date: string;
  orders: number;
  revenue: number;
}

export interface ReportHourRow {
  /** Local wall-clock hour (0–23) in Africa/Addis_Ababa. */
  hour: number;
  orders: number;
  revenue: number;
}

export interface ReportRefunds {
  count: number;
  amount: number;
}

export interface ReportTypeRow {
  type: string;
  orders: number;
  revenue: number;
}

export interface ReportItemRow {
  name: string;
  nameAm?: string;
  nameOm?: string;
  quantity: number;
  revenue: number;
}

export interface ReportMethodRow {
  method: string;
  orders: number;
  revenue: number;
}

export interface ReportsData {
  summary: ReportSummary;
  compare?: { summary: ReportSummary };
  byDay: ReportDayRow[];
  byHour: ReportHourRow[];
  byType: ReportTypeRow[];
  byPaymentMethod: ReportMethodRow[];
  topItems: ReportItemRow[];
  refunds: ReportRefunds;
}
