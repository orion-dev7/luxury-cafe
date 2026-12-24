/* ────────────────────────────────────────────────────────────────────────
   Persistent guest favorites — localStorage-backed, versioned and safe
   against corrupt/legacy payloads. Pure store helpers are unit-tested.
   ──────────────────────────────────────────────────────────────────────── */

export const FAVORITES_STORAGE_KEY = "dms_favorites_v1";
export const FAVORITES_VERSION = 1 as const;

export interface FavoritesStore {
  version: typeof FAVORITES_VERSION;
  /** Branch id → ordered list of favorite food ids. */
  branches: Record<string, string[]>;
}

export const EMPTY_FAVORITES: FavoritesStore = {
  version: FAVORITES_VERSION,
  branches: {},
};

const cleanIdList = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const id = entry.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
};

/** Parse a raw localStorage payload into a valid store (never throws). */
export function parseFavorites(raw: string | null | undefined): FavoritesStore {
  if (!raw) return { version: FAVORITES_VERSION, branches: {} };
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") {
      return { version: FAVORITES_VERSION, branches: {} };
    }
    const record = parsed as { version?: unknown; branches?: unknown };
    if (record.version !== FAVORITES_VERSION) {
      return { version: FAVORITES_VERSION, branches: {} };
    }
    if (!record.branches || typeof record.branches !== "object") {
      return { version: FAVORITES_VERSION, branches: {} };
    }
    const branches: Record<string, string[]> = {};
    for (const [branchId, ids] of Object.entries(
      record.branches as Record<string, unknown>,
    )) {
      const cleanBranch = branchId.trim();
      if (!cleanBranch) continue;
      const clean = cleanIdList(ids);
      if (clean.length > 0) branches[cleanBranch] = clean;
    }
    return { version: FAVORITES_VERSION, branches };
  } catch {
    return { version: FAVORITES_VERSION, branches: {} };
  }
}

export function serializeFavorites(store: FavoritesStore): string {
  return JSON.stringify(store);
}

/** Favorites for one branch (fresh array; never mutates the store). */
export function listFavorites(
  store: FavoritesStore,
  branchId: string | null | undefined,
): string[] {
  if (!branchId) return [];
  return [...(store.branches[branchId] ?? [])];
}

export function isFavoriteInStore(
  store: FavoritesStore,
  branchId: string | null | undefined,
  foodId: string,
): boolean {
  if (!branchId) return false;
  return (store.branches[branchId] ?? []).includes(foodId);
}

/** Immutably toggle a favorite. Removing the last item drops the branch key. */
export function toggleFavoriteInStore(
  store: FavoritesStore,
  branchId: string | null | undefined,
  foodId: string,
): FavoritesStore {
  if (!branchId || !foodId) return store;
  const current = store.branches[branchId] ?? [];
  const next = current.includes(foodId)
    ? current.filter((id) => id !== foodId)
    : [...current, foodId];
  const branches = { ...store.branches };
  if (next.length > 0) branches[branchId] = next;
  else delete branches[branchId];
  return { version: FAVORITES_VERSION, branches };
}

/** Remove favorites that no longer exist on the branch menu (stale-safe). */
export function pruneFavoritesInStore(
  store: FavoritesStore,
  branchId: string | null | undefined,
  validFoodIds: Iterable<string>,
): FavoritesStore {
  if (!branchId) return store;
  const valid = new Set(validFoodIds);
  const current = store.branches[branchId] ?? [];
  const next = current.filter((id) => valid.has(id));
  if (next.length === current.length) return store;
  const branches = { ...store.branches };
  if (next.length > 0) branches[branchId] = next;
  else delete branches[branchId];
  return { version: FAVORITES_VERSION, branches };
}

export function readFavoritesFromStorage(): FavoritesStore {
  if (typeof window === "undefined") return EMPTY_FAVORITES;
  try {
    return parseFavorites(window.localStorage.getItem(FAVORITES_STORAGE_KEY));
  } catch {
    return EMPTY_FAVORITES;
  }
}

export function writeFavoritesToStorage(store: FavoritesStore): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FAVORITES_STORAGE_KEY, serializeFavorites(store));
  } catch {
    // storage unavailable/quota — favorites stay in memory for this session
  }
}
