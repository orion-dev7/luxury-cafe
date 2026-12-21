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
  clearCart: () => void;
  totalAmount: number;
  totalItems: number;
  tableNumber: string;
  setTableNumber: (table: string) => void;
  branchId: string;
  setBranchId: (branch: string) => void;
  lastAddedItem: LastAddedItem | null;
  draftOrderId: string | null;
  trackingCode: string | null;
  setDraftOrder: (orderId: string, trackingCode: string) => void;
  clearDraftOrder: () => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const hydratedRef = useRef(false);
  const [lastAddedItem, setLastAddedItem] = useState<LastAddedItem | null>(null);
  const [draftOrderId, setDraftOrderId] = useState<string | null>(null);
  const [trackingCode, setTrackingCode] = useState<string | null>(null);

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

  const [branchId, setBranchIdState] = useState<string>(() => {
    if (typeof window === "undefined") return "";

    const searchParams = new URLSearchParams(window.location.search);
    const urlBranch =
      searchParams.get("branchId") || searchParams.get("branch");

    if (urlBranch && /^[0-9a-fA-F]{24}$/.test(urlBranch)) {
      return urlBranch;
    }

    const stored = localStorage.getItem("digital_menu_branch");
    return stored && /^[0-9a-fA-F]{24}$/.test(stored) ? stored : "";
  });

  // Hydrate from localStorage on client mount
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
      // ignore
    }

    const savedOrderId = localStorage.getItem("draft_order_id");
    const savedTrackingCode = localStorage.getItem("draft_tracking_code");
    if (savedOrderId) setDraftOrderId(savedOrderId);
    if (savedTrackingCode) setTrackingCode(savedTrackingCode);
    hydratedRef.current = true;
  }, []);

  // Persist cart to localStorage whenever it changes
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

  const setBranchId = (branch: string) => {
    setBranchIdState(branch);
    if (typeof window !== "undefined") {
      if (branch) {
        localStorage.setItem("digital_menu_branch", branch);
      } else {
        localStorage.removeItem("digital_menu_branch");
      }
    }
  };

  const setDraftOrder = (orderId: string, code: string) => {
    setDraftOrderId(orderId);
    setTrackingCode(code);
    if (typeof window !== "undefined") {
      localStorage.setItem("draft_order_id", orderId);
      localStorage.setItem("draft_tracking_code", code);
    }
  };

  const clearDraftOrder = () => {
    setDraftOrderId(null);
    setTrackingCode(null);
    if (typeof window !== "undefined") {
      localStorage.removeItem("draft_order_id");
      localStorage.removeItem("draft_tracking_code");
      localStorage.removeItem("activeOrderId");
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

    // Set item details for CartToast notification
    setLastAddedItem({
      foodName: food.name,
      price: food.price,
      quantity,
    });

    // Auto-dismiss toast state after 2.5 seconds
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
        clearCart,
        totalAmount,
        totalItems,
        tableNumber,
        setTableNumber,
        branchId,
        setBranchId,
        lastAddedItem,
        draftOrderId,
        trackingCode,
        setDraftOrder,
        clearDraftOrder,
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