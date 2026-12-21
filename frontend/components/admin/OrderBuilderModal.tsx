"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { adminApi, type AdminOrderItem } from "@/lib/api/admin";
import {
  X,
  Search,
  Plus,
  Minus,
  Trash2,
  Loader2,
  Send,
  CheckCircle2,
  Flame,
  Ban,
  UtensilsCrossed,
  Receipt,
  NotebookPen,
  ShoppingBag,
} from "lucide-react";
import FoodQuickGrid from "./FoodQuickGrid";
import QuickNoteChips from "./QuickNoteChips";
import {
  cancelOrderQueries,
  snapshotOrderQueries,
  restoreOrderQueries,
  setOrderStatusInCache,
  setBillRequestedInCache,
  type OrdersSnapshot,
} from "@/lib/optimisticOrders";
import { useToast } from "@/components/shared/Toast";

interface OrderBuilderModalProps {
  tableId: string;
  tableNumber: number;
  branchId: string;
  onClose: () => void;
}

export default function OrderBuilderModal({
  tableId,
  tableNumber,
  branchId,
  onClose,
}: OrderBuilderModalProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [noteItemId, setNoteItemId] = useState<string | null>(null);

  const { data: rawOrder, isLoading: orderLoading } = useQuery({
    queryKey: ["adminActiveOrder", tableId],
    queryFn: () => adminApi.getActiveOrder(tableId),
  });

  const { data: categories } = useQuery({
    queryKey: ["adminCategories"],
    queryFn: adminApi.getCategories,
  });

  const { data: foods } = useQuery({
    queryKey: ["adminFoods"],
    queryFn: () => adminApi.getFoods(),
  });

  // Map backend item structure to frontend structure
  const order = rawOrder
    ? {
        ...rawOrder,
        id: rawOrder.id,
        items: (rawOrder.items || []).map((item: AdminOrderItem) => {
          const food =
            typeof item.foodId === "object" ? item.foodId : undefined;
          return {
            id: item.id,
            foodId:
              typeof item.foodId === "string" ? item.foodId : food?.id || "",
            name: food?.name || item.name || "Unknown Item",
            price: item.unitPrice || item.price || 0,
            quantity: item.quantity,
            notes: item.notes,
            quickNotes: item.quickNotes || [],
            status: item.status,
          };
        }),
      }
    : null;

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["adminActiveOrder", tableId] });
    queryClient.invalidateQueries({ queryKey: ["adminTables"] });
    queryClient.invalidateQueries({ queryKey: ["adminOrders"] });
    queryClient.invalidateQueries({ queryKey: ["myActiveOrders"] });
  };

  const makeOptimistic = (
    orderId: () => string,
    toStatus: string,
  ): {
    onMutate: () => Promise<OrdersSnapshot[]>;
    onError: (err: unknown, vars: void, previous?: OrdersSnapshot[]) => void;
    onSettled: () => void;
  } => ({
    onMutate: async (): Promise<OrdersSnapshot[]> => {
      await cancelOrderQueries(queryClient);
      const previous = snapshotOrderQueries(queryClient);
      const id = orderId();
      if (id) setOrderStatusInCache(queryClient, id, toStatus);
      return previous;
    },
    onError: (_err: unknown, _vars: void, previous?: OrdersSnapshot[]) => {
      if (previous) restoreOrderQueries(queryClient, previous);
    },
    onSettled: invalidate,
  });

  const createOrderMutation = useMutation({
    mutationFn: () =>
      adminApi.createOrder({
        branchId,
        tableId,
        tableNumber,
        notes: "",
      }),
    onSuccess: invalidate,
  });

  const addItemMutation = useMutation({
    mutationFn: (foodId: string) =>
      adminApi.addItemToOrder(order!.id, foodId, 1, ""),
    onSuccess: invalidate,
  });

  const updateQtyMutation = useMutation({
    mutationFn: ({ itemId, quantity }: { itemId: string; quantity: number }) => {
      if (quantity <= 0) {
        return adminApi.removeOrderItem(order!.id, itemId);
      }
      return adminApi.updateOrderItem(order!.id, itemId, quantity, undefined);
    },
    onSuccess: (_data, vars) => {
      if (vars.quantity <= 0) {
        const removed = order?.items.find((i) => i.id === vars.itemId);
        if (removed && order) {
          toast({
            title: "Item removed",
            description: removed.name,
            type: "info",
            action: {
              label: "Undo",
              onAction: () => {
                adminApi
                  .addItemToOrder(order.id, removed.foodId, removed.quantity, removed.notes)
                  .then(() => invalidate());
              },
            },
          });
        }
      }
      invalidate();
    },
  });

  const updateQuickNotesMutation = useMutation({
    mutationFn: ({
      itemId,
      quickNotes,
      customNote,
    }: {
      itemId: string;
      quickNotes: string[];
      customNote: string;
    }) =>
      adminApi.updateOrderItem(
        order!.id,
        itemId,
        undefined,
        customNote,
        quickNotes,
      ),
    onSuccess: () => {
      invalidate();
      setNoteItemId(null);
    },
  });

  const updateNotesMutation = useMutation({
    mutationFn: ({ itemId, notes }: { itemId: string; notes: string }) =>
      adminApi.updateOrderItem(order!.id, itemId, undefined, notes),
    onSuccess: invalidate,
  });

  const removeItemMutation = useMutation({
    mutationFn: (itemId: string) => adminApi.removeOrderItem(order!.id, itemId),
    onSuccess: (_data, itemId) => {
      const removed = order?.items.find((i) => i.id === itemId);
      if (removed && order) {
        toast({
          title: "Item removed",
          description: removed.name,
          type: "info",
          action: {
            label: "Undo",
            onAction: () => {
              adminApi
                .addItemToOrder(order.id, removed.foodId, removed.quantity, removed.notes)
                .then(() => invalidate());
            },
          },
        });
      }
      invalidate();
    },
  });

  const submitMutation = useMutation({
    mutationFn: () => adminApi.submitOrder(order!.id),
    ...makeOptimistic(() => order?.id ?? "", "SUBMITTED"),
  });

  const confirmMutation = useMutation({
    mutationFn: () => adminApi.confirmDraftOrder(order!.id),
    ...makeOptimistic(() => order?.id ?? "", "SUBMITTED"),
  });

  const markServedMutation = useMutation({
    mutationFn: () => adminApi.markOrderServed(order!.id),
    ...makeOptimistic(() => order?.id ?? "", "SERVED"),
  });

  const markCookingMutation = useMutation({
    mutationFn: () => adminApi.markCooking(order!.id),
    ...makeOptimistic(() => order?.id ?? "", "IN_PROGRESS"),
  });

  const completeMutation = useMutation({
    mutationFn: () => adminApi.completeOrder(order!.id),
    onMutate: async (): Promise<OrdersSnapshot[]> => {
      await cancelOrderQueries(queryClient);
      const previous = snapshotOrderQueries(queryClient);
      if (order?.id) setOrderStatusInCache(queryClient, order.id, "COMPLETED");
      return previous;
    },
    onError: (_err: unknown, _vars: void, previous?: OrdersSnapshot[]) => {
      if (previous) restoreOrderQueries(queryClient, previous);
    },
    onSettled: () => {
      invalidate();
      onClose();
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => adminApi.cancelOrder(order!.id),
    onMutate: async (): Promise<OrdersSnapshot[]> => {
      await cancelOrderQueries(queryClient);
      const previous = snapshotOrderQueries(queryClient);
      if (order?.id) setOrderStatusInCache(queryClient, order.id, "CANCELLED");
      return previous;
    },
    onError: (_err: unknown, _vars: void, previous?: OrdersSnapshot[]) => {
      if (previous) restoreOrderQueries(queryClient, previous);
    },
    onSettled: () => {
      invalidate();
      onClose();
    },
  });

  const requestBillMutation = useMutation({
    mutationFn: () => adminApi.requestBill(order!.id),
    onMutate: async (): Promise<OrdersSnapshot[]> => {
      await cancelOrderQueries(queryClient);
      const previous = snapshotOrderQueries(queryClient);
      if (order?.id) setBillRequestedInCache(queryClient, order.id);
      return previous;
    },
    onError: (_err: unknown, _vars: void, previous?: OrdersSnapshot[]) => {
      if (previous) restoreOrderQueries(queryClient, previous);
    },
    onSettled: invalidate,
  });

  const requestVoidMutation = useMutation({
    mutationFn: (itemId: string) => adminApi.requestVoid(order!.id, itemId),
    onSuccess: invalidate,
  });

  const isEditable = order?.status === "OPEN" || order?.status === "DRAFT";

  // Running quantities from the order items (for FoodQuickGrid steppers)
  const quantities: Record<string, number> = {};
  for (const item of order?.items || []) {
    quantities[item.foodId] = (quantities[item.foodId] || 0) + item.quantity;
  }

  const filteredFoods = (foods || []).filter(
    (f) =>
      f.isAvailable &&
      (categoryFilter === "ALL" || f.categoryId === categoryFilter) &&
      f.name.toLowerCase().includes(search.toLowerCase()),
  );

  const noteItem = order?.items.find((i) => i.id === noteItemId) || null;

  const totalItems =
    order?.items.reduce((s, i) => s + i.quantity, 0) ?? 0;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="modal-backdrop fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50"
    >
      <motion.div
        initial={{ scale: 0.96, y: 10 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.96, y: 10 }}
        transition={{ type: "spring", damping: 30, stiffness: 300 }}
        className="modal-card bg-surface-container-lowest rounded-2xl border border-outline-variant/20 shadow-xl max-w-lg w-full max-h-[85vh] flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-outline-variant/20 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary-container/50 flex items-center justify-center">
              <UtensilsCrossed className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h2 className="text-base font-bold text-on-surface">
                Table {tableNumber}
              </h2>
              {order && (
                <div className="flex items-center gap-1.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${isEditable ? "bg-primary" : order.status === "SUBMITTED" ? "bg-warning" : "bg-success"}`}
                  />
                  <span className="text-[11px] font-semibold text-on-surface-muted uppercase tracking-wide">
                    {order.status}
                  </span>
                  {totalItems > 0 && (
                    <span className="text-[11px] font-bold text-primary">
                      · {totalItems} items
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-on-surface-faint hover:text-on-surface rounded-lg hover:bg-surface-container transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 min-h-0">
          {orderLoading ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <Loader2 className="w-6 h-6 text-on-surface-faint animate-spin mb-3" />
              <p className="text-xs text-on-surface-muted">
                Loading order...
              </p>
            </div>
          ) : !order ? (
            <div className="flex flex-col items-center justify-center py-14 text-center space-y-4">
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", damping: 15 }}
                className="w-14 h-14 rounded-2xl bg-surface-container flex items-center justify-center text-on-surface-faint"
              >
                <UtensilsCrossed className="w-7 h-7" />
              </motion.div>
              <div>
                <p className="text-sm font-bold text-on-surface">
                  No order yet for this table
                </p>
                <p className="text-[11px] text-on-surface-muted mt-0.5">
                  Start an order to begin taking items
                </p>
              </div>
              <button
                onClick={() => createOrderMutation.mutate()}
                disabled={createOrderMutation.isPending}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-on-primary rounded-xl text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-all shadow-sm"
              >
                {createOrderMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                <span>Start Order</span>
              </button>
            </div>
          ) : (
            <>
              {isEditable && (
                <>
                  {/* Category tabs */}
                  <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-thin">
                    <button
                      onClick={() => setCategoryFilter("ALL")}
                      className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-all ${
                        categoryFilter === "ALL"
                          ? "bg-primary text-on-primary border-primary"
                          : "bg-surface-container-lowest text-on-surface-muted border-outline-variant/40 hover:bg-surface-container"
                      }`}
                    >
                      All
                    </button>
                    {(categories || []).map((c) => (
                      <button
                        key={c.id}
                        onClick={() => setCategoryFilter(c.id)}
                        className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-all ${
                          categoryFilter === c.id
                            ? "bg-primary text-on-primary border-primary"
                            : "bg-surface-container-lowest text-on-surface-muted border-outline-variant/40 hover:bg-surface-container"
                        }`}
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>

                  {/* Search */}
                  <div className="relative">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-faint" />
                    <input
                      type="text"
                      placeholder="Search menu..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 bg-surface-container-lowest border border-outline-variant/40 rounded-xl text-sm font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    />
                  </div>
                </>
              )}

              {/* Quick Add food grid */}
              {isEditable ? (
                <>
                  <FoodQuickGrid
                    foods={filteredFoods}
                    quantities={quantities}
                    onAdd={(foodId) => addItemMutation.mutate(foodId)}
                    onRemove={(foodId) => {
                      const item = order?.items.find(
                        (i) => i.foodId === foodId,
                      );
                      if (item) {
                        updateQtyMutation.mutate({
                          itemId: item.id,
                          quantity: item.quantity - 1,
                        });
                      }
                    }}
                  />

                  {/* Compact cart list */}
                  {(order?.items || []).length > 0 && (
                    <div className="pt-1 space-y-1.5">
                      <p className="text-[11px] font-bold text-on-surface-muted uppercase tracking-wider flex items-center gap-1.5">
                        <ShoppingBag className="w-3.5 h-3.5" />
                        Current Order
                      </p>
                      <AnimatePresence initial={false}>
                        {(order?.items || []).map((item) => (
                          <motion.div
                            key={item.id}
                            layout
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, x: -20 }}
                            className="px-3 py-2 rounded-xl bg-surface-container-low/60 border border-outline-variant/20 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs font-semibold text-on-surface truncate">
                                {item.quantity}× {item.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                onClick={() => setNoteItemId(item.id)}
                                aria-label={`Add note for ${item.name}`}
                                className={`p-1.5 rounded-lg transition-colors ${
                                  item.quickNotes?.length > 0
                                    ? "bg-accent-container text-on-accent-container hover:bg-accent-container/70"
                                    : "text-on-surface-faint hover:text-on-surface hover:bg-surface-container"
                                }`}
                              >
                                <NotebookPen className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() =>
                                  updateQtyMutation.mutate({
                                    itemId: item.id,
                                    quantity: item.quantity - 1,
                                  })
                                }
                                className="p-1.5 bg-surface-container-lowest border border-outline-variant/40 rounded-lg hover:bg-surface-container transition-colors text-danger"
                                aria-label="Decrease quantity"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="text-xs font-semibold text-on-surface w-5 text-center">
                                {item.quantity}
                              </span>
                              <button
                                onClick={() =>
                                  updateQtyMutation.mutate({
                                    itemId: item.id,
                                    quantity: item.quantity + 1,
                                  })
                                }
                                className="p-1.5 bg-surface-container-lowest border border-outline-variant/40 rounded-lg hover:bg-surface-container transition-colors text-primary"
                                aria-label="Increase quantity"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                              <button
                                onClick={() =>
                                  removeItemMutation.mutate(item.id)
                                }
                                className="p-1.5 text-on-surface-faint hover:text-danger hover:bg-danger-container/40 rounded-lg transition-colors"
                                aria-label={`Remove ${item.name}`}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                    </div>
                  )}
                </>
              ) : (
                // Review mode (non-editable) — item list with notes
                <div className="space-y-2">
                  {(order?.items || []).length === 0 ? (
                    <div className="text-center py-10 text-on-surface-muted text-sm">
                      No items on this order yet.
                    </div>
                  ) : (
                    <AnimatePresence initial={false}>
                      {(order?.items || []).map((item) => (
                        <motion.div
                          key={item.id}
                          layout
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: -20 }}
                          className="px-3 py-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant/20 space-y-1.5"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-on-surface">
                                {item.name}
                              </span>
                              {item.quickNotes?.length > 0 && (
                                <span className="flex gap-1">
                                  {item.quickNotes.slice(0, 2).map((n: string) => (
                                    <span
                                      key={n}
                                      className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-accent-container text-on-accent-container"
                                    >
                                      {n}
                                    </span>
                                  ))}
                                  {item.quickNotes.length > 2 && (
                                    <span className="text-[9px] font-bold text-on-surface-faint">
                                      +{item.quickNotes.length - 2}
                                    </span>
                                  )}
                                </span>
                              )}
                            </div>
                            <span className="text-xs font-semibold text-on-surface">
                              {(item.price * item.quantity).toLocaleString()} ETB
                            </span>
                          </div>

                          <div className="flex items-center justify-between">
                            <p className="text-[11px] text-on-surface-muted">
                              Qty {item.quantity}
                            </p>
                            {order.status !== "COMPLETED" &&
                              order.status !== "CANCELLED" &&
                              item.status !== "VOID_REQUESTED" &&
                              item.status !== "VOIDED" && (
                                <button
                                  onClick={() =>
                                    requestVoidMutation.mutate(item.id)
                                  }
                                  disabled={requestVoidMutation.isPending}
                                  className="px-2 py-1 text-[10px] font-bold text-danger bg-danger-container/50 hover:bg-danger-container rounded-md transition-colors"
                                >
                                  Request Void
                                </button>
                              )}
                            {item.status === "VOID_REQUESTED" && (
                              <span className="text-[10px] font-bold text-warning bg-warning-container/50 px-2 py-1 rounded-md">
                                Void Pending
                              </span>
                            )}
                            {item.status === "VOIDED" && (
                              <span className="text-[10px] font-bold text-danger bg-danger-container/50 px-2 py-1 rounded-md">
                                Voided
                              </span>
                            )}
                          </div>

                          {(item.notes ||
                            item.quickNotes?.length > 0) && (
                            <p className="text-[11px] text-on-surface-muted italic flex flex-wrap gap-1">
                              {item.quickNotes?.join(", ")}
                              {item.quickNotes?.length > 0 && item.notes && (
                                " · "
                              )}
                              {item.notes}
                            </p>
                          )}
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  )}
                </div>
              )}

              {/* Running totals */}
              {order.items.length > 0 && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="pt-2 border-t border-outline-variant/20 space-y-1 text-xs"
                >
                  <div className="flex justify-between text-on-surface-muted">
                    <span>Subtotal</span>
                    <span>{(order.subtotal || 0).toLocaleString()} ETB</span>
                  </div>
                  <div className="flex justify-between text-on-surface-muted">
                    <span>Tax ({((order.tax || 0) / (order.subtotal || 1)) * 100 | 0}%)</span>
                    <span>{(order.tax || 0).toLocaleString()} ETB</span>
                  </div>
                  <div className="flex justify-between font-bold text-on-surface text-sm pt-1">
                    <span>Total</span>
                    <span>{(order.total || 0).toLocaleString()} ETB</span>
                  </div>
                </motion.div>
              )}
            </>
          )}
        </div>

        {/* Footer action buttons */}
        {order && (
          <motion.div
            layout
            className="flex gap-2 p-4 border-t border-outline-variant/20 bg-surface-container-low/50 rounded-b-2xl shrink-0"
          >
            {isEditable && (
              <>
                <button
                  onClick={() => cancelMutation.mutate()}
                  disabled={cancelMutation.isPending}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-surface-container-lowest border border-outline-variant/40 text-danger rounded-xl text-xs font-semibold hover:bg-danger-container/30 disabled:opacity-50 transition-all"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
                <button
                  onClick={() => {
                    if (order.status === "DRAFT") {
                      confirmMutation.mutate();
                    } else {
                      submitMutation.mutate();
                    }
                  }}
                  disabled={
                    submitMutation.isPending ||
                    confirmMutation.isPending ||
                    order.items.length === 0
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-primary to-primary-light text-on-primary rounded-xl text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-all shadow-sm"
                >
                  {submitMutation.isPending || confirmMutation.isPending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {order.status === "DRAFT"
                      ? "Confirm & Send to Kitchen"
                      : "Submit to Kitchen"}
                  </span>
                </button>
              </>
            )}

            {order.status === "SUBMITTED" && (
              <button
                onClick={() => markCookingMutation.mutate()}
                disabled={markCookingMutation.isPending}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-amber-500 text-white rounded-xl text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-all shadow-sm"
              >
                {markCookingMutation.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Flame className="w-3.5 h-3.5" />
                )}
                <span>Cooking</span>
              </button>
            )}

            {order.status === "IN_PROGRESS" && (
              <button
                onClick={() => markServedMutation.mutate()}
                disabled={markServedMutation.isPending}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-success to-success text-on-success rounded-xl text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-all shadow-sm"
              >
                {markServedMutation.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>Mark Delivered</span>
              </button>
            )}

            {(order.status === "SUBMITTED" ||
              order.status === "IN_PROGRESS" ||
              order.status === "SERVED") &&
              !order.billRequested && (
                <button
                  onClick={() => requestBillMutation.mutate()}
                  disabled={requestBillMutation.isPending}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-accent-container text-on-accent-container rounded-xl text-xs font-bold hover:opacity-90 disabled:opacity-50 transition-all"
                >
                  {requestBillMutation.isPending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Receipt className="w-3.5 h-3.5" />
                  )}
                  <span>Request Bill</span>
                </button>
              )}

            {(order.status === "SUBMITTED" ||
              order.status === "IN_PROGRESS" ||
              order.status === "SERVED") &&
              order.billRequested && (
                <div className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-surface-container text-on-surface-muted rounded-xl text-xs font-bold">
                  <span>Bill Requested</span>
                </div>
              )}

            {order.status === "SERVED" && (
              <button
                onClick={() => completeMutation.mutate()}
                disabled={completeMutation.isPending}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-success to-success text-on-success rounded-xl text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-all shadow-sm"
              >
                {completeMutation.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>Complete & Collect Cash</span>
              </button>
            )}

            {(order.status === "COMPLETED" ||
              order.status === "CANCELLED") && (
              <button
                onClick={onClose}
                className="flex-1 px-4 py-2.5 bg-surface-container text-on-surface-muted rounded-xl text-xs font-semibold hover:bg-surface-container-high transition-all"
              >
                Close
              </button>
            )}
          </motion.div>
        )}
      </motion.div>

      {/* Quick Notes Modal */}
      <AnimatePresence>
        {noteItemId && noteItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="modal-backdrop fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[60]"
            onClick={() => setNoteItemId(null)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="modal-card bg-surface-container-lowest rounded-2xl shadow-xl max-w-sm w-full p-5"
            >
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-primary-container/50 flex items-center justify-center">
                    <NotebookPen className="w-4 h-4 text-primary" />
                  </div>
                  <h3 className="text-sm font-bold text-on-surface">
                    Note for {noteItem.name}
                  </h3>
                </div>
                <button
                  onClick={() => setNoteItemId(null)}
                  className="p-1 text-on-surface-faint hover:text-on-surface rounded-lg hover:bg-surface-container transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[11px] text-on-surface-muted mb-4">
                Tap to add or remove quick notes
              </p>

              <QuickNoteChips
                selected={noteItem.quickNotes || []}
                onChange={(notes) =>
                  updateQuickNotesMutation.mutate({
                    itemId: noteItem.id,
                    quickNotes: notes,
                    customNote: noteItem.notes || "",
                  })
                }
                customNote={noteItem.notes || ""}
                onCustomNoteChange={(note) =>
                  updateNotesMutation.mutate({
                    itemId: noteItem.id,
                    notes: note,
                  })
                }
              />

              <div className="flex justify-end mt-4">
                <button
                  onClick={() => setNoteItemId(null)}
                  className="px-4 py-2 bg-primary text-on-primary rounded-lg text-xs font-semibold hover:opacity-90 transition-opacity"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}