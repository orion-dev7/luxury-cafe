"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  ClipboardList,
  Clock,
  Flame,
  CheckCircle2,
  Send,
  Receipt,
  Loader2,
  ShoppingBag,
} from "lucide-react";
import { adminApi } from "@/lib/api/admin";
import { Badge } from "@/components/shared/Badge";
import { type WaiterOrderItem, type WaiterOrderStatus } from "@/types";
import {
  cancelOrderQueries,
  snapshotOrderQueries,
  restoreOrderQueries,
  setOrderStatusInCache,
  setBillRequestedInCache,
  type OrdersSnapshot,
} from "@/lib/optimisticOrders";

interface ActiveOrder {
  id: string;
  orderNumber?: string;
  tableId?: { id: string; tableNumber: number } | null;
  tableNumber?: number;
  status: WaiterOrderStatus;
  assignedByCashier?: boolean;
  createdAt: string;
  total: number;
  items?: WaiterOrderItem[];
}

interface WaiterOrderPanelProps {
  className?: string;
  onOpenOrder?: (order: ActiveOrder) => void;
}

function formatRelativeTime(dateString: string): string {
  const now = Date.now();
  const then = new Date(dateString).getTime();
  const diffSec = Math.max(0, Math.floor((now - then) / 1000));

  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

function formatETB(amount: number): string {
  return `ETB ${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const statusCardStyle: Record<string, { border: string; dot: string; badge: string }> = {
  OPEN: { border: "border-primary/20", dot: "bg-primary", badge: "bg-primary/10 text-primary" },
  DRAFT: { border: "border-primary/20", dot: "bg-primary", badge: "bg-primary/10 text-primary" },
  SUBMITTED: { border: "border-warning/20", dot: "bg-warning", badge: "bg-warning/10 text-warning" },
  IN_PROGRESS: { border: "border-accent/30", dot: "bg-accent", badge: "bg-accent-container text-on-accent-container" },
  SERVED: { border: "border-success/20", dot: "bg-success", badge: "bg-success/10 text-success" },
};

const statusLabel: Record<string, string> = {
  OPEN: "Open",
  DRAFT: "Draft",
  SUBMITTED: "In Kitchen",
  IN_PROGRESS: "Cooking",
  SERVED: "Served",
};

const cardVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.06, type: "spring" as const, stiffness: 350, damping: 30 },
  }),
  exit: { opacity: 0, y: -12, transition: { duration: 0.2 } },
};

export default function WaiterOrderPanel({
  className = "",
  onOpenOrder,
}: WaiterOrderPanelProps) {
  const queryClient = useQueryClient();

  const { data: rawData = [], isLoading } = useQuery({
    queryKey: ["myActiveOrders"],
    queryFn: adminApi.getMyActiveOrders,
    refetchInterval: 20000,
  });

  const orders = rawData as unknown as ActiveOrder[];

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["myActiveOrders"] });

  const makeOptimistic = (
    toStatus: (vars: string) => string,
  ): {
    onMutate: (vars: string) => Promise<OrdersSnapshot[]>;
    onError: (err: unknown, vars: string, previous?: OrdersSnapshot[]) => void;
    onSettled: () => void;
  } => ({
    onMutate: async (vars: string): Promise<OrdersSnapshot[]> => {
      await cancelOrderQueries(queryClient);
      const previous = snapshotOrderQueries(queryClient);
      setOrderStatusInCache(queryClient, vars, toStatus(vars));
      return previous;
    },
    onError: (_err: unknown, _vars: string, previous?: OrdersSnapshot[]) => {
      if (previous) restoreOrderQueries(queryClient, previous);
    },
    onSettled: invalidate,
  });

  const submitMutation = useMutation({
    mutationFn: (orderId: string) => adminApi.submitOrder(orderId),
    ...makeOptimistic(() => "SUBMITTED"),
  });

  const cookingMutation = useMutation({
    mutationFn: (orderId: string) => adminApi.markCooking(orderId),
    ...makeOptimistic(() => "IN_PROGRESS"),
  });

  const serveMutation = useMutation({
    mutationFn: (orderId: string) => adminApi.markOrderServed(orderId),
    ...makeOptimistic(() => "SERVED"),
  });

  const billMutation = useMutation({
    mutationFn: (orderId: string) => adminApi.requestBill(orderId),
    onMutate: async (vars: string): Promise<OrdersSnapshot[]> => {
      await cancelOrderQueries(queryClient);
      const previous = snapshotOrderQueries(queryClient);
      setBillRequestedInCache(queryClient, vars);
      return previous;
    },
    onError: (_err: unknown, _vars: string, previous?: OrdersSnapshot[]) => {
      if (previous) restoreOrderQueries(queryClient, previous);
    },
    onSettled: invalidate,
  });

  const completeMutation = useMutation({
    mutationFn: (orderId: string) => adminApi.completeOrder(orderId),
    ...makeOptimistic(() => "COMPLETED"),
  });

  if (isLoading) {
    return (
      <div className={`flex flex-col gap-3 ${className}`}>
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-40 rounded-2xl bg-surface-container-low animate-pulse" />
        ))}
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className={`flex flex-col items-center justify-center py-16 text-center ${className}`}>
        <div className="w-14 h-14 rounded-2xl bg-surface-container-high flex items-center justify-center mb-4">
          <ClipboardList className="h-7 w-7 text-on-surface-muted" />
        </div>
        <p className="text-sm font-semibold text-on-surface-muted">No active orders</p>
        <p className="text-xs text-on-surface-muted/60 mt-1">
          Orders you create or are assigned will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      <AnimatePresence initial={false}>
        {orders.map((order: ActiveOrder, i: number) => {
          const style = statusCardStyle[order.status] ?? statusCardStyle.OPEN;
          const assignedByCashier = !!order.assignedByCashier;
          const itemCount = order.items?.length ?? 0;

          return (
            <motion.div
              key={order.id}
              custom={i}
              layout
              variants={cardVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              onClick={() => onOpenOrder?.(order)}
              className={`relative rounded-2xl border ${style.border} bg-surface-container-low p-4 cursor-pointer transition-shadow hover:shadow-md`}
            >
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="relative flex h-2.5 w-2.5 shrink-0 mt-0.5">
                    <span
                      className={`absolute inline-flex h-full w-full rounded-full ${style.dot} ${
                        order.status === "SUBMITTED" || order.status === "IN_PROGRESS" ? "animate-ping opacity-75" : ""
                      }`}
                    />
                    <span className={`relative inline-flex h-2 w-2 rounded-full ${style.dot}`} />
                  </span>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-on-surface">
                        #{order.orderNumber}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${style.badge}`}
                      >
                        {statusLabel[order.status] ?? order.status}
                      </span>
                    </div>

                    <div className="mt-1 flex items-center gap-2 text-xs text-on-surface-muted">
                      <span>{order.tableNumber ? `Table ${order.tableNumber}` : "Walk-in"}</span>
                      <span className="text-on-surface-muted/40">·</span>
                      <span className="flex items-center gap-1">
                        <ShoppingBag className="h-3 w-3" />
                        {itemCount} {itemCount === 1 ? "item" : "items"}
                      </span>
                      <span className="text-on-surface-muted/40">·</span>
                      <span className="font-semibold text-on-surface">{formatETB(order.total)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <span className="flex items-center gap-1 text-[11px] text-on-surface-muted">
                    <Clock className="h-3 w-3" />
                    {formatRelativeTime(order.createdAt)}
                  </span>
                  {assignedByCashier ? (
                    <Badge variant="accent" size="sm">
                      Assigned by Cashier
                    </Badge>
                  ) : (
                    <Badge variant="neutral" size="sm">
                      Created
                    </Badge>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-px py-2">
                {order.items?.map((item: WaiterOrderItem) => (
                  <div key={item.id} className="flex items-baseline justify-between gap-3 text-xs">
                    <span className="min-w-0 truncate text-on-surface-muted">
                      {item.quantity}× {item.name}
                      {item.quickNotes?.length ? (
                        <span className="ml-1 text-accent font-medium">
                          {item.quickNotes.map((n: string) => `· ${n}`).join(" ")}
                        </span>
                      ) : null}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-on-surface-muted/10">
                {(order.status === "OPEN" || order.status === "DRAFT") && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      submitMutation.mutate(order.id);
                    }}
                    disabled={submitMutation.isPending}
                    className="flex-1 flex items-center justify-center gap-2 px-3 py-2.5 bg-primary text-on-primary rounded-xl text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-all"
                  >
                    {submitMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    Send to Kitchen
                  </button>
                )}

                {order.status === "SUBMITTED" && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      cookingMutation.mutate(order.id);
                    }}
                    disabled={cookingMutation.isPending}
                    className="flex-1 flex items-center justify-center gap-2 px-3 py-2.5 bg-accent text-white rounded-xl text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-all"
                  >
                    {cookingMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Flame className="h-3.5 w-3.5" />
                    )}
                    Cooking
                  </button>
                )}

                {order.status === "IN_PROGRESS" && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      serveMutation.mutate(order.id);
                    }}
                    disabled={serveMutation.isPending}
                    className="flex-1 flex items-center justify-center gap-2 px-3 py-2.5 bg-success text-on-success rounded-xl text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-all"
                  >
                    {serveMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    Mark Delivered
                  </button>
                )}

                {order.status === "SERVED" && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      billMutation.mutate(order.id);
                    }}
                    disabled={billMutation.isPending}
                    className="flex-1 flex items-center justify-center gap-2 px-3 py-2.5 bg-warning text-on-warning rounded-xl text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-all"
                  >
                    {billMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Receipt className="h-3.5 w-3.5" />
                    )}
                    Request Bill
                  </button>
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    completeMutation.mutate(order.id);
                  }}
                  disabled={completeMutation.isPending}
                  className="flex items-center justify-center gap-2 px-3 py-2.5 bg-surface-container-high text-on-surface rounded-xl text-xs font-semibold hover:bg-surface-container-highest disabled:opacity-50 transition-all"
                >
                  {completeMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Flame className="h-3.5 w-3.5" />
                  )}
                  Complete
                </button>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
