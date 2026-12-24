"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  ReactNode,
} from "react";
import { Food } from "@/types";
import {
  buildSelectedOptions,
  cartLineKey,
  cartTotals,
  computeUnitPrice,
  normalizeNotes,
  normalizeStoredCart,
  optionIdsFromSnapshots,
  type CartSelectedOption,
} from "@/lib/cart";

export interface CartItem {
  /** Stable line id (food + options + notes can produce several lines). */
  id: string;
  /** Deterministic identity used to merge identical configurations. */
  lineKey: string;
  food: Food;
  quantity: number;
  /** Per-item kitchen note (e.g. no onions). */
  notes?: string;
  /** Chosen option snapshots at the time the item was added. */
  selectedOptions: CartSelectedOption[];
  /** Locally resolved unit price (base + option deltas). Server re-prices. */
  unitPrice: number;
}

export interface AddToCartOptions {
  quantity?: number;
  selectedOptionIds?: string[];
  notes?: string;
}

export interface ReplaceCartLine {
  food: Food;
  quantity: number;
  selectedOptionIds?: string[];
  notes?: string;
}

export interface LastAddedItem {
  id: string;
  foodName: string;
  foodNameAm?: string;
  foodNameOm?: string;
  price: number;
  quantity: number;
  timestamp: number;
}

interface CartContextType {
  cart: CartItem[];
  /** True once the persisted cart has been read from localStorage. */
  hydrated: boolean;
  addToCart: (food: Food, options?: AddToCartOptions | number) => void;
  removeFromCart: (lineId: string) => void;
  updateQuantity: (lineId: string, delta: number) => void;
  updateItemNotes: (lineId: string, notes: string) => void;
  clearCart: () => void;
  /** Replace the whole cart atomically (used by "order again"). */
  replaceCart: (lines: ReplaceCartLine[]) => void;
  totalAmount: number;
  totalItems: number;
  tableNumber: string;
  setTableNumber: (table: string) => void;
  /** Raw QR token for the scanned table (empty when entered manually). */
  tableToken: string;
  setTableToken: (token: string) => void;
  branchId: string;
  setBranchId: (branch: string) => void;
  lastAddedItem: LastAddedItem | null;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
const CART_STORAGE_KEY = "digital_menu_cart";
let lineCounter = 0;

function nextLineId() {
  lineCounter += 1;
  return `line-${Date.now().toString(36)}-${lineCounter.toString(36)}`;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const hydratedRef = useRef(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [lastAddedItem, setLastAddedItem] = useState<LastAddedItem | null>(null);

  const [tableNumber, setTableNumberState] = useState<string>(() => {
    if (typeof window === "undefined") return "";

    const searchParams = new URLSearchParams(window.location.search);
    const urlTable =
      searchParams.get("table") || searchParams.get("tableNumber");

    if (urlTable) {
      return urlTable;
    }

    try {
      return localStorage.getItem("digital_menu_table") || "";
    } catch {
      return "";
    }
  });

  const [tableToken, setTableTokenState] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    try {
      return localStorage.getItem("digital_menu_table_token") || "";
    } catch {
      return "";
    }
  });

  const [branchId, setBranchIdState] = useState<string>(() => {
    if (typeof window === "undefined") return "";

    const searchParams = new URLSearchParams(window.location.search);
    const urlBranch =
      searchParams.get("branchId") || searchParams.get("branch");

    if (urlBranch && OBJECT_ID_REGEX.test(urlBranch)) {
      return urlBranch;
    }

    try {
      const stored = localStorage.getItem("digital_menu_branch");
      return stored && OBJECT_ID_REGEX.test(stored) ? stored : "";
    } catch {
      return "";
    }
  });

  // Hydrate cart from localStorage on client mount.
  useEffect(() => {
    if (typeof window === "undefined") return;
    let stored: CartItem[] = [];
    try {
      const savedCart = localStorage.getItem(CART_STORAGE_KEY);
      if (savedCart) {
        stored = normalizeStoredCart(JSON.parse(savedCart)) as CartItem[];
      }
    } catch {
      // ignore corrupt cache
    }
    // One-shot localStorage hydration — intentional, guarded by hydratedRef.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCart(stored);
    hydratedRef.current = true;
    setHydrated(true);
  }, []);

  // Persist cart to localStorage whenever it changes (after hydration).
  useEffect(() => {
    if (typeof window === "undefined" || !hydratedRef.current) return;
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // storage unavailable — keep the in-memory cart
    }
  }, [cart, hydrated]);

  useEffect(() => {
    if (typeof window === "undefined" || !tableNumber) return;
    try {
      localStorage.setItem("digital_menu_table", tableNumber);
    } catch {
      // ignore storage failures
    }
  }, [tableNumber]);

  useEffect(() => {
    if (typeof window === "undefined" || !branchId) return;
    try {
      localStorage.setItem("digital_menu_branch", branchId);
    } catch {
      // ignore storage failures
    }
  }, [branchId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      if (tableToken) {
        localStorage.setItem("digital_menu_table_token", tableToken);
      } else {
        localStorage.removeItem("digital_menu_table_token");
      }
    } catch {
      // ignore storage failures
    }
  }, [tableToken]);

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  const setTableNumber = useCallback((table: string) => {
    setTableNumberState(table);
    if (typeof window !== "undefined") {
      try {
        if (table) {
          localStorage.setItem("digital_menu_table", table);
        } else {
          localStorage.removeItem("digital_menu_table");
        }
      } catch {
        // ignore storage failures
      }
    }
  }, []);

  const setTableToken = useCallback((token: string) => {
    setTableTokenState(token);
    if (typeof window !== "undefined") {
      try {
        if (token) {
          localStorage.setItem("digital_menu_table_token", token);
        } else {
          localStorage.removeItem("digital_menu_table_token");
        }
      } catch {
        // ignore storage failures
      }
    }
  }, []);

  const setBranchId = useCallback(
    (branch: string) => {
      // A table QR token belongs to one branch's tables; drop it when switching.
      if (branch && branchId && branch !== branchId) {
        setTableTokenState("");
        if (typeof window !== "undefined") {
          try {
            localStorage.removeItem("digital_menu_table_token");
          } catch {
            // ignore storage failures
          }
        }
      }
      setBranchIdState(branch);
      if (typeof window !== "undefined") {
        try {
          if (branch) {
            localStorage.setItem("digital_menu_branch", branch);
          } else {
            localStorage.removeItem("digital_menu_branch");
          }
        } catch {
          // ignore storage failures
        }
      }
    },
    [branchId],
  );

  const showToast = useCallback((item: Omit<LastAddedItem, "id" | "timestamp">) => {
    const timestamp = Date.now();
    setLastAddedItem({
      ...item,
      id: `${timestamp}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp,
    });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => {
      setLastAddedItem(null);
    }, 2500);
  }, []);

  const addToCart = useCallback(
    (food: Food, options?: AddToCartOptions | number) => {
      const opts: AddToCartOptions =
        typeof options === "number" ? { quantity: options } : options ?? {};
      const quantity = Math.max(
        1,
        Math.floor(
          Number.isFinite(opts.quantity) && (opts.quantity ?? 0) > 0
            ? Number(opts.quantity)
            : 1,
        ),
      );
      const selectedOptionIds = Array.isArray(opts.selectedOptionIds)
        ? opts.selectedOptionIds
        : [];
      const selectedOptions = buildSelectedOptions(food, selectedOptionIds);
      const notes = normalizeNotes(opts.notes) || undefined;
      const unitPrice = computeUnitPrice(food.price, selectedOptions);
      const lineKey = cartLineKey(
        food.id,
        optionIdsFromSnapshots(selectedOptions),
        notes,
      );

      setCart((prevCart) => {
        const existing = prevCart.find((item) => item.lineKey === lineKey);
        if (existing) {
          return prevCart.map((item) =>
            item.id === existing.id
              ? {
                  ...item,
                  food,
                  notes,
                  selectedOptions,
                  unitPrice,
                  quantity: item.quantity + quantity,
                }
              : item,
          );
        }
        return [
          ...prevCart,
          {
            id: nextLineId(),
            lineKey,
            food,
            quantity,
            notes,
            selectedOptions,
            unitPrice,
          },
        ];
      });

      showToast({
        foodName: food.name,
        foodNameAm: food.nameAm,
        foodNameOm: food.nameOm,
        price: unitPrice,
        quantity,
      });
    },
    [showToast],
  );

  const removeFromCart = useCallback((lineId: string) => {
    setCart((prev) => prev.filter((item) => item.id !== lineId));
  }, []);

  const updateQuantity = useCallback((lineId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.id === lineId) {
            const nextQty = item.quantity + delta;
            if (nextQty <= 0) return null;
            return { ...item, quantity: Math.min(nextQty, 99) };
          }
          return item;
        })
        .filter(Boolean) as CartItem[],
    );
  }, []);

  const updateItemNotes = useCallback((lineId: string, notes: string) => {
    setCart((prev) =>
      prev.map((item) => {
        if (item.id !== lineId) return item;
        const clipped = notes.slice(0, 300);
        const clean = normalizeNotes(clipped) || undefined;
        return {
          ...item,
          notes: clipped,
          lineKey: cartLineKey(
            item.food.id,
            optionIdsFromSnapshots(item.selectedOptions),
            clean,
          ),
        };
      }),
    );
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem(CART_STORAGE_KEY);
      } catch {
        // ignore storage failures
      }
    }
  }, []);

  const replaceCart = useCallback((lines: ReplaceCartLine[]) => {
    const next: CartItem[] = [];
    for (const line of lines) {
      if (!line || !line.food) continue;
      const quantity = Math.max(
        1,
        Math.min(99, Math.floor(Number(line.quantity) || 1)),
      );
      const selectedOptions = buildSelectedOptions(
        line.food,
        Array.isArray(line.selectedOptionIds) ? line.selectedOptionIds : [],
      );
      const notes = normalizeNotes(line.notes) || undefined;
      const unitPrice = computeUnitPrice(line.food.price, selectedOptions);
      const lineKey = cartLineKey(
        line.food.id,
        optionIdsFromSnapshots(selectedOptions),
        notes,
      );
      const existing = next.find((item) => item.lineKey === lineKey);
      if (existing) {
        existing.quantity = Math.min(99, existing.quantity + quantity);
        continue;
      }
      next.push({
        id: nextLineId(),
        lineKey,
        food: line.food,
        quantity,
        notes,
        selectedOptions,
        unitPrice,
      });
    }
    setCart(next);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // storage unavailable — keep the in-memory cart
      }
    }
  }, []);

  const { totalAmount, totalItems } = useMemo(() => cartTotals(cart), [cart]);

  const value = useMemo(
    () => ({
      cart,
      hydrated,
      addToCart,
      removeFromCart,
      updateQuantity,
      updateItemNotes,
      clearCart,
      replaceCart,
      totalAmount,
      totalItems,
      tableNumber,
      setTableNumber,
      tableToken,
      setTableToken,
      branchId,
      setBranchId,
      lastAddedItem,
    }),
    [
      cart,
      hydrated,
      addToCart,
      removeFromCart,
      updateQuantity,
      updateItemNotes,
      clearCart,
      replaceCart,
      totalAmount,
      totalItems,
      tableNumber,
      setTableNumber,
      tableToken,
      setTableToken,
      branchId,
      setBranchId,
      lastAddedItem,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}
