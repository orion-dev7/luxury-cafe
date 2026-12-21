import { Category, Food, Promotion, RestaurantSettings } from "@/types";

const CACHE_KEY = "digital_menu_cache";

export interface MenuCache {
  settings: RestaurantSettings;
  categories: Category[];
  foods: Food[];
  promotions: Promotion[];
  savedAt: number;
}

const EMPTY: MenuCache = {
  settings: { name: "", settings: {} },
  categories: [],
  foods: [],
  promotions: [],
  savedAt: 0,
};

export function saveMenuToCache(data: Pick<MenuCache, "settings" | "categories" | "foods" | "promotions">) {
  try {
    const cache: MenuCache = { ...data, savedAt: Date.now() };
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // storage quota/unavailable — cache silently skipped
  }
}

export function loadMenuFromCache(): MenuCache {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<MenuCache>;
    return {
      settings: parsed.settings ?? EMPTY.settings,
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      foods: Array.isArray(parsed.foods) ? parsed.foods : [],
      promotions: Array.isArray(parsed.promotions) ? parsed.promotions : [],
      savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : 0,
    };
  } catch {
    return EMPTY;
  }
}

export function hasMenuCache(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return !!window.localStorage.getItem(CACHE_KEY);
  } catch {
    return false;
  }
}