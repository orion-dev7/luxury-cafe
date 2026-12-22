import { Category, Food, RestaurantSettings } from "@/types";

const CACHE_PREFIX = "digital_menu_cache_v2:";

export interface MenuCache {
  branchId: string;
  updatedAt?: string;
  settings: RestaurantSettings;
  categories: Category[];
  foods: Food[];
  savedAt: number;
}

const EMPTY: MenuCache = {
  branchId: "",
  settings: { name: "", settings: {} },
  categories: [],
  foods: [],
  savedAt: 0,
};

const cacheKey = (branchId: string) => `${CACHE_PREFIX}${branchId}`;

/**
 * Save the branch menu under a key versioned by branch id + `updatedAt`.
 * Each branch has its own slot so an offline customer keeps the branch they
 * were viewing.
 */
export function saveMenuToCache(data: {
  branchId: string;
  updatedAt?: string;
  settings: RestaurantSettings;
  categories: Category[];
  foods: Food[];
}) {
  if (!data.branchId) return;
  try {
    const cache: MenuCache = { ...data, savedAt: Date.now() };
    window.localStorage.setItem(cacheKey(data.branchId), JSON.stringify(cache));
  } catch {
    // storage quota/unavailable — cache silently skipped
  }
}

/**
 * Load the cached menu for a branch. When `updatedAt` is provided, a cached
 * copy from a different menu version is treated as stale (miss).
 */
export function loadMenuFromCache(
  branchId: string,
  updatedAt?: string,
): MenuCache {
  if (typeof window === "undefined" || !branchId) return EMPTY;
  try {
    const raw = window.localStorage.getItem(cacheKey(branchId));
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<MenuCache>;
    if (parsed.branchId && parsed.branchId !== branchId) return EMPTY;
    if (updatedAt && parsed.updatedAt && parsed.updatedAt !== updatedAt) {
      return EMPTY;
    }
    return {
      branchId,
      updatedAt:
        typeof parsed.updatedAt === "string" ? parsed.updatedAt : undefined,
      settings: parsed.settings ?? EMPTY.settings,
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      foods: Array.isArray(parsed.foods) ? parsed.foods : [],
      savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : 0,
    };
  } catch {
    return EMPTY;
  }
}

export function hasMenuCache(branchId: string): boolean {
  if (typeof window === "undefined" || !branchId) return false;
  try {
    return !!window.localStorage.getItem(cacheKey(branchId));
  } catch {
    return false;
  }
}
