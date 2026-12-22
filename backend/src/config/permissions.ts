import { UserRole } from '../models/User';

/**
 * Central role-permission matrix. The product has exactly two roles:
 * OWNER (all branches, all actions) and ADMIN (their assigned branches).
 */
export const STAFF_READ_ROLES: UserRole[] = [UserRole.OWNER, UserRole.ADMIN];
export const MENU_MANAGER_ROLES: UserRole[] = [UserRole.OWNER, UserRole.ADMIN];
export const ORDER_ADMIN_ROLES: UserRole[] = [UserRole.OWNER, UserRole.ADMIN];
export const ANALYTICS_ROLES: UserRole[] = [UserRole.OWNER, UserRole.ADMIN];
export const STAFF_MANAGER_ROLES: UserRole[] = [UserRole.OWNER, UserRole.ADMIN];
export const OWNER_ONLY: UserRole[] = [UserRole.OWNER];
