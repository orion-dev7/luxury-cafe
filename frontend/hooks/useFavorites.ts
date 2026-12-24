"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  EMPTY_FAVORITES,
  FAVORITES_STORAGE_KEY,
  isFavoriteInStore,
  listFavorites,
  readFavoritesFromStorage,
  toggleFavoriteInStore,
  writeFavoritesToStorage,
  type FavoritesStore,
} from "@/lib/favorites";

let memoryStore: FavoritesStore | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function getSnapshot(): FavoritesStore {
  if (typeof window === "undefined") return EMPTY_FAVORITES;
  if (memoryStore === null) memoryStore = readFavoritesFromStorage();
  return memoryStore;
}

function getServerSnapshot(): FavoritesStore {
  return EMPTY_FAVORITES;
}

function handleStorage(event: StorageEvent) {
  if (event.key !== FAVORITES_STORAGE_KEY && event.key !== null) return;
  memoryStore = readFavoritesFromStorage();
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (typeof window !== "undefined" && listeners.size === 1) {
    window.addEventListener("storage", handleStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined" && listeners.size === 0) {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

/**
 * Persistent favorites for a branch. Shares one store across all consumers,
 * syncs across tabs via the `storage` event, and survives reloads.
 */
export function useFavorites(branchId: string | null | undefined) {
  const store = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const toggleFavorite = useCallback(
    (foodId: string) => {
      if (!branchId || !foodId) return;
      const current = getSnapshot();
      const next = toggleFavoriteInStore(current, branchId, foodId);
      memoryStore = next;
      writeFavoritesToStorage(next);
      emit();
    },
    [branchId],
  );

  const favorites = listFavorites(store, branchId);
  const favoriteSet = new Set(favorites);

  return {
    favorites,
    count: favorites.length,
    isFavorite: (foodId: string) =>
      favoriteSet.has(foodId) || isFavoriteInStore(store, branchId, foodId),
    toggleFavorite,
  };
}
