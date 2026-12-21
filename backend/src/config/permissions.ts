import { UserRole } from '../models/User';

/**
 * Central role-permission matrix.
 *
 * Single source of truth for which roles may perform which class of action,
 * shared across route guards so the backend never silently over-exposes an
 * endpoint the UI has restricted. Add new capability groups here instead of
 * sprinkling inline `authorize(...)` arrays around the routers.
 */

// Every authenticated staff member (incl. WAITER) may READ menu data,
// because waiter POS flows build orders straight from the food list.
export const STAFF_READ_ROLES: UserRole[] = [UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.WAITER];

// Menu/branding CRUD is a manager duty.
export const MENU_MANAGER_ROLES: UserRole[] = [UserRole.OWNER, UserRole.MANAGER];

// QR codes are a manager duty.
export const QR_MANAGER_ROLES: UserRole[] = [UserRole.OWNER, UserRole.MANAGER];

// Cash-register & settlement duties.
export const CASHIER_ROLES: UserRole[] = [UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER];

// Order-level admin actions that touch money/table assignment (split, void
// approval, bulk cancel, re-assign waiter). Waiters run the happy-path
// lifecycle (submit/serve/complete) but must not do these.
export const ORDER_ADMIN_ROLES: UserRole[] = [UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER];

// Aggregated org/branch analytics.
export const ANALYTICS_ROLES: UserRole[] = [UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER];

// Waiters may read their OWN performance/history (endpoints stay self-scoped).
export const WAITER_SELF_ANALYTICS_ROLES: UserRole[] = [
  UserRole.OWNER,
  UserRole.MANAGER,
  UserRole.CASHIER,
  UserRole.WAITER,
];