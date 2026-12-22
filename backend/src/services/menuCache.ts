import { env } from '../config/env';

export interface MenuCacheEntry {
  at: number;
  etag: string;
  updatedAt: string;
  payload: Record<string, unknown>;
}

/**
 * Per-branch public menu cache. Writes invalidate the affected branch
 * explicitly; TTL is only a safety net if an invalidation is ever missed.
 */
const menuCache = new Map<string, MenuCacheEntry>();

export const MENU_CACHE_TTL_MS = env.MENU_CACHE_TTL_MS;

export function getMenuCacheEntry(branchId: string): MenuCacheEntry | null {
  const entry = menuCache.get(branchId);
  if (!entry) return null;
  if (Date.now() - entry.at >= MENU_CACHE_TTL_MS) {
    menuCache.delete(branchId);
    return null;
  }
  return entry;
}

export function setMenuCacheEntry(branchId: string, entry: MenuCacheEntry): void {
  menuCache.set(branchId, entry);
}

export function invalidateMenuCache(branchId?: unknown): void {
  if (branchId == null || String(branchId) === '') {
    menuCache.clear();
    return;
  }
  menuCache.delete(String(branchId));
}

export function menuCacheSize(): number {
  return menuCache.size;
}
