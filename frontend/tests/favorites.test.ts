import { describe, expect, it } from "vitest";
import {
  EMPTY_FAVORITES,
  FAVORITES_VERSION,
  isFavoriteInStore,
  listFavorites,
  parseFavorites,
  pruneFavoritesInStore,
  serializeFavorites,
  toggleFavoriteInStore,
  type FavoritesStore,
} from "@/lib/favorites";

describe("favorites store", () => {
  it("parses corrupt, legacy and empty payloads safely", () => {
    expect(parseFavorites(null)).toEqual(EMPTY_FAVORITES);
    expect(parseFavorites("not json")).toEqual(EMPTY_FAVORITES);
    expect(parseFavorites("[]")).toEqual(EMPTY_FAVORITES);
    expect(parseFavorites(JSON.stringify({ version: 2, branches: { b1: ["f1"] } }))).toEqual(
      EMPTY_FAVORITES,
    );
    expect(
      parseFavorites(JSON.stringify({ version: 1, branches: "bad" })),
    ).toEqual(EMPTY_FAVORITES);
  });

  it("dedupes, trims and drops empty branch/entry values", () => {
    const parsed = parseFavorites(
      JSON.stringify({
        version: 1,
        branches: {
          b1: [" f1 ", "f1", "", 42, "f2"],
          b2: [],
          "  ": ["f3"],
        },
      }),
    );
    expect(parsed).toEqual({
      version: FAVORITES_VERSION,
      branches: { b1: ["f1", "f2"] },
    });
  });

  it("round-trips serialization", () => {
    const store: FavoritesStore = { version: 1, branches: { b1: ["f2", "f1"] } };
    expect(parseFavorites(serializeFavorites(store))).toEqual(store);
    expect(listFavorites(store, "b1")).toEqual(["f2", "f1"]);
    expect(listFavorites(store, "other")).toEqual([]);
    expect(listFavorites(store, null)).toEqual([]);
  });

  it("toggles favorites immutably and drops empty branches", () => {
    const original = EMPTY_FAVORITES;
    const added = toggleFavoriteInStore(original, "b1", "f1");
    expect(original.branches).toEqual({});
    expect(added.branches.b1).toEqual(["f1"]);
    expect(isFavoriteInStore(added, "b1", "f1")).toBe(true);
    expect(isFavoriteInStore(added, "b2", "f1")).toBe(false);
    expect(isFavoriteInStore(added, null, "f1")).toBe(false);

    const second = toggleFavoriteInStore(added, "b1", "f2");
    expect(second.branches.b1).toEqual(["f1", "f2"]);

    const removed = toggleFavoriteInStore(second, "b1", "f1");
    expect(removed.branches.b1).toEqual(["f2"]);
    expect(second.branches.b1).toEqual(["f1", "f2"]);

    const emptied = toggleFavoriteInStore(removed, "b1", "f2");
    expect(emptied.branches).toEqual({});
    expect(toggleFavoriteInStore(emptied, "", "f1")).toBe(emptied);
    expect(toggleFavoriteInStore(emptied, "b1", "")).toBe(emptied);
  });

  it("prunes stale ids only for the requested branch", () => {
    const store: FavoritesStore = {
      version: 1,
      branches: { b1: ["f1", "stale", "f2"], b2: ["stale"] },
    };
    const pruned = pruneFavoritesInStore(store, "b1", ["f1", "f2", "new"]);
    expect(pruned.branches.b1).toEqual(["f1", "f2"]);
    expect(pruned.branches.b2).toEqual(["stale"]);
    expect(pruneFavoritesInStore(pruned, "b1", ["f1", "f2"])).toBe(pruned);
    expect(pruneFavoritesInStore(pruned, "b2", [])).toEqual({
      version: 1,
      branches: { b1: ["f1", "f2"] },
    });
  });
});
