"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  ReactNode,
} from "react";
import { Food } from "@/types";

export interface CartItem {
  food: Food;
  quantity: number;
  /** Per-item kitchen note (e.g. no onions). */
  notes?: string;
}

export interface LastAddedItem {
  foodName: string;
  price: number;
  quantity: number;
}

interface CartContextType {
  cart: CartItem[];
  addToCart: (food: Food, quantity?: number) => void;
  removeFromCart: (foodId: string) => void;
  updateQuantity: (foodId: string, delta: number) => void;
  updateItemNotes: (foodId: string, notes: string) => void;
  clearCart: () => void;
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

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const hydratedRef = useRef(false);
  const [lastAddedItem, setLastAddedItem] = useState<LastAddedItem | null>(
    null,
  );

  const [tableNumber, setTableNumberState] = useState<string>(() => {
    if (typeof window === "undefined") return "";

    const searchParams = new URLSearchParams(window.location.search);
    const urlTable =
      searchParams.get("table") || searchParams.get("tableNumber");

    if (urlTable) {
      return urlTable;
    }

    return localStorage.getItem("digital_menu_table") || "";
  });

  const [tableToken, setTableTokenState] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    return localStorage.getItem("digital_menu_table_token") || "";
  });

  const [branchId, setBranchIdState] = useState<string>(() => {
    if (typeof window === "undefined") return "";

    const searchParams = new URLSearchParams(window.location.search);
    const urlBranch =
      searchParams.get("branchId") || searchParams.get("branch");

    if (urlBranch && OBJECT_ID_REGEX.test(urlBranch)) {
      return urlBranch;
    }

    const stored = localStorage.getItem("digital_menu_branch");
    return stored && OBJECT_ID_REGEX.test(stored) ? stored : "";
  });

  // Hydrate cart from localStorage on client mount.
  useEffect(() => {
    if (typeof window === "undefined") return;

    try {
      const savedCart = localStorage.getItem("digital_menu_cart");
      if (savedCart) {
        // One-shot localStorage hydration — intentional, guarded by hydratedRef.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setCart(JSON.parse(savedCart));
      }
    } catch {
      // ignore corrupt cache
    }

    hydratedRef.current = true;
  }, []);

  // Persist cart to localStorage whenever it changes.
  useEffect(() => {
    if (typeof window === "undefined" || !hydratedRef.current) return;
    localStorage.setItem("digital_menu_cart", JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    if (typeof window === "undefined" || !tableNumber) return;
    localStorage.setItem("digital_menu_table", tableNumber);
  }, [tableNumber]);

  useEffect(() => {
    if (typeof window === "undefined" || !branchId) return;
    localStorage.setItem("digital_menu_branch", branchId);
  }, [branchId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (tableToken) {
      localStorage.setItem("digital_menu_table_token", tableToken);
    } else {
      localStorage.removeItem("digital_menu_table_token");
    }
  }, [tableToken]);

  const setTableNumber = (table: string) => {
    setTableNumberState(table);
    if (typeof window !== "undefined") {
      if (table) {
        localStorage.setItem("digital_menu_table", table);
      } else {
        localStorage.removeItem("digital_menu_table");
      }
    }
  };

  const setTableToken = (token: string) => {
    setTableTokenState(token);
    if (typeof window !== "undefined") {
      if (token) {
        localStorage.setItem("digital_menu_table_token", token);
      } else {
        localStorage.removeItem("digital_menu_table_token");
      }
    }
  };

  const setBranchId = (branch: string) => {
    // A table QR token belongs to one branch's tables; drop it when switching.
    if (branch && branchId && branch !== branchId) {
      setTableTokenState("");
      if (typeof window !== "undefined") {
        localStorage.removeItem("digital_menu_table_token");
      }
    }
    setBranchIdState(branch);
    if (typeof window !== "undefined") {
      if (branch) {
        localStorage.setItem("digital_menu_branch", branch);
      } else {
        localStorage.removeItem("digital_menu_branch");
      }
    }
  };

  const addToCart = (food: Food, quantity: number = 1) => {
    setCart((prevCart) => {
      const existing = prevCart.find((item) => item.food.id === food.id);
      if (existing) {
        return prevCart.map((item) =>
          item.food.id === food.id
            ? { ...item, quantity: item.quantity + quantity }
            : item,
        );
      }
      return [...prevCart, { food, quantity }];
    });

    // Set item details for the CartToast notification.
    setLastAddedItem({
      foodName: food.name,
      price: food.price,
      quantity,
    });

    // Auto-dismiss toast state after 2.5 seconds.
    setTimeout(() => {
      setLastAddedItem(null);
    }, 2500);
  };

  const removeFromCart = (foodId: string) => {
    setCart((prev) => prev.filter((item) => item.food.id !== foodId));
  };

  const updateQuantity = (foodId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.food.id === foodId) {
            const newQty = item.quantity + delta;
            return newQty > 0 ? { ...item, quantity: newQty } : null;
          }
          return item;
        })
        .filter(Boolean) as CartItem[],
    );
  };

  const updateItemNotes = (foodId: string, notes: string) => {
    setCart((prev) =>
      prev.map((item) =>
        item.food.id === foodId
          ? { ...item, notes: notes.slice(0, 300) }
          : item,
      ),
    );
  };

  const clearCart = () => {
    setCart([]);
    if (typeof window !== "undefined") {
      localStorage.removeItem("digital_menu_cart");
    }
  };

  const totalAmount = cart.reduce(
    (sum, item) => sum + item.food.price * item.quantity,
    0,
  );
  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        cart,
        addToCart,
        removeFromCart,
        updateQuantity,
        updateItemNotes,
        clearCart,
        totalAmount,
        totalItems,
        tableNumber,
        setTableNumber,
        tableToken,
        setTableToken,
        branchId,
        setBranchId,
        lastAddedItem,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}
