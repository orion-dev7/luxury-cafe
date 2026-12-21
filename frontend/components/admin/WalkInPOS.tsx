"use client";

import { useState, useMemo } from "react";
import Image from "next/image";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  X,
  Search,
  Plus,
  Minus,
  Trash2,
  Receipt,
  Coffee,
  Utensils,
  Loader2,
  Printer,
  CheckCircle2,
  Tag,
  Armchair,
  UserRound,
} from "lucide-react";
import { adminApi, type AdminOrder } from "@/lib/api/admin";
import { type Category, type Food, type Staff, type Table } from "@/types";
import { useBranch } from "@/contexts/BranchContext";
import EmptyState from "@/components/shared/EmptyState";
import { useToast } from "@/components/shared/Toast";
import CashierReceipt, { CashierReceiptData } from "./CashierReceipt";

interface WalkInPOSProps {
  branchId: string;
  onClose: () => void;
}

interface CartItem {
  id: string;
  foodId: string;
  name: string;
  price: number;
  quantity: number;
  imageUrl?: string;
}

const TIP_OPTIONS = [50, 100, 200];

export default function WalkInPOS({ branchId, onClose }: WalkInPOSProps) {
  const queryClient = useQueryClient();
  const { selectedBranch } = useBranch();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"Cash" | "Card" | "Transfer">("Cash");
  const [cashReceived, setCashReceived] = useState("");
  const [discountValue, setDiscountValue] = useState("");
  const [discountType, setDiscountType] = useState<"fixed" | "pct">("fixed");
  const [tip, setTip] = useState(0);
  const [selectedWaiterId, setSelectedWaiterId] = useState<string | null>(null);
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [showWaiters, setShowWaiters] = useState(false);
  const [showTables, setShowTables] = useState(false);
  const [receiptData, setReceiptData] = useState<CashierReceiptData | null>(null);

  const { data: categories } = useQuery({
    queryKey: ["adminCategories"],
    queryFn: adminApi.getCategories,
  });

  const { data: foods } = useQuery({
    queryKey: ["adminFoods"],
    queryFn: () => adminApi.getFoods(),
  });

  const { data: settings } = useQuery({
    queryKey: ["adminSettings"],
    queryFn: adminApi.getSettings,
  });

  const { data: staff } = useQuery({
    queryKey: ["adminStaff", branchId],
    queryFn: () => adminApi.getStaff(branchId),
  });

  const { data: tables = [] } = useQuery({
    queryKey: ["adminTables", branchId],
    queryFn: () => adminApi.getTables(branchId),
  });

  const { data: orders = [] } = useQuery({
    queryKey: ["adminOrders", branchId],
    queryFn: () => adminApi.getOrders({ branchId, limit: 100 }).then((r) => r.data),
  });

  const { data: me } = useQuery({
    queryKey: ["adminUser"],
    queryFn: adminApi.getMe,
  });

  const waiters = useMemo(
    () => (staff || []).filter((s) => s.role === "WAITER"),
    [staff],
  );

  const waiterActiveCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    orders.forEach((o) => {
      const wid = typeof o.waiterId === "object" ? o.waiterId?.id : o.waiterId;
      if (wid && !["COMPLETED", "CANCELLED"].includes(o.status)) {
        counts[wid] = (counts[wid] || 0) + 1;
      }
    });
    return counts;
  }, [orders]);

  const taxRate = Math.max(0, (settings?.taxRate ?? 0)) / 100;

  const leastBusyWaiter = useMemo(() => {
    if (waiters.length === 0) return null;
    return [...waiters].sort(
      (a: Staff, b: Staff) =>
        (waiterActiveCounts[a.id] || 0) - (waiterActiveCounts[b.id] || 0),
    )[0];
  }, [waiters, waiterActiveCounts]);

  const toggleWaiters = () => {
    const opening = !showWaiters;
    setShowWaiters(opening);
    setShowTables(false);
    if (opening && !selectedWaiterId && leastBusyWaiter) {
      setSelectedWaiterId(leastBusyWaiter.id);
    }
  };

  const filteredFoods = useMemo(() => {
    if (!foods) return [];
    return foods.filter((food) => {
      const matchesSearch = food.name.toLowerCase().includes(search.toLowerCase());
      const matchesCategory = categoryFilter === "ALL" || food.categoryId === categoryFilter;
      const isAvailable = food.isAvailable !== false;
      return matchesSearch && matchesCategory && isAvailable;
    });
  }, [foods, search, categoryFilter]);

  const addToCart = (food: Food) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.foodId === food.id);
      if (existing) {
        return prev.map((item) =>
          item.foodId === food.id ? { ...item, quantity: item.quantity + 1 } : item,
        );
      }
      return [
        ...prev,
        {
          id: Math.random().toString(36).substring(7),
          foodId: food.id,
          name: food.name,
          price: food.price,
          quantity: 1,
          imageUrl: food.imageUrls?.[0],
        },
      ];
    });
  };

  const updateQuantity = (itemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.id === itemId ? { ...item, quantity: Math.max(0, item.quantity + delta) } : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  const removeItem = (itemId: string) => {
    const removed = cart.find((item) => item.id === itemId);
    setCart((prev) => prev.filter((item) => item.id !== itemId));
    if (removed) {
      toast({
        title: "Item removed",
        description: removed.name,
        type: "info",
        action: {
          label: "Undo",
          onAction: () => {
            setCart((prev) => [
              ...prev,
              {
                id: Math.random().toString(36).substring(7),
                foodId: removed.foodId,
                name: removed.name,
                price: removed.price,
                quantity: removed.quantity,
                imageUrl: removed.imageUrl,
              },
            ]);
          },
        },
      });
    }
  };

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const discountAmount = useMemo(() => {
    const val = Number(discountValue) || 0;
    if (discountType === "pct") return Math.min(subtotal, (val / 100) * subtotal);
    return Math.min(subtotal, val);
  }, [discountValue, discountType, subtotal]);

  const tax = Math.max(0, (subtotal - discountAmount) * taxRate);
  const total = Math.max(0, subtotal - discountAmount + tax + tip);

  const cashReceivedNum = Number(cashReceived) || 0;
  const changeDue = paymentMethod === "Cash" ? Math.max(0, cashReceivedNum - total) : 0;
  const cashInsufficient = paymentMethod === "Cash" && cashReceivedNum < total;

  const quickCashAmounts = useMemo(() => {
    const amounts: { label: string; value: number }[] = [{ label: "Exact", value: total }];
    for (const d of [50, 100, 200, 500, 1000]) {
      const rounded = Math.ceil(total / d) * d;
      if (rounded !== total && !amounts.find((a) => a.value === rounded)) {
        amounts.push({ label: `${rounded} ETB`, value: rounded });
      }
      if (amounts.length >= 5) break;
    }
    return amounts;
  }, [total]);

  const checkoutMutation = useMutation({
    mutationFn: () =>
      adminApi.createWalkInOrder({
        branchId,
        customerName: customerName.trim() || "Walk-In",
        paymentMethod,
        discount: discountAmount,
        tipAmount: tip,
        waiterId: selectedWaiterId,
        tableId: selectedTableId,
        items: cart.map((c) => ({ foodId: c.foodId, quantity: c.quantity })),
      }),
    onSuccess: (res: AdminOrder) => {
      queryClient.invalidateQueries({ queryKey: ["adminOrders"] });
      const order = (res as AdminOrder & { data?: AdminOrder }).data || res;
      const table = tables.find((t) => t.id === selectedTableId);
      setReceiptData({
        restaurantName: settings?.name || selectedBranch?.name || "Restaurant",
        branchName: selectedBranch?.name || "Main Branch",
        branchAddress: selectedBranch?.address || "Addis Ababa, Ethiopia",
        orderNumber: order?.orderNumber || `W-${Math.floor(Math.random() * 9999)}`,
        tableNumber: table?.tableNumber ? `Table ${table.tableNumber}` : customerName.trim() || "Takeaway",
        items: cart.map((c) => ({ name: c.name, quantity: c.quantity, price: c.price })),
        subtotal,
        discountAmount,
        taxAmount: tax,
        tipAmount: tip,
        totalAmount: total,
        paymentMethod,
        cashReceived: paymentMethod === "Cash" ? cashReceivedNum : undefined,
        changeDue: paymentMethod === "Cash" ? changeDue : undefined,
        cashierName: me?.name || "Cashier",
        createdAt: new Date().toISOString(),
      });
    },
  });

  // ─── SUCCESS / RECEIPT SCREEN ──────────────────────────────────────────────
  if (receiptData) {
    return (
      <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-primary/60 backdrop-blur-sm p-4 print:bg-surface-container-lowest print:p-0">
        <div className="modal-card bg-surface-container-lowest rounded-3xl shadow-2xl overflow-hidden border border-outline-variant/50 max-w-sm w-full print:shadow-none print:border-none print:max-w-full">

          {/* Visible on-screen receipt */}
          <div className="p-6 max-h-[75vh] overflow-y-auto print:hidden">
            <div className="text-center mb-6">
              <div className="w-16 h-16 bg-success-container rounded-2xl flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-8 h-8 text-success" />
              </div>
              <h2 className="text-xl font-black text-on-surface">Payment Complete!</h2>
              <p className="text-sm text-on-surface-faint mt-1">Walk-in order processed successfully.</p>
            </div>

            <div className="bg-surface-container rounded-2xl p-4 mb-5 space-y-2.5">
              {[
                ["Order #", receiptData.orderNumber],
                ["Customer", receiptData.tableNumber],
                ["Payment", receiptData.paymentMethod],
                ...(receiptData.paymentMethod === "Cash" && receiptData.cashReceived != null
                  ? [
                      ["Change Due", (receiptData.changeDue ?? 0).toFixed(2) + " ETB"],
                    ]
                  : []),
                ["Time", new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })],
              ].map(([label, val]) => (
                <div key={label} className="flex justify-between text-sm">
                  <span className="text-on-surface-muted font-medium">{label}</span>
                  <span className="font-bold text-on-surface">{val}</span>
                </div>
              ))}
            </div>

            <div className="space-y-2 mb-5">
              <p className="text-xs font-bold text-on-surface-faint uppercase tracking-wider">Items</p>
              {receiptData.items.map((item, i) => (
                <div key={i} className="flex justify-between text-sm">
                  <span className="text-on-surface-muted">{item.name} × {item.quantity}</span>
                  <span className="font-bold text-on-surface">{(item.price * item.quantity).toFixed(2)} ETB</span>
                </div>
              ))}
            </div>

            <div className="border-t border-dashed border-outline-variant/50 pt-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-on-surface-muted">Subtotal</span>
                <span className="font-medium">{receiptData.subtotal.toFixed(2)} ETB</span>
              </div>
              {receiptData.discountAmount > 0 && (
                <div className="flex justify-between text-sm text-success">
                  <span>Discount</span>
                  <span className="font-medium">-{receiptData.discountAmount.toFixed(2)} ETB</span>
                </div>
              )}
              {receiptData.tipAmount && receiptData.tipAmount > 0 && (
                <div className="flex justify-between text-sm text-warning">
                  <span>Tip</span>
                  <span className="font-medium">{receiptData.tipAmount.toFixed(2)} ETB</span>
                </div>
              )}
              <div className="flex justify-between text-sm">
                <span className="text-on-surface-muted">Tax ({(taxRate * 100).toFixed(0)}%)</span>
                <span className="font-medium">{receiptData.taxAmount.toFixed(2)} ETB</span>
              </div>
              <div className="flex justify-between text-xl font-black pt-3 border-t border-outline-variant/50 mt-2">
                <span>Total</span>
                <span>{receiptData.totalAmount.toFixed(2)} ETB</span>
              </div>
            </div>
          </div>

          {/* Print-only receipt (hidden on screen, shows when printing) */}
          <CashierReceipt receipt={receiptData} />

          {/* Actions */}
          <div className="p-4 bg-surface-container border-t border-outline-variant/50 flex gap-3 print:hidden">
            <button
              onClick={onClose}
              className="flex-1 py-3 px-4 bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted rounded-xl font-bold hover:bg-surface-container transition-colors text-sm"
            >
              Close
            </button>
            <button
              onClick={() => window.print()}
              className="flex-[2] py-3 px-4 bg-primary text-white rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-primary transition-colors text-sm"
            >
              <Printer className="w-4 h-4" />
              Print Receipt
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ─── MAIN POS ──────────────────────────────────────────────────────────────
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary/60 backdrop-blur-sm p-3 sm:p-6 lg:p-8">
      <div className="bg-surface-container w-full max-w-7xl h-[92vh] mx-auto rounded-3xl shadow-2xl flex flex-col md:flex-row overflow-hidden border border-outline-variant/40">

        {/* ─── LEFT: Menu Grid ─── */}
        <div className="flex-1 flex flex-col bg-surface-container/40 border-r border-outline-variant/50 min-h-0">

          {/* Header */}
          <div className="p-4 sm:p-5 bg-surface-container-lowest border-b border-outline-variant/40 shrink-0">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-black text-on-surface flex items-center gap-2">
                <Coffee className="w-5 h-5 text-on-surface-muted" />
                Walk-In POS
              </h2>
              <button
                onClick={onClose}
                className="p-2 text-on-surface-faint hover:text-on-surface-muted hover:bg-surface-container-high rounded-full transition-colors md:hidden"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Search */}
            <div className="relative mb-4">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-faint" />
              <input
                type="text"
                placeholder="Search menu items..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-surface-container-high border-none rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-primary/20 transition-all"
              />
            </div>

            {/* Category pills */}
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
              <button
                onClick={() => setCategoryFilter("ALL")}
                className={`shrink-0 px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  categoryFilter === "ALL" ? "bg-primary text-white shadow-md" : "bg-surface-container-high text-on-surface-muted hover:bg-outline-variant/40"
                }`}
              >
                All
              </button>
              {categories?.map((cat: Category) => (
                <button
                  key={cat.id}
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`shrink-0 px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    categoryFilter === cat.id ? "bg-primary text-white shadow-md" : "bg-surface-container-high text-on-surface-muted hover:bg-outline-variant/40"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {/* Food Grid */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5">
            {filteredFoods.length === 0 ? (
              <EmptyState
                icon={<Utensils className="w-8 h-8" />}
                title="No items found"
                description="Try adjusting your search or filter."
                illustration
                className="h-48"
              />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {filteredFoods.map((food) => {
                  const inCart = cart.find((c) => c.foodId === food.id);
                  return (
                    <button
                      key={food.id}
                      onClick={() => addToCart(food)}
                      className="group relative bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-3 text-left transition-all duration-200 hover:shadow-lg hover:shadow-black/5 hover:border-outline hover:-translate-y-0.5 overflow-hidden"
                    >
                      {/* Quantity badge */}
                      {inCart && (
                        <div className="absolute top-2 right-2 w-6 h-6 bg-success text-white rounded-full flex items-center justify-center text-[11px] font-black shadow-md z-10">
                          {inCart.quantity}
                        </div>
                      )}

                      {food.imageUrls?.[0] ? (
                        <div className="relative aspect-square w-full mb-3 rounded-xl overflow-hidden bg-surface-container shadow-sm">
                          <Image
                            src={food.imageUrls[0]}
                            alt={food.name}
                            fill
                            sizes="(max-width: 768px) 50vw, 25vw"
                            className="object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </div>
                      ) : (
                        <div className="aspect-square w-full mb-3 rounded-xl bg-surface-container flex items-center justify-center ring-1 ring-outline-variant/50 group-hover:scale-105 transition-transform duration-300">
                          <Utensils className="w-8 h-8 text-on-surface-faint" />
                        </div>
                      )}

                      <div className="text-center">
                        <h3 className="font-bold text-on-surface text-xs leading-tight line-clamp-2 mb-1">
                          {food.name}
                        </h3>
                        <p className="text-on-surface font-black text-sm">
                          {food.price.toFixed(2)}{" "}
                          <span className="text-xs font-bold text-on-surface-faint">ETB</span>
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* ─── RIGHT: Cart & Checkout ─── */}
        <div className="w-full md:w-96 flex flex-col bg-surface-container-lowest border-t md:border-t-0 border-outline-variant/50 shrink-0">
          {/* Cart header */}
          <div className="p-4 sm:p-5 border-b border-outline-variant/40 flex items-center justify-between shrink-0">
            <h2 className="text-lg font-black text-on-surface flex items-center gap-2">
              <Receipt className="w-5 h-5 text-on-surface-muted" />
              Current Order
              {cart.length > 0 && (
                <span className="w-5 h-5 bg-success text-white rounded-full text-[10px] font-black flex items-center justify-center shadow-sm">
                  {cart.reduce((s, i) => s + i.quantity, 0)}
                </span>
              )}
            </h2>
            <button
              onClick={onClose}
              className="p-2 text-on-surface-faint hover:text-on-surface-muted hover:bg-surface-container-high rounded-full transition-colors hidden md:flex"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Customer + Table + Waiter */}
          <div className="px-4 py-3 bg-surface-container border-b border-outline-variant/40 space-y-3 shrink-0">
            <input
              type="text"
              placeholder="Customer Name (optional)"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full px-3 py-2 bg-surface-container-lowest border border-outline-variant/50 rounded-xl text-sm font-medium focus:ring-2 focus:ring-primary/20 outline-none transition-all"
            />
            {/* Table + Waiter pickers */}
            <div className="grid grid-cols-2 gap-2">
              {/* Table picker */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => { setShowTables((v) => !v); setShowWaiters(false); }}
                  className={`w-full px-3 py-2 rounded-xl border text-xs font-bold text-left transition-all ${
                    selectedTableId
                      ? "bg-success-container border-success/40 text-on-success-container"
                      : "bg-surface-container-lowest border-outline-variant/50 text-on-surface-muted hover:border-outline"
                  }`}
                >
                  <Armchair className="w-3 h-3 inline mr-1.5" />
                  {(() => {
                    if (!selectedTableId) return "No table";
                    const tbl = tables.find((t: Table) => t.id === selectedTableId);
                    return tbl ? `T-${tbl.tableNumber}` : "Select";
                  })()}
                </button>
                {showTables && (
                  <div className="absolute z-20 mt-1 left-0 right-0 bg-surface-container-lowest border border-outline-variant/50 rounded-xl shadow-xl p-2 space-y-1 max-h-56 overflow-y-auto">
                    <button
                      onClick={() => { setSelectedTableId(null); setShowTables(false); }}
                      className={`w-full px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-left transition-colors ${
                        !selectedTableId ? "bg-primary text-white" : "text-on-surface-muted hover:bg-surface-container"
                      }`}
                    >
                      No table (Takeaway)
                    </button>
                    {tables.map((tbl) => (
                      <button
                        key={tbl.id}
                        onClick={() => { setSelectedTableId(tbl.id); setShowTables(false); }}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-left transition-colors flex items-center justify-between ${
                          selectedTableId === tbl.id
                            ? "bg-success text-white"
                            : tbl.status === "AVAILABLE"
                              ? "text-success hover:bg-success-container"
                              : tbl.status === "OCCUPIED"
                                ? "text-warning hover:bg-warning-container"
                                : "text-on-surface-faint hover:bg-surface-container"
                        }`}
                      >
                        <span>Table {tbl.tableNumber}</span>
                        <span className="text-[9px] font-bold uppercase">{tbl.status}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Waiter picker */}
              <div className="relative">
                <button
                  type="button"
                  onClick={toggleWaiters}
                  className={`w-full px-3 py-2 rounded-xl border text-xs font-bold text-left transition-all ${
                    selectedWaiterId
                      ? "bg-primary-container border-primary/30 text-primary"
                      : "bg-surface-container-lowest border-outline-variant/50 text-on-surface-muted hover:border-outline"
                  }`}
                >
                  <UserRound className="w-3 h-3 inline mr-1.5" />
                  {(() => {
                    if (!selectedWaiterId) return "No waiter";
                    const w = staff?.find((s) => s.id === selectedWaiterId);
                    return w?.name?.split(" ")[0] || "Select";
                  })()}
                </button>
                {showWaiters && (
                  <div className="absolute z-20 mt-1 left-0 right-0 bg-surface-container-lowest border border-outline-variant/50 rounded-xl shadow-xl p-2 space-y-1 max-h-56 overflow-y-auto">
                    <button
                      onClick={() => { setSelectedWaiterId(null); setShowWaiters(false); }}
                      className={`w-full px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-left transition-colors ${
                        !selectedWaiterId ? "bg-primary text-white" : "text-on-surface-muted hover:bg-surface-container"
                      }`}
                    >
                      No waiter (Takeaway)
                    </button>
                    {waiters.map((w) => (
                      <button
                        key={w.id}
                        onClick={() => { setSelectedWaiterId(w.id); setShowWaiters(false); }}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-left transition-colors flex items-center justify-between ${
                          selectedWaiterId === w.id
                            ? "bg-primary text-on-primary"
                            : "text-on-surface-muted hover:bg-surface-container"
                        }`}
                      >
                        <span>{w.name}</span>
                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                          (waiterActiveCounts[w.id] || 0) === 0
                            ? "bg-success-container text-on-success-container"
                            : "bg-warning-container text-on-warning-container"
                        }`}>
                          {waiterActiveCounts[w.id] || 0} orders
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Cart items */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5 min-h-0">
            {cart.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-40 text-on-surface-faint gap-3">
                <Utensils className="w-10 h-10 opacity-15" />
                <p className="text-sm font-medium">Cart is empty</p>
                <p className="text-xs text-on-surface-faint">Tap a menu item to add it</p>
              </div>
            ) : (
              cart.map((item) => (
                <div
                  key={item.id}
                  className="flex gap-3 bg-surface-container-lowest border border-outline-variant/40 rounded-xl p-3 hover:shadow-sm transition-shadow group"
                >
                  {item.imageUrl ? (
                    <div className="relative w-11 h-11 rounded-lg overflow-hidden shrink-0 bg-surface-container">
                      <Image src={item.imageUrl} alt={item.name} fill sizes="48px" className="object-cover" />
                    </div>
                  ) : (
                    <div className="w-11 h-11 rounded-lg bg-surface-container flex items-center justify-center shrink-0 ring-1 ring-outline-variant/50">
                      <Utensils className="w-4 h-4 text-on-surface-faint" />
                    </div>
                  )}

                  <div className="flex-1 min-w-0 flex flex-col justify-center">
                    <p className="font-bold text-sm text-on-surface truncate">{item.name}</p>
                    <p className="text-on-surface-muted font-bold text-xs mt-0.5">{item.price.toFixed(2)} ETB</p>
                  </div>

                  <div className="flex items-center gap-1 bg-surface-container rounded-lg border border-outline-variant/40 p-1 self-center shrink-0">
                    <button
                      onClick={() => updateQuantity(item.id, -1)}
                      className="p-1 text-on-surface-muted hover:text-on-surface hover:bg-surface-container-lowest hover:shadow-sm rounded-md transition-all"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-5 text-center text-xs font-black text-on-surface">{item.quantity}</span>
                    <button
                      onClick={() => updateQuantity(item.id, 1)}
                      className="p-1 text-on-surface-muted hover:text-on-surface hover:bg-surface-container-lowest hover:shadow-sm rounded-md transition-all"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    onClick={() => removeItem(item.id)}
                    className="p-1.5 text-danger/70 opacity-0 group-hover:opacity-100 hover:text-danger hover:bg-danger-container rounded-lg transition-all self-center shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Checkout Panel */}
          <div className="p-4 sm:p-5 bg-surface-container border-t border-outline-variant/50 space-y-4 shrink-0">
            {/* Payment method */}
            <div className="flex bg-outline-variant/30 p-1 rounded-xl">
              {(["Cash", "Card", "Transfer"] as const).map((method) => (
                <button
                  key={method}
                  onClick={() => {
                    setPaymentMethod(method);
                    if (method !== "Cash") setCashReceived("");
                  }}
                  className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
                    paymentMethod === method
                      ? "bg-surface-container-lowest text-on-surface shadow-sm"
                      : "text-on-surface-muted hover:text-on-surface-muted"
                  }`}
                >
                  {method}
                </button>
              ))}
            </div>

            {/* Cash tendered / change */}
            {paymentMethod === "Cash" && (
              <div className="space-y-2.5">
                <div>
                  <label className="block text-xs font-bold text-on-surface-muted mb-1.5">
                    Cash Tendered (ETB)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={cashReceived}
                    onChange={(e) => setCashReceived(e.target.value)}
                    placeholder="Enter cash received"
                    className="w-full px-3 py-2.5 bg-surface-container-lowest border border-outline-variant/50 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {quickCashAmounts.map(({ label, value }) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setCashReceived(value.toFixed(2))}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-all ${
                        Math.abs(cashReceivedNum - value) < 0.005
                          ? "bg-primary text-white border-primary"
                          : "bg-surface-container-lowest border-outline-variant/50 text-on-surface-muted hover:border-outline"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {cashReceived && !cashInsufficient && (
                  <div className="flex items-center gap-2 p-2.5 bg-success-container rounded-xl border border-success/30">
                    <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                    <p className="text-sm font-black text-on-success-container">
                      Change Due: {changeDue.toFixed(2)} ETB
                    </p>
                  </div>
                )}
                {cashReceived && cashInsufficient && (
                  <p className="text-xs font-bold text-danger">
                    Short {((total - cashReceivedNum).toFixed(2))} ETB — enter enough cash to complete payment.
                  </p>
                )}
              </div>
            )}

            {/* Discount with ETB / % toggle */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-on-surface-muted flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5" />
                  Discount
                </span>
                <div className="flex bg-outline-variant/30 p-0.5 rounded-lg">
                  <button
                    onClick={() => setDiscountType("fixed")}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all ${
                      discountType === "fixed" ? "bg-surface-container-lowest text-on-surface shadow-sm" : "text-on-surface-muted"
                    }`}
                  >
                    ETB
                  </button>
                  <button
                    onClick={() => setDiscountType("pct")}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all ${
                      discountType === "pct" ? "bg-surface-container-lowest text-on-surface shadow-sm" : "text-on-surface-muted"
                    }`}
                  >
                    %
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  className="flex-1 px-3 py-2 border border-outline-variant/50 bg-surface-container-lowest rounded-xl text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                  placeholder={discountType === "fixed" ? "0.00" : "0"}
                  min="0"
                  max={discountType === "pct" ? "100" : undefined}
                />
                {discountAmount > 0 && (
                  <span className="text-success text-xs font-bold whitespace-nowrap">
                    -{discountAmount.toFixed(2)} ETB
                  </span>
                )}
              </div>
            </div>

            {/* Totals */}
            <div className="space-y-2 pt-2 border-t border-dashed border-outline-variant/50">
              {tip > 0 && (
                <div className="flex justify-between text-sm text-warning">
                  <span className="font-medium">Tip</span>
                  <span className="font-bold">{tip.toFixed(2)} ETB</span>
                </div>
              )}
              <div className="flex justify-between text-sm">
                <span className="text-on-surface-muted font-medium">Subtotal</span>
                <span className="font-bold text-on-surface">{subtotal.toFixed(2)} ETB</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-sm text-success">
                  <span className="font-medium">Discount</span>
                  <span className="font-bold">-{discountAmount.toFixed(2)} ETB</span>
                </div>
              )}
              <div className="flex justify-between text-sm">
                <span className="text-on-surface-muted font-medium">Tax ({(taxRate * 100).toFixed(0)}%)</span>
                <span className="font-bold text-on-surface">{tax.toFixed(2)} ETB</span>
              </div>
              <div className="flex justify-between text-lg pt-3 border-t border-outline-variant/50">
                <span className="text-on-surface font-black">Total</span>
                <span className="text-on-surface font-black">{total.toFixed(2)} ETB</span>
              </div>
            </div>

            {/* Tip quick buttons */}
            <div className="flex gap-1.5">
              {TIP_OPTIONS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setTip(tip === amt ? 0 : amt)}
                  className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold border transition-all ${
                    tip === amt
                      ? "bg-accent text-white border-accent"
                      : "bg-surface-container-lowest border-outline-variant/50 text-on-surface-muted hover:border-warning"
                  }`}
                >
                  {amt} Tip
                </button>
              ))}
            </div>

            {/* Checkout button */}
            <button
              disabled={cart.length === 0 || checkoutMutation.isPending || cashInsufficient}
              onClick={() => checkoutMutation.mutate()}
              className="w-full py-4 rounded-xl bg-gradient-to-r from-success to-success/85 text-white font-black text-sm flex items-center justify-center gap-2 hover:from-success hover:to-success hover:shadow-lg hover:shadow-success/25 hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:shadow-none"
            >
              {checkoutMutation.isPending ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <>
                  Complete Checkout
                  <Receipt className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
