"use client";

import { useMemo, useState, useRef, useEffect } from "react";
import {
  ArrowLeft,
  Banknote,
  CreditCard,
  FileText,
  Printer,
  Receipt,
  Scissors,
  Search,
  Split,
  Wallet,
  Coffee,
  Loader2,
  Lock,
  Clock,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { adminApi } from "@/lib/api/admin";
import { CashierOrder, CashierPaymentMethod } from "@/types/cashier";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import EmptyState from "@/components/shared/EmptyState";
import {
  cancelOrderQueries,
  snapshotOrderQueries,
  restoreOrderQueries,
  setOrderStatusInCache,
  type OrdersSnapshot,
} from "@/lib/optimisticOrders";
import dynamic from "next/dynamic";

// Cash-shift modal only renders when the cashier explicitly opens it — the
// 380-line dialog (and its mutations) streams in on demand instead of sitting
// in the cashier page's initial chunk.
const CashShiftModal = dynamic(() => import("./CashShiftModal"), { ssr: false });

// Walk-in POS is only needed when the cashier opens the drawer — the heavy
// component (+ its receipt/print deps) streams in on demand instead of being
// bundled into the cashier page's initial chunk.
const WalkInPOS = dynamic(() => import("./WalkInPOS"), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-50 bg-surface-container-lowest flex items-center justify-center">
      <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  ),
});

const QUICK_TIPS = [50, 100, 200];
const DISCOUNT_PRESETS = [5, 10, 15];

function formatCurrency(value: number) {
  return `${value.toFixed(2)} ETB`;
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en", {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function timeAgo(dateStr: string) {
  const diffMins = Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000);
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const h = Math.floor(diffMins / 60);
  return `${h}h ${diffMins % 60}m ago`;
}



function statusClasses(status: CashierOrder["status"]) {
  switch (status) {
    case "Submitted": return "bg-warning-container text-on-warning-container border-warning/30";
    case "Served":    return "bg-success-container text-on-success-container border-success/30";
    case "Completed": return "bg-info-container text-on-info-container border-info/30";
    case "Cancelled": return "bg-red-50 text-red-700 border-red-200";
    default:          return "bg-surface-container text-on-surface-muted border-outline-variant/50";
  }
}

function statusAccent(status: CashierOrder["status"]) {
  switch (status) {
    case "Served":    return "bg-success";
    case "Submitted": return "bg-warning";
    case "Completed": return "bg-info";
    default:          return "bg-outline-variant/40";
  }
}

function cardToneClass(order: CashierOrder) {
  if (order.status === "Cancelled") return "border-outline-variant/50";
  if (order.status === "Completed") return "border-success/30";
  if (order.billRequested) return "border-accent";
  return "border-warning";
}

export default function CashierWorkspace() {
  const { selectedBranch } = useBranch();
  const queryClient = useQueryClient();

  const { data: userProfile } = useQuery({
    queryKey: ["adminUser"],
    queryFn: adminApi.getMe,
  });

  const userRole = userProfile?.role;
  const canManageStaff = userRole === "OWNER" || userRole === "MANAGER";

  const { data: rawOrders = [], isLoading } = useQuery({
    queryKey: ["adminOrders", selectedBranch?.id],
    queryFn: () => adminApi.getOrders({ branchId: selectedBranch?.id, limit: 100 }).then((r) => r.data),
    refetchInterval: 15000,
  });

  const { data: shift } = useQuery({
    queryKey: ["adminActiveShift"],
    queryFn: adminApi.getCurrentShift,
    refetchInterval: 30000,
  });

  const { data: settings } = useQuery({
    queryKey: ["adminSettings"],
    queryFn: adminApi.getSettings,
  });

  const { data: staff } = useQuery({
    queryKey: ["adminStaff", selectedBranch?.id],
    queryFn: () => adminApi.getStaff(selectedBranch?.id),
    enabled: canManageStaff,
  });

  const waiters = useMemo(
    () => staff?.filter((s) => s.role === "WAITER") ?? [],
    [staff],
  );

  const assignWaiterMutation = useMutation({
    mutationFn: (waiterId: string) =>
      adminApi.assignOrderWaiter(selectedOrderId!, waiterId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminOrders"] });
      queryClient.invalidateQueries({ queryKey: ["myActiveOrders"] });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: ["adminOrders"] });
    },
  });

  const taxRatePct = settings?.taxRate ?? 0;
  const taxRateFraction = taxRatePct / 100;

  const [shiftModalMode, setShiftModalMode] = useState<"open" | "close" | null>(null);

  const orders: CashierOrder[] = useMemo(() => {
    return rawOrders.map((order) => {
      let status = order.status.charAt(0) + order.status.slice(1).toLowerCase();
      if (order.status === "OPEN") status = "Submitted";
      return {
        id: order.id,
        orderNumber: order.orderNumber || `#${order.id.slice(-5).toUpperCase()}`,
        tableNumber:
          typeof order.tableId === "string"
            ? "Unknown"
            : String(order.tableId?.tableNumber || "Unknown"),
        waiterId:
          typeof order.waiterId === "string" ? order.waiterId : order.waiterId?.id || null,
        waiterName:
          typeof order.waiterId === "string"
            ? order.customerName || "Customer / Unknown"
            : order.waiterId?.name || order.customerName || "Customer / Unknown",
        branchId:
          typeof order.branchId === "string" ? order.branchId : order.branchId?.id || "",
        status: status as CashierOrder["status"],
        orderType: order.orderType,
        items: order.items.map((item) => ({
          id: item.id,
          foodId: typeof item.foodId === "string" ? item.foodId : item.foodId?.id || "",
          name:
            typeof item.foodId === "string" ? item.name || "Unknown Item" : item.foodId?.name || "Unknown Item",
          quantity: item.quantity,
          price: item.unitPrice ?? 0,
          notes: item.notes,
          status: item.status,
        })),
        subtotal: order.subtotal,
        taxAmount: order.tax,
        discountAmount: order.discount,
        totalAmount: order.total,
        createdAt: order.createdAt,
        paymentMethod: order.paymentMethod?.toLowerCase() === "cash"
          ? "Cash"
          : order.paymentMethod?.toLowerCase() === "card"
          ? "Card"
          : order.paymentMethod?.toLowerCase() === "transfer"
          ? "Transfer"
          : undefined,
        paymentBreakdown: order.paymentBreakdown,
        billRequested: order.billRequested,
      };
    });
  }, [rawOrders]);

  // ─── State ────────────────────────────────────────────────────────────────
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<"ORDERS" | "SETTLEMENTS" | "HISTORY">("ORDERS");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [discountType, setDiscountType] = useState<"fixed" | "percentage">("fixed");
  const [discount, setDiscount] = useState(0);
  const [discountInput, setDiscountInput] = useState("");
  const [amountReceivedInput, setAmountReceivedInput] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<CashierPaymentMethod>("Cash");
  const [collectedByWaiter, setCollectedByWaiter] = useState(false);
  const [showDiscount, setShowDiscount] = useState(false);
  const [showSplit, setShowSplit] = useState(false);
  const [splitMode, setSplitMode] = useState<"item" | "amount">("item");
  const [splitAmount, setSplitAmount] = useState("");
  const [selectedSplitItems, setSelectedSplitItems] = useState<Record<string, number>>({});
  const [showReceipt, setShowReceipt] = useState(false);
  const [showWalkInPOS, setShowWalkInPOS] = useState(false);
  const [settleConfirmId, setSettleConfirmId] = useState<string | null>(null);
  const [expandedWaiterId, setExpandedWaiterId] = useState<string | null>(null);
  const [showSettleAllConfirm, setShowSettleAllConfirm] = useState(false);
  const [handoverReceiptId, setHandoverReceiptId] = useState<string | null>(null);
  const [tip, setTip] = useState(0);
  const [showVoidConfirm, setShowVoidConfirm] = useState(false);
  const [splitPayment, setSplitPayment] = useState(false);
  const [splitCash, setSplitCash] = useState("");
  const [splitRemainingMethod, setSplitRemainingMethod] = useState<"Card" | "Transfer">("Card");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const completePaymentRef = useRef<() => void>(() => {});

  const selectedOrder = orders.find((o) => o.id === selectedOrderId) ?? null;

  const openOrders = useMemo(
    () => orders.filter((o) => o.status === "Submitted" || o.status === "Served"),
    [orders],
  );

  const today = new Date().setHours(0, 0, 0, 0);
  const historyOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          (o.status === "Completed" || o.status === "Cancelled") &&
          new Date(o.createdAt).setHours(0, 0, 0, 0) === today,
      ),
    [orders, today],
  );

  const salesToday = useMemo(() => historyOrders.filter((o) => o.status === "Completed"), [historyOrders]);
  const revenueToday = salesToday.reduce((s, o) => s + o.totalAmount, 0);
  const cashSales = salesToday.filter((o) => o.paymentMethod === "Cash").reduce((s, o) => s + o.totalAmount, 0);
  const cardSales = salesToday.filter((o) => o.paymentMethod === "Card").reduce((s, o) => s + o.totalAmount, 0);
  const transferSales = salesToday.filter((o) => o.paymentMethod === "Transfer").reduce((s, o) => s + o.totalAmount, 0);

  const voidRequests = useMemo(() => {
    return openOrders.flatMap((order) =>
      order.items
        .filter((item) => item.status === "VOID_REQUESTED")
        .map((item) => ({ order, item }))
    );
  }, [openOrders]);

  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    const source = activeTab === "HISTORY" ? historyOrders : openOrders;
    if (!query) return source;
    return source.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(query) ||
        o.tableNumber.toLowerCase().includes(query) ||
        o.waiterName.toLowerCase().includes(query),
    );
  }, [openOrders, historyOrders, search, activeTab]);

  const calculatedSubtotal = selectedOrder?.items.reduce((s, i) => s + i.price * i.quantity, 0) ?? 0;
  const calculatedTax = Math.max(0, (calculatedSubtotal - discount) * taxRateFraction);
  const calculatedTotal = Math.max(0, calculatedSubtotal - discount + calculatedTax + tip);

  // Quick cash denomination chips
  const quickCashAmounts = useMemo(() => {
    const amounts: { label: string; value: number }[] = [{ label: "Exact", value: calculatedTotal }];
    for (const d of [50, 100, 200, 500, 1000, 2000, 5000]) {
      const rounded = Math.ceil(calculatedTotal / d) * d;
      if (rounded !== calculatedTotal && !amounts.find((a) => a.value === rounded)) {
        amounts.push({ label: `${rounded} ETB`, value: rounded });
      }
      if (amounts.length >= 5) break;
    }
    return amounts;
  }, [calculatedTotal]);

  const applyDiscount = () => {
    const amount = Number(discountInput);
    if (!Number.isFinite(amount) || amount <= 0) return;
    setDiscount(
      discountType === "percentage"
        ? Math.min((amount / 100) * calculatedSubtotal, calculatedSubtotal)
        : Math.min(amount, calculatedSubtotal),
    );
    setShowDiscount(false);
    setDiscountInput("");
  };

  const changeDue =
    (paymentMethod === "Cash" || splitPayment) && amountReceivedInput
      ? Math.max(0, Number(amountReceivedInput) - calculatedTotal)
      : 0;

  const splitCashAmt = Number(splitCash) || 0;
  const splitRemainder = Math.max(0, calculatedTotal - splitCashAmt);

  const completeOrderMutation = useMutation({
    mutationFn: (d: {
      orderId: string;
      discount: number;
      paymentMethod: string;
      collectedByWaiter: boolean;
      tipAmount?: number;
      splitPayments?: { method: "Cash" | "Card" | "Transfer"; amount: number }[];
    }) =>
      adminApi.completeOrder(d.orderId, {
        discount: d.discount,
        paymentMethod: d.paymentMethod,
        collectedByWaiter: d.collectedByWaiter,
        tipAmount: d.tipAmount,
        splitPayments: d.splitPayments,
      }),
    onMutate: async (d: {
      orderId: string;
      discount: number;
      paymentMethod: string;
      collectedByWaiter: boolean;
      tipAmount?: number;
      splitPayments?: { method: "Cash" | "Card" | "Transfer"; amount: number }[];
    }): Promise<OrdersSnapshot[]> => {
      await cancelOrderQueries(queryClient);
      const previous = snapshotOrderQueries(queryClient);
      setOrderStatusInCache(queryClient, d.orderId, "COMPLETED");
      return previous;
    },
    onError: (
      _err: unknown,
      _vars: {
        orderId: string;
        discount: number;
        paymentMethod: string;
        collectedByWaiter: boolean;
        tipAmount?: number;
        splitPayments?: { method: "Cash" | "Card" | "Transfer"; amount: number }[];
      },
      previous?: OrdersSnapshot[],
    ) => {
      if (previous) restoreOrderQueries(queryClient, previous);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["adminOrders"] });
      setShowReceipt(true);
    },
  });

  const cancelOrderMutation = useMutation({
    mutationFn: (orderId: string) => adminApi.cancelOrder(orderId),
    onMutate: async (orderId: string): Promise<OrdersSnapshot[]> => {
      await cancelOrderQueries(queryClient);
      const previous = snapshotOrderQueries(queryClient);
      setOrderStatusInCache(queryClient, orderId, "CANCELLED");
      return previous;
    },
    onError: (_err: unknown, _vars: string, previous?: OrdersSnapshot[]) => {
      if (previous) restoreOrderQueries(queryClient, previous);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["adminOrders"] });
      setShowVoidConfirm(false);
      setSelectedOrderId(null);
    },
  });

  const completePayment = () => {
    if (!selectedOrder) return;
    const isWalkIn = selectedOrder.orderType === "WALK_IN";
    const useSplit = !isWalkIn && splitPayment;
    const cashAmt = Number(splitCash) || 0;
    const remainder = Math.max(0, calculatedTotal - cashAmt);

    let splitPayments:
      | { method: "Cash" | "Card" | "Transfer"; amount: number }[]
      | undefined;
    if (useSplit && cashAmt > 0 && cashAmt < calculatedTotal - 0.01 && remainder > 0) {
      splitPayments = [
        { method: "Cash", amount: cashAmt },
        { method: splitRemainingMethod, amount: remainder },
      ];
    }

    completeOrderMutation.mutate({
      orderId: selectedOrder.id,
      discount: isWalkIn ? 0 : discount,
      paymentMethod: isWalkIn
        ? "Cash"
        : splitPayments
        ? splitPayments[0].amount >= splitPayments[1].amount
          ? splitPayments[0].method
          : splitPayments[1].method
        : paymentMethod,
      collectedByWaiter: isWalkIn ? false : collectedByWaiter,
      tipAmount: isWalkIn ? 0 : tip,
      splitPayments,
    });
  };

  useEffect(() => {
    completePaymentRef.current = completePayment;
  });

  const printReceipt = () => window.print();

  // ─── Keyboard shortcuts ────────────────────────────────────────────────────
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const isTyping =
        !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
      const closeModal = () => {
        if (showWalkInPOS) setShowWalkInPOS(false);
        else if (showDiscount) setShowDiscount(false);
        else if (showSplit) setShowSplit(false);
        else if (showVoidConfirm) setShowVoidConfirm(false);
        else if (showReceipt) setShowReceipt(false);
        else if (settleConfirmId) setSettleConfirmId(null);
        else if (handoverReceiptId) setHandoverReceiptId(null);
        else if (showSettleAllConfirm) setShowSettleAllConfirm(false);
        else return false;
        return true;
      };

      if (e.key === "Escape") {
        if (closeModal()) e.preventDefault();
        else setSelectedOrderId(null);
        return;
      }

      // Numpad cash entry — active while a cash order is checked out.
      const numpadActive =
        !!selectedOrderId &&
        paymentMethod === "Cash" &&
        !collectedByWaiter &&
        !splitPayment &&
        !showDiscount &&
        !showSplit &&
        !showVoidConfirm &&
        !showReceipt &&
        !showWalkInPOS;
      if (numpadActive && !isTyping) {
        if (/^[0-9]$/.test(e.key)) {
          e.preventDefault();
          setAmountReceivedInput((prev) => `${prev ?? ""}${e.key}`);
          return;
        }
        if (e.key === "." && !(amountReceivedInput || "").includes(".")) {
          e.preventDefault();
          setAmountReceivedInput((prev) => `${prev ?? ""}.`);
          return;
        }
        if (e.key === "Backspace") {
          e.preventDefault();
          setAmountReceivedInput((prev) => (prev ?? "").slice(0, -1));
          return;
        }
        if (e.key === "Enter") {
          const received = Number(amountReceivedInput || 0);
          if (received >= calculatedTotal) {
            e.preventDefault();
            completePaymentRef.current();
          }
          return;
        }
      }

      if (isTyping) return;

      // Tab switch — 1=Orders, 2=Settlements, 3=History
      if (e.key === "1") setActiveTab("ORDERS");
      else if (e.key === "2") setActiveTab("SETTLEMENTS");
      else if (e.key === "3") setActiveTab("HISTORY");
      else if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    showWalkInPOS,
    showDiscount,
    showSplit,
    showVoidConfirm,
    showReceipt,
    settleConfirmId,
    handoverReceiptId,
    showSettleAllConfirm,
    selectedOrderId,
    paymentMethod,
    collectedByWaiter,
    splitPayment,
    amountReceivedInput,
    calculatedTotal,
  ]);

  const toggleSplitItem = (itemId: string, maxQty: number) => {
    setSelectedSplitItems((cur) => {
      const qty = cur[itemId] ?? 0;
      if (qty >= maxQty) {
        const next = { ...cur };
        delete next[itemId];
        return next;
      }
      return { ...cur, [itemId]: qty + 1 };
    });
  };

  const splitOrderMutation = useMutation({
    mutationFn: () => {
      if (!selectedOrder) throw new Error("No order");
      return adminApi.splitOrder(selectedOrder.id, {
        mode: splitMode,
        splitAmount: splitMode === "amount" ? splitAmount : undefined,
        items: splitMode === "item" ? selectedSplitItems : undefined,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminOrders"] });
      setShowSplit(false);
      setSplitAmount("");
      setSelectedSplitItems({});
    },
  });

  const { data: waiterDebts, isLoading: debtsLoading } = useQuery({
    queryKey: ["adminWaiterDebts", selectedBranch?.id],
    queryFn: () => adminApi.getWaiterDebts(),
    enabled: activeTab === "SETTLEMENTS",
  });

  const { data: handoverLogs, isLoading: logsLoading } = useQuery({
    queryKey: ["adminHandoverLogs", selectedBranch?.id],
    queryFn: () => adminApi.getHandoverLogs(),
    enabled: activeTab === "SETTLEMENTS",
  });

  const settleDebtMutation = useMutation({
    mutationFn: (waiterId: string) => adminApi.settleWaiterCash(waiterId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminWaiterDebts"] });
      queryClient.invalidateQueries({ queryKey: ["adminHandoverLogs"] });
      setSettleConfirmId(null);
      setShowSettleAllConfirm(false);
      setExpandedWaiterId(null);
    },
  });

  const approveVoidMutation = useMutation({
    mutationFn: (data: { orderId: string; itemId: string }) => adminApi.approveVoid(data.orderId, data.itemId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminOrders"] });
    },
  });

  const receiptPayments: { method: string; amount: number }[] = selectedOrder
    ? selectedOrder.paymentBreakdown?.length
      ? selectedOrder.paymentBreakdown
      : splitPayment && splitCashAmt > 0 && splitCashAmt < calculatedTotal
      ? [
          { method: "Cash", amount: splitCashAmt },
          { method: splitRemainingMethod, amount: splitRemainder },
        ]
      : []
    : [];

  const paymentLabel =
    receiptPayments.length > 0
      ? receiptPayments.map((p) => `${p.method} ${formatCurrency(p.amount)}`).join(" + ")
      : paymentMethod;

  // ─── RECEIPT VIEW ─────────────────────────────────────────────────────────
  if (showReceipt && selectedOrder) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3 print:hidden">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-on-surface">Payment Complete</h1>
            <p className="text-xs text-on-surface-muted mt-1">
              {selectedOrder.orderNumber} has been settled successfully.
            </p>
          </div>
          <button
            type="button"
            onClick={printReceipt}
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl text-xs font-semibold hover:bg-primary transition-colors"
          >
            <Printer className="w-4 h-4" />
            Print Receipt
          </button>
        </div>

        {/* On-screen styled receipt */}
        <div
          id="cashier-receipt"
          className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-6 max-w-lg print:max-w-none print:border-0 print:shadow-none"
        >
          <div className="text-center border-b border-dashed border-outline-variant/50 pb-6 mb-6">
            <div className="w-12 h-12 bg-success-container rounded-2xl flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-6 h-6 text-success" />
            </div>
            <h2 className="text-lg font-black text-on-surface">
              {selectedBranch?.name || "Restaurant"}
            </h2>
            <p className="text-xs text-on-surface-faint mt-1">Official Receipt</p>
          </div>

          <div className="space-y-2 text-sm border-b border-dashed border-outline-variant/50 pb-5 mb-5">
            {[
              ["Order", selectedOrder.orderNumber],
              ["Table", selectedOrder.tableNumber],
              ["Cashier", userProfile?.name || "Cashier"],
              ["Date", formatDateTime(new Date().toISOString())],
            ].map(([label, val]) => (
              <div key={label} className="flex justify-between">
                <span className="text-on-surface-muted">{label}</span>
                <span className="font-semibold text-on-surface">{val}</span>
              </div>
            ))}
          </div>

          <div className="space-y-4 border-b border-dashed border-outline-variant/50 pb-5 mb-5">
            {selectedOrder.items.map((item) => (
              <div key={item.id} className="flex justify-between gap-4 text-sm">
                <div>
                  <p className="font-medium text-on-surface">{item.name}</p>
                  <p className="text-xs text-on-surface-muted">{item.quantity} × {formatCurrency(item.price)}</p>
                </div>
                <span className="font-semibold text-on-surface">{formatCurrency(item.quantity * item.price)}</span>
              </div>
            ))}
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-on-surface-muted">Subtotal</span><span>{formatCurrency(calculatedSubtotal)}</span></div>
            {discount > 0 && (
              <div className="flex justify-between text-success"><span>Discount</span><span>- {formatCurrency(discount)}</span></div>
            )}
            <div className="flex justify-between"><span className="text-on-surface-muted">Tax ({taxRatePct}%)</span><span>{formatCurrency(calculatedTax)}</span></div>
            {tip > 0 && (
              <div className="flex justify-between text-warning"><span>Tip</span><span>{formatCurrency(tip)}</span></div>
            )}
            <div className="pt-4 border-t border-outline-variant/50 flex justify-between text-xl font-black">
              <span>Total</span>
              <span>{formatCurrency(calculatedTotal)}</span>
            </div>
            <div className="flex justify-between pt-1 text-sm">
              <span className="text-on-surface-muted">Payment</span>
              <span className="font-semibold">{paymentLabel}</span>
            </div>
          </div>
        </div>

        <div className="print:hidden">
          <button
            type="button"
            onClick={() => {
              setShowReceipt(false);
              setSelectedOrderId(null);
              setDiscount(0);
              setPaymentMethod("Cash");
              setAmountReceivedInput("");
              setSplitPayment(false);
              setSplitCash("");
              setTip(0);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 border border-outline-variant/50 bg-surface-container-lowest rounded-xl text-xs font-semibold text-on-surface-muted hover:bg-surface-container transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Open Orders
          </button>
        </div>

        <style jsx global>{`
          @media print {
            body { background: white !important; }
            #cashier-receipt { width: 100% !important; max-width: 100% !important; }
          }
        `}</style>
      </div>
    );
  }

  // ─── CHECKOUT VIEW ────────────────────────────────────────────────────────
  if (selectedOrder) {
    const isWalkIn = selectedOrder.orderType === "WALK_IN";

    return (
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={() => setSelectedOrderId(null)}
              className="inline-flex items-center gap-2 text-xs font-semibold text-on-surface-muted hover:text-on-surface transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Open Orders
            </button>
            <h1 className="text-2xl font-black tracking-tight text-on-surface mt-3">
              Checkout {selectedOrder.orderNumber}
            </h1>
            <p className="text-xs text-on-surface-muted mt-1">
              Table {selectedOrder.tableNumber} · {selectedOrder.waiterName}
            </p>
          </div>
          <span className={`px-3 py-1.5 rounded-full border text-xs font-bold ${statusClasses(selectedOrder.status)}`}>
            {selectedOrder.status}
          </span>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.4fr_0.8fr]">
          <div className="space-y-6">
            {/* Order Items */}
            <section className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl overflow-hidden">
              <div className="p-5 border-b border-outline-variant/40 flex items-center justify-between">
                <div>
                  <h2 className="font-bold text-on-surface">Order Items</h2>
                  <p className="text-xs text-on-surface-muted mt-0.5">Review before taking payment.</p>
                </div>
                <Receipt className="w-5 h-5 text-on-surface-faint" />
              </div>
              <div className="divide-y divide-outline-variant/40">
                {selectedOrder.items.map((item) => (
                  <div key={item.id} className="p-5 flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <h3 className="font-semibold text-on-surface">{item.name}</h3>
                      {item.notes && (
                        <p className="text-xs text-warning mt-1.5 bg-warning-container px-2 py-0.5 rounded-md inline-block">
                          Note: {item.notes}
                        </p>
                      )}
                      <p className="text-xs text-on-surface-faint mt-2">
                        {formatCurrency(item.price)} × {item.quantity}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="font-black text-on-surface">{formatCurrency(item.price * item.quantity)}</span>
                      <p className="text-xs text-on-surface-faint mt-1">qty: {item.quantity}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Waiter Assignment (managers/owners only, open orders) */}
            {canManageStaff && selectedOrder.status !== "Completed" && selectedOrder.status !== "Cancelled" && (
              <section className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div className="flex items-center gap-2">
                    <Coffee className="w-5 h-5 text-on-surface-faint" />
                    <div>
                      <h2 className="font-bold text-on-surface">Assign Waiter</h2>
                      <p className="text-xs text-on-surface-muted mt-0.5">Choose who handles this order.</p>
                    </div>
                  </div>
                  {assignWaiterMutation.isPending && (
                    <Loader2 className="w-4 h-4 animate-spin text-on-surface-faint" />
                  )}
                </div>

                <div className="flex gap-3">
                  <select
                    value={selectedOrder.waiterId ?? ""}
                    disabled={assignWaiterMutation.isPending || waiters.length === 0}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value) assignWaiterMutation.mutate(value);
                    }}
                    className="flex-1 px-3 py-2 border border-outline-variant/50 rounded-xl text-sm font-medium text-on-surface-muted bg-surface-container-lowest disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-primary/10"
                  >
                    <option value="">{selectedOrder.waiterId ? selectedOrder.waiterName || "Assigned waiter" : "Select a waiter…"}</option>
                    {waiters.map((w) => (
                      <option key={w.id} value={w.id}>{w.name}</option>
                    ))}
                  </select>
                  {assignWaiterMutation.isError && (
                    <p className="text-xs text-red-600 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" />
                      Failed to assign waiter
                    </p>
                  )}
                </div>
              </section>
            )}

            {/* Payment Method (not for walk-in) */}
            {!isWalkIn && (
              <section className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5">
                <div className="flex items-center gap-2 mb-5">
                  <Wallet className="w-5 h-5 text-on-surface-faint" />
                  <div>
                    <h2 className="font-bold text-on-surface">Payment Method</h2>
                    <p className="text-xs text-on-surface-muted mt-0.5">How is the customer paying?</p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  {[
                    { value: "Cash" as const, icon: Banknote },
                    { value: "Card" as const, icon: CreditCard },
                    { value: "Transfer" as const, icon: Wallet },
                  ].map(({ value, icon: Icon }) => {
                    const active = paymentMethod === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setPaymentMethod(value)}
                        className={`rounded-2xl border-2 p-4 text-left transition-all ${
                          active
                            ? "border-primary bg-primary text-white shadow-lg shadow-black/20"
                            : "border-outline-variant/50 bg-surface-container-lowest text-on-surface-muted hover:border-outline hover:bg-surface-container"
                        }`}
                      >
                        <Icon className={`w-5 h-5 mb-3 ${active ? "text-white" : "text-on-surface-faint"}`} />
                        <span className="block text-sm font-bold">{value}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Split across two methods */}
                <div className="mt-4 p-4 bg-surface-container border border-outline-variant/50 rounded-xl">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-on-surface">Split across two methods</p>
                      <p className="text-xs text-on-surface-muted mt-0.5">Collect part cash, the rest on card/transfer.</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={splitPayment}
                        onChange={(e) => setSplitPayment(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-outline-variant/40 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-surface-container-lowest after:border-outline after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary" />
                    </label>
                  </div>

                  {splitPayment && (
                    <div className="mt-4 space-y-4 pt-4 border-t border-outline-variant/50">
                      <div className="grid gap-2">
                        <label className="block text-xs font-bold text-on-surface-muted">Cash Amount (ETB)</label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={splitCash}
                          onChange={(e) => setSplitCash(e.target.value)}
                          placeholder={`0 – ${calculatedTotal.toFixed(2)}`}
                          className="w-full px-3 py-2.5 bg-surface-container-lowest border border-outline-variant/50 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
                        />
                      </div>

                      <div>
                        <p className="text-xs font-bold text-on-surface-muted mb-2">
                          Remainder {formatCurrency(splitRemainder)} paid by
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          {(["Card", "Transfer"] as const).map((m) => {
                            const active = splitRemainingMethod === m;
                            return (
                              <button
                                key={m}
                                type="button"
                                onClick={() => setSplitRemainingMethod(m)}
                                className={`px-3 py-2.5 rounded-xl text-xs font-bold border transition-all ${
                                  active
                                    ? "bg-primary text-white border-primary"
                                    : "border-outline-variant/50 bg-surface-container-lowest text-on-surface-muted hover:border-outline"
                                }`}
                              >
                                {m}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-on-surface-muted mb-1">
                          Cash Tendered (ETB)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={amountReceivedInput}
                          onChange={(e) => setAmountReceivedInput(e.target.value)}
                          placeholder="Enter cash received"
                          className="w-full px-3 py-2.5 bg-surface-container-lowest border border-outline-variant/50 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
                        />
                        {amountReceivedInput && Number(amountReceivedInput) >= calculatedTotal && (
                          <div className="mt-2 flex items-center gap-2 p-2.5 bg-success-container rounded-xl border border-success/30">
                            <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                            <p className="text-sm font-black text-on-success-container">
                              Change Due: {formatCurrency(changeDue)}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {paymentMethod === "Cash" && !splitPayment && (
                  <div className="mt-4 p-4 bg-surface-container border border-outline-variant/50 rounded-xl space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold text-on-surface">Waiter Collected Cash?</p>
                        <p className="text-xs text-on-surface-muted mt-0.5">Toggle if waiter already has the money.</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={collectedByWaiter}
                          onChange={(e) => setCollectedByWaiter(e.target.checked)}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-outline-variant/40 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-surface-container-lowest after:border-outline after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary" />
                      </label>
                    </div>

                    {!collectedByWaiter && (
                      <div className="space-y-3 pt-3 border-t border-outline-variant/50">
                        {/* Quick Cash Chips */}
                        <div>
                          <p className="text-xs font-bold text-on-surface-muted mb-2">Quick Cash</p>
                          <div className="flex flex-wrap gap-2">
                            {quickCashAmounts.map(({ label, value }) => (
                              <button
                                key={label}
                                type="button"
                                onClick={() => setAmountReceivedInput(value.toFixed(2))}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                                  Number(amountReceivedInput) === value
                                    ? "bg-primary text-white border-primary"
                                    : "bg-surface-container-lowest border-outline-variant/50 text-on-surface-muted hover:border-outline"
                                }`}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-on-surface-muted mb-1">
                            Amount Received (ETB)
                          </label>
                          <input
                            type="number"
                            min={calculatedTotal}
                            step="0.01"
                            value={amountReceivedInput}
                            onChange={(e) => setAmountReceivedInput(e.target.value)}
                            placeholder="Enter cash received"
                            className="w-full px-3 py-2.5 bg-surface-container-lowest border border-outline-variant/50 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
                          />
                          {amountReceivedInput && Number(amountReceivedInput) >= calculatedTotal && (
                            <div className="mt-2 flex items-center gap-2 p-2.5 bg-success-container rounded-xl border border-success/30">
                              <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                              <p className="text-sm font-black text-on-success-container">
                                Change Due: {formatCurrency(changeDue)}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}
          </div>

          {/* Order Summary */}
          <div className="space-y-4">
            <section className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5">
              <h2 className="font-bold text-on-surface mb-5">Order Summary</h2>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-on-surface-muted">Subtotal</span>
                  <span className="font-medium">{formatCurrency(calculatedSubtotal)}</span>
                </div>
                <div className={`flex justify-between ${discount > 0 ? "text-success" : ""}`}>
                  <span>Discount</span>
                  <span className="font-medium">- {formatCurrency(discount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-muted">Tax ({taxRatePct}%)</span>
                  <span className="font-medium">{formatCurrency(calculatedTax)}</span>
                </div>
                <div className="border-t border-outline-variant/50 pt-4 flex justify-between text-xl font-black">
                  <span>Total</span>
                  <span>{formatCurrency(calculatedTotal)}</span>
                </div>
              </div>

              <div className="space-y-2 mt-6">
                {!isWalkIn && (
                  <>
                    {/* Tip quick buttons */}
                    <div className="flex gap-1.5">
                      {QUICK_TIPS.map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setTip(tip === amt ? 0 : amt)}
                          className={`flex-1 px-2 py-2 rounded-xl text-xs font-bold border transition-all ${
                            tip === amt
                              ? "bg-accent border-accent text-white"
                              : "border-outline-variant/50 text-on-surface-muted hover:border-warning bg-surface-container-lowest"
                          }`}
                        >
                          {amt} Tip
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowDiscount((v) => !v)}
                      className={`w-full px-4 py-2.5 border rounded-xl text-xs font-semibold transition-colors ${
                        discount > 0
                          ? "border-success/30 bg-success-container text-on-success-container"
                          : "border-outline-variant/50 text-on-surface-muted hover:bg-surface-container"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Receipt className="w-4 h-4" />
                        {discount > 0 ? `Discount Applied (${formatCurrency(discount)})` : "Apply Discount"}
                      </span>
                    </button>

                    {discount > 0 && (
                      <button
                        type="button"
                        onClick={() => setDiscount(0)}
                        className="w-full px-4 py-2.5 border border-danger/30 bg-danger-container rounded-xl text-xs font-semibold text-on-danger-container"
                      >
                        Remove Discount
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setShowSplit(true)}
                      className="w-full px-4 py-2.5 border border-outline-variant/50 rounded-xl text-xs font-semibold text-on-surface-muted hover:bg-surface-container transition-colors"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Scissors className="w-4 h-4" />
                        Split Bill
                      </span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={completePayment}
                  disabled={completeOrderMutation.isPending}
                  className="w-full px-4 py-4 bg-primary text-white rounded-xl text-sm font-semibold hover:bg-primary disabled:opacity-50 transition-all"
                >
                  {completeOrderMutation.isPending
                    ? "Processing..."
                    : isWalkIn
                    ? "Mark as Completed"
                    : "Complete Payment"}
                </button>

                <button
                  type="button"
                  onClick={() => setShowVoidConfirm(true)}
                  className="w-full px-4 py-2.5 border border-danger/30 bg-danger-container/40 rounded-xl text-xs font-semibold text-danger hover:bg-danger-container transition-colors flex items-center justify-center gap-2"
                >
                  <Scissors className="w-4 h-4" />
                  Void Order
                </button>

                <button
                  type="button"
                  onClick={printReceipt}
                  className="w-full px-4 py-2.5 border border-outline-variant/50 rounded-xl text-xs font-semibold text-on-surface-muted hover:bg-surface-container transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <Printer className="w-4 h-4" />
                    Print Preview
                  </span>
                </button>
              </div>
            </section>

            <section className="bg-surface-container border border-outline-variant/50 rounded-2xl p-4">
              <p className="text-xs text-on-surface-muted">
                {isWalkIn
                  ? "Marking completed indicates the order has been handed to the customer."
                  : "Payment will mark the order as completed and update the shift balance."}
              </p>
            </section>
          </div>
        </div>

        {/* Discount Modal */}
        {showDiscount && (
          <div className="modal-backdrop fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="modal-card bg-surface-container-lowest rounded-2xl border border-outline-variant/50 shadow-2xl max-w-md w-full p-6">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-10 h-10 bg-surface-container-high rounded-xl flex items-center justify-center">
                  <Receipt className="w-5 h-5 text-on-surface-muted" />
                </div>
                <div>
                  <h3 className="font-bold text-on-surface">Apply Discount</h3>
                  <p className="text-xs text-on-surface-muted mt-0.5">Choose type and enter value.</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 mb-4">
                {(["fixed", "percentage"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setDiscountType(t)}
                    className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
                      discountType === t ? "bg-primary text-white" : "border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container"
                    }`}
                  >
                    {t === "fixed" ? "Fixed Amount (ETB)" : "Percentage (%)"}
                  </button>
                ))}
              </div>

              {discountType === "percentage" && (
                <div className="flex gap-2 mb-4">
                  {DISCOUNT_PRESETS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => { setDiscountInput(String(p)); }}
                      className={`flex-1 px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                        Number(discountInput) === p
                          ? "bg-success border-success text-white"
                          : "border-outline-variant/50 text-on-surface-muted hover:bg-success-container"
                      }`}
                    >
                      {p}%
                    </button>
                  ))}
                </div>
              )}
              <input
                type="number"
                min="0"
                max={discountType === "percentage" ? "100" : undefined}
                step="0.01"
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                placeholder={discountType === "fixed" ? "Amount in ETB" : "Percentage (0–100)"}
                className="w-full px-3 py-3 bg-surface-container border border-outline-variant/50 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
              />
              <div className="flex justify-end gap-2 mt-5">
                <button type="button" onClick={() => setShowDiscount(false)} className="px-4 py-2 border border-outline-variant/50 rounded-xl text-xs font-semibold text-on-surface-muted hover:bg-surface-container">Cancel</button>
                <button type="button" onClick={applyDiscount} className="px-4 py-2 bg-primary text-white rounded-xl text-xs font-semibold hover:bg-primary">Apply</button>
              </div>
            </div>
          </div>
        )}

        {/* Split Modal */}
        {showSplit && (
          <div className="modal-backdrop fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="modal-card bg-surface-container-lowest rounded-2xl border border-outline-variant/50 shadow-2xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-10 h-10 bg-surface-container-high rounded-xl flex items-center justify-center">
                  <Split className="w-5 h-5 text-on-surface-muted" />
                </div>
                <div>
                  <h3 className="font-bold text-on-surface">Split Bill</h3>
                  <p className="text-xs text-on-surface-muted mt-0.5">Split by item or by amount.</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 mb-5">
                {(["item", "amount"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSplitMode(m)}
                    className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
                      splitMode === m ? "bg-primary text-white" : "border border-outline-variant/50 text-on-surface-muted"
                    }`}
                  >
                    {m === "item" ? "Split by Item" : "Split by Amount"}
                  </button>
                ))}
              </div>
              {splitMode === "item" ? (
                <div className="space-y-3">
                  {selectedOrder.items.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => toggleSplitItem(item.id, item.quantity)}
                      className={`flex items-center justify-between gap-4 p-4 rounded-xl border cursor-pointer transition-all ${
                        selectedSplitItems[item.id] ? "border-primary bg-surface-container" : "border-outline-variant/50 hover:border-outline"
                      }`}
                    >
                      <div>
                        <p className="text-sm font-semibold text-on-surface">{item.name}</p>
                        <p className="text-xs text-on-surface-muted">{item.quantity} available</p>
                      </div>
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black transition-all ${
                        selectedSplitItems[item.id] ? "bg-primary text-white" : "bg-surface-container-high text-on-surface-muted"
                      }`}>
                        {selectedSplitItems[item.id] || "0"}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-on-surface-muted mb-2">Amount for this split</label>
                  <input
                    type="number" min="0" step="0.01" value={splitAmount}
                    onChange={(e) => setSplitAmount(e.target.value)}
                    placeholder="Enter amount (ETB)"
                    className="w-full px-3 py-3 bg-surface-container border border-outline-variant/50 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 mt-6">
                <button type="button" onClick={() => setShowSplit(false)} className="px-4 py-2 border border-outline-variant/50 rounded-xl text-xs font-semibold text-on-surface-muted">Cancel</button>
                <button
                  type="button"
                  disabled={
                    splitOrderMutation.isPending ||
                    (splitMode === "item" && Object.keys(selectedSplitItems).length === 0) ||
                    (splitMode === "amount" && (!splitAmount || Number(splitAmount) <= 0))
                  }
                  onClick={() => splitOrderMutation.mutate()}
                  className="px-4 py-2 bg-primary text-white rounded-xl text-xs font-semibold disabled:opacity-50 flex items-center gap-2"
                >
                  {splitOrderMutation.isPending && <Loader2 className="w-3 h-3 animate-spin" />}
                  Apply Split
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Void Confirm Modal */}
        {showVoidConfirm && selectedOrder && (
          <div className="modal-backdrop fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="modal-card bg-surface-container-lowest rounded-2xl border border-outline-variant/50 shadow-2xl max-w-md w-full p-6">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-10 h-10 bg-danger-container rounded-xl flex items-center justify-center">
                  <AlertCircle className="w-5 h-5 text-danger" />
                </div>
                <div>
                  <h3 className="font-bold text-on-surface">Void this order?</h3>
                  <p className="text-xs text-on-surface-muted mt-0.5">This will permanently cancel the order.</p>
                </div>
              </div>
              <p className="text-sm text-on-surface-muted bg-surface-container rounded-xl px-4 py-3 mb-5">
                <span className="font-bold text-on-surface">{selectedOrder.orderNumber}</span>
                {" · "}
                {formatCurrency(calculatedTotal)}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowVoidConfirm(false)}
                  className="flex-1 px-4 py-2.5 border border-outline-variant/50 rounded-xl text-xs font-semibold text-on-surface-muted hover:bg-surface-container"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => cancelOrderMutation.mutate(selectedOrder.id)}
                  disabled={cancelOrderMutation.isPending}
                  className="flex-1 px-4 py-2.5 bg-danger text-white rounded-xl text-xs font-bold hover:bg-danger/90 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {cancelOrderMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Void Order
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ─── MAIN WORKSPACE ───────────────────────────────────────────────────────
  return (
    <div className="space-y-5">

      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-on-surface">Cashier</h1>
          <p className="text-xs text-on-surface-muted mt-1">Manage orders, payments, and waiter settlements.</p>
        </div>
        <div className="flex items-center gap-2">
          {/* Shift status chip */}
          <button
            onClick={() => setShiftModalMode(shift ? "close" : "open")}
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
              shift
                ? "bg-success-container border-success/30 text-on-success-container hover:bg-success/30"
                : "bg-surface-container border-outline-variant/50 text-on-surface-muted hover:bg-surface-container-high"
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            {shift ? `Open · ${(shift.cashSales + shift.startingFloat).toLocaleString()} ETB` : "Register Closed"}
          </button>
          <button
            onClick={() => setShowWalkInPOS(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-white rounded-xl text-sm font-semibold hover:bg-primary transition-all"
          >
            <Coffee className="w-4 h-4" />
            Walk-in Order
          </button>
        </div>
      </div>

      {/* ── Tabs ── */}
      <div className="flex bg-surface-container-high/80 p-1 rounded-xl gap-1 w-full sm:w-auto">
        {([
          { key: "ORDERS", label: "Orders", count: openOrders.length },
          { key: "SETTLEMENTS", label: "Settlements" },
          { key: "HISTORY", label: "History", count: historyOrders.length },
        ]).map(({ key, label, count }) => (
          <button
            key={key}
            onClick={() => setActiveTab(key as "ORDERS" | "SETTLEMENTS" | "HISTORY")}
            className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              activeTab === key ? "bg-surface-container-lowest text-on-surface shadow-sm" : "text-on-surface-muted hover:text-on-surface-muted"
            }`}
          >
            {label}
            {count !== undefined && count > 0 && (
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                activeTab === key ? "bg-primary text-white" : "bg-outline-variant/50 text-on-surface-muted"
              }`}>
                {count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ── SETTLEMENTS TAB ── */}
      {activeTab === "SETTLEMENTS" ? (
        <div>
          {debtsLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-40 bg-surface-container-lowest border border-outline-variant/50 rounded-2xl animate-pulse" />
              ))}
            </div>
          ) : !waiterDebts || waiterDebts.length === 0 ? (
            <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-16 text-center">
              <div className="w-16 h-16 bg-success-container rounded-2xl flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-8 h-8 text-success" />
              </div>
              <p className="text-base font-bold text-on-surface">All Clear!</p>
              <p className="text-sm text-on-surface-muted mt-1">No pending waiter cash settlements.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {waiterDebts.map((item) => {
                const expanded = expandedWaiterId === item.waiter.id;
                return (
                  <div key={item.waiter.id} className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5 hover:shadow-md transition-all">
                    <div className="flex items-center gap-3 mb-5">
                      <div className="w-11 h-11 bg-surface-container-high rounded-full flex items-center justify-center font-black text-on-surface-muted text-base border border-outline-variant/50">
                        {item.waiter.name?.charAt(0).toUpperCase() || "?"}
                      </div>
                      <div>
                        <p className="font-bold text-on-surface">{item.waiter.name}</p>
                        <p className="text-xs text-on-surface-faint">
                          Waiter · {item.orderCount} pending order{item.orderCount === 1 ? "" : "s"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between mb-5">
                      <p className="text-xs text-on-surface-muted font-medium">Pending Cash</p>
                      <p className="text-2xl font-black text-danger">{formatCurrency(item.debt)}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedWaiterId(expanded ? null : item.waiter.id)}
                      className="w-full mb-3 px-3 py-2 border border-outline-variant/50 rounded-xl text-xs font-semibold text-on-surface-muted hover:bg-surface-container transition-colors flex items-center justify-between"
                    >
                      <span>{expanded ? "Hide Orders" : "View Orders"}</span>
                      <span className={`transition-transform ${expanded ? "rotate-180" : ""}`}>▾</span>
                    </button>

                    {expanded && item.orders && item.orders.length > 0 && (
                      <div className="mb-4 border border-outline-variant/40 rounded-xl divide-y divide-outline-variant/40 max-h-56 overflow-y-auto">
                        {item.orders.map((o) => (
                          <div key={o.id} className="px-3 py-2.5 flex items-center justify-between gap-3">
                            <div>
                              <p className="text-xs font-bold text-on-surface">{o.orderNumber}</p>
                              <p className="text-[10px] text-on-surface-faint">
                                {o.tableNumber ? `${formatTime(o.createdAt)} · Table ${o.tableNumber}` : formatTime(o.createdAt)}
                              </p>
                            </div>
                            <span className="text-xs font-bold text-on-surface">{formatCurrency(o.total)}</span>
                          </div>
                        ))}
                        <div className="px-3 py-2.5 bg-surface-container flex items-center justify-between">
                          <span className="text-[11px] font-bold text-on-surface-muted">Total Due</span>
                          <span className="text-xs font-black text-danger">{formatCurrency(item.debt)}</span>
                        </div>
                      </div>
                    )}

                    <div className="flex gap-2">
                      {settleConfirmId === item.waiter.id ? (
                        <div className="flex-1 space-y-2.5">
                          <p className="text-xs text-on-surface-muted text-center font-medium bg-surface-container rounded-xl px-3 py-2">
                            Confirm collecting {formatCurrency(item.debt)} from {item.waiter.name}?
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              onClick={() => setSettleConfirmId(null)}
                              className="py-2.5 border border-outline-variant/50 rounded-xl text-xs font-bold text-on-surface-muted hover:bg-surface-container transition-colors"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={() => settleDebtMutation.mutate(item.waiter.id)}
                              disabled={settleDebtMutation.isPending}
                              className="py-2.5 bg-success text-white rounded-xl text-xs font-bold hover:bg-success/90 disabled:opacity-50 flex items-center justify-center gap-1.5 transition-colors"
                            >
                              {settleDebtMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                              Confirm
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <button
                            onClick={() => setSettleConfirmId(item.waiter.id)}
                            disabled={item.debt === 0}
                            className="flex-1 py-3 bg-primary text-white rounded-xl text-xs font-bold hover:bg-primary disabled:opacity-40 flex items-center justify-center gap-2 transition-colors"
                          >
                            <Banknote className="w-4 h-4" />
                            Collect Cash
                          </button>
                          <button
                            onClick={() => setHandoverReceiptId(item.waiter.id)}
                            disabled={item.debt === 0}
                            title="Print handover slip"
                            className="px-3 py-3 border border-outline-variant/50 rounded-xl text-on-surface-muted hover:bg-surface-container disabled:opacity-40 transition-colors"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Settle All button */}
          {waiterDebts && waiterDebts.length > 0 && (
            <button
              onClick={() => setShowSettleAllConfirm(true)}
              disabled={settleDebtMutation.isPending}
              className="mt-6 w-full px-4 py-3 bg-success text-white rounded-xl text-xs font-bold hover:bg-success/90 disabled:opacity-50 flex items-center justify-center gap-2 transition-colors"
            >
              {settleDebtMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              Settle All ({formatCurrency(waiterDebts.reduce((s: number, item) => s + item.debt, 0))})
            </button>
          )}

          {/* Handover Logs Section */}
          <div className="mt-8 pt-8 border-t border-outline-variant/50">
            <h3 className="text-lg font-bold text-on-surface mb-4">Recent Cash Handovers</h3>
            {logsLoading ? (
              <div className="flex justify-center p-8"><LoadingSpinner size="md" label="Loading handovers…" /></div>
            ) : !handoverLogs || handoverLogs.length === 0 ? (
              <div className="bg-surface-container border border-outline-variant/50 rounded-xl p-8 text-center text-on-surface-muted text-sm">
                No handovers recorded yet for this shift.
              </div>
            ) : (
              <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl overflow-hidden">
                <table className="w-full text-left text-sm">
                  <thead className="bg-surface-container border-b border-outline-variant/50 text-on-surface-muted">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Time</th>
                      <th className="px-4 py-3 font-semibold">Waiter</th>
                      <th className="px-4 py-3 font-semibold">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/40">
                    {handoverLogs.map((log) => (
                      <tr key={log._id}>
                        <td className="px-4 py-3 text-on-surface-muted">{formatTime(log.createdAt)}</td>
                        <td className="px-4 py-3 font-medium text-on-surface">{log.waiterId?.name || "Unknown"}</td>
                        <td className="px-4 py-3 font-bold text-success">{formatCurrency(log.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* ── Stats Row ── */}
          {activeTab === "HISTORY" ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: "Revenue Today", value: formatCurrency(revenueToday), accent: "text-success", bg: "bg-success-container border-success/30" },
                { label: "Orders Completed", value: salesToday.length.toString(), accent: "text-on-surface", bg: "bg-surface-container-lowest border-outline-variant/50" },
                { label: "Cash Sales", value: formatCurrency(cashSales), accent: "text-on-surface", bg: "bg-surface-container-lowest border-outline-variant/50" },
                { label: "Card & Transfer", value: formatCurrency(cardSales + transferSales), accent: "text-on-surface", bg: "bg-surface-container-lowest border-outline-variant/50" },
              ].map(({ label, value, accent, bg }) => (
                <div key={label} className={`border rounded-2xl p-4 ${bg}`}>
                  <p className="text-xs text-on-surface-muted font-medium">{label}</p>
                  <p className={`text-2xl font-black mt-1 ${accent}`}>{value}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-4">
                <p className="text-xs text-on-surface-muted font-medium">Open Orders</p>
                <p className="text-2xl font-black text-on-surface mt-1">{openOrders.length}</p>
              </div>
              <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-4">
                <p className="text-xs text-on-surface-muted font-medium">Outstanding Total</p>
                <p className="text-2xl font-black text-on-surface mt-1">
                  {formatCurrency(openOrders.reduce((s, o) => s + o.totalAmount, 0))}
                </p>
              </div>
              <div className="bg-success-container border border-success/30 rounded-2xl p-4">
                <p className="text-xs text-success font-medium">Ready for Checkout</p>
                <p className="text-2xl font-black text-on-success-container mt-1">
                  {openOrders.filter((o) => o.status === "Served").length}
                </p>
              </div>
            </div>
          )}

          {/* ── Search ── */}
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-faint" />
            <input
              type="text"
              ref={searchInputRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by order #, table, or waiter..."
              className="w-full pl-10 pr-4 py-3 bg-surface-container-lowest border border-outline-variant/50 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-all"
            />
          </div>

          {/* Void Requests Alert */}
          {voidRequests.length > 0 && activeTab === "ORDERS" && (
            <div className="bg-warning-container border border-warning/30 rounded-2xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <AlertCircle className="w-5 h-5 text-warning" />
                <h3 className="font-bold text-on-warning-container">Pending Void Requests</h3>
              </div>
              <div className="space-y-2">
                {voidRequests.map(({ order, item }) => (
                  <div key={item.id} className="flex items-center justify-between bg-surface-container-lowest rounded-xl p-3 border border-warning/30">
                    <div>
                      <p className="text-sm font-semibold text-on-surface">
                        {item.name} <span className="text-xs text-on-surface-muted font-normal">x{item.quantity}</span>
                      </p>
                      <p className="text-xs text-on-surface-muted">
                        Table {order.tableNumber} • Order {order.orderNumber}
                      </p>
                    </div>
                    <button
                      onClick={() => approveVoidMutation.mutate({ orderId: order.id, itemId: item.id })}
                      disabled={approveVoidMutation.isPending}
                      className="px-3 py-1.5 bg-warning text-white text-xs font-bold rounded-lg hover:bg-warning/90 disabled:opacity-50 transition-colors"
                    >
                      Approve Void
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Order Cards Grid ── */}
          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="h-52 bg-surface-container-lowest rounded-2xl border border-outline-variant/50 animate-pulse" />
              ))}
            </div>
          ) : filteredOrders.length === 0 ? (
            <EmptyState
              icon={<FileText className="w-8 h-8" />}
              title={activeTab === "HISTORY" ? "No historical orders today" : "No open orders"}
              description={
                activeTab === "HISTORY"
                  ? "Completed and cancelled orders will appear here."
                  : "Orders submitted by waiters will appear here."
              }
              illustration
              className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl"
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredOrders.map((order) => (
                <div
                  key={order.id}
                  className={`bg-surface-container-lowest ${cardToneClass(order)} rounded-2xl p-5 hover:shadow-md transition-all group relative overflow-hidden`}
                >
                  {/* Status accent top line */}
                  <div className={`absolute top-0 left-0 right-0 h-0.5 ${statusAccent(order.status)}`} />
                  
                  {order.billRequested && (
                    <div className="absolute top-0 right-0 px-3 py-1 bg-danger text-white text-[10px] font-black tracking-wider uppercase rounded-bl-xl z-10">
                      Bill Requested
                    </div>
                  )}

                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <h3 className="text-lg font-black text-on-surface">{order.orderNumber}</h3>
                      <p className="text-xs text-on-surface-faint mt-0.5">Table {order.tableNumber}</p>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full border text-[10px] font-bold ${statusClasses(order.status)}`}>
                      {order.status}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-7 h-7 rounded-full bg-surface-container-high flex items-center justify-center font-black text-on-surface-muted text-xs border border-outline-variant/50">
                      {order.waiterName.charAt(0).toUpperCase()}
                    </div>
                    <span className="text-xs font-medium text-on-surface-muted">{order.waiterName}</span>
                    <div className="flex items-center gap-1 ml-auto text-on-surface-faint">
                      <Clock className="w-3 h-3" />
                      <span className="text-[11px] font-medium">{timeAgo(order.createdAt)}</span>
                    </div>
                  </div>

                  <p className="text-xs text-on-surface-faint mb-4 line-clamp-1">
                    {order.items.map((i) => i.name).join(", ")}
                  </p>

                  <div className="flex items-center justify-between">
                    <p className="text-xl font-black text-on-surface">{formatCurrency(order.totalAmount)}</p>
                    {activeTab === "HISTORY" ? (
                      <button
                        type="button"
                        onClick={() => { setSelectedOrderId(order.id); setShowReceipt(true); }}
                        className="px-3 py-2 border border-outline-variant/50 bg-surface-container-lowest text-on-surface-muted rounded-xl text-xs font-bold hover:bg-surface-container transition-all flex items-center gap-1.5"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        View Receipt
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => { setSelectedOrderId(order.id); setDiscount(order.discountAmount); setTip(0); setShowReceipt(false); }}
                        className="px-3 py-2 bg-primary text-white rounded-xl text-xs font-bold hover:bg-success group-hover:bg-success transition-all flex items-center gap-1.5"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        Checkout
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {showWalkInPOS && selectedBranch && (
        <WalkInPOS branchId={selectedBranch.id} onClose={() => setShowWalkInPOS(false)} />
      )}

      {/* Settle All confirm */}
      {showSettleAllConfirm && waiterDebts && waiterDebts.length > 0 && (
        <div className="modal-backdrop fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="modal-card bg-surface-container-lowest rounded-2xl border border-outline-variant/50 shadow-2xl max-w-md w-full p-6">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 bg-success-container rounded-xl flex items-center justify-center">
                <Banknote className="w-5 h-5 text-success" />
              </div>
              <div>
                <h3 className="font-bold text-on-surface">Settle all waiters?</h3>
                <p className="text-xs text-on-surface-muted mt-0.5">
                  Collect cash from everyone at once.
                </p>
              </div>
            </div>
            <p className="text-sm text-on-surface-muted bg-surface-container rounded-xl px-4 py-3 mb-5 flex items-center justify-between gap-3">
              <span>
                {waiterDebts.filter((w) => w.debt > 0).length} waiter(s) ·{" "}
                {formatCurrency(waiterDebts.reduce((s: number, w) => s + w.debt, 0))}
              </span>
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowSettleAllConfirm(false)}
                className="flex-1 px-4 py-2.5 border border-outline-variant/50 rounded-xl text-xs font-semibold text-on-surface-muted hover:bg-surface-container"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={settleDebtMutation.isPending}
                onClick={() => {
                  waiterDebts.forEach((item) => {
                    if (item.debt > 0) settleDebtMutation.mutate(item.waiter.id);
                  });
                }}
                className="flex-1 px-4 py-2.5 bg-success text-white rounded-xl text-xs font-bold hover:bg-success/90 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {settleDebtMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Settle All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Handover slip */}
      {handoverReceiptId && waiterDebts && (() => {
        const r = waiterDebts.find((w) => w.waiter.id === handoverReceiptId);
        if (!r) return null;
        return (
          <div className="modal-backdrop fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="modal-card bg-surface-container-lowest rounded-2xl border border-outline-variant/50 shadow-2xl max-w-sm w-full p-6 print:max-w-none print:shadow-none print:border-0">
              {/* On-screen controls */}
              <div className="flex items-center justify-between gap-3 mb-6 print:hidden">
                <div>
                  <h3 className="font-bold text-on-surface">Cash Handover Slip</h3>
                  <p className="text-xs text-on-surface-muted mt-0.5">{r.waiter.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setHandoverReceiptId(null)}
                  className="px-3 py-2 border border-outline-variant/50 rounded-xl text-xs font-semibold text-on-surface-muted hover:bg-surface-container"
                >
                  Close
                </button>
              </div>

              {/* Printable slip */}
              <div id="print-area-handover" className="font-mono text-xs text-on-surface">
                <div className="text-center pb-4 mb-4 border-b border-dashed border-outline print:hidden">
                  <p className="text-sm font-black">{selectedBranch?.name || "Restaurant"}</p>
                  <p className="text-on-surface-muted mt-0.5">CASH HANDOVER SLIP</p>
                </div>

                {/* The branch line shows only on paper since it's hidden on screen above */}
                <div className="hidden print:block text-center pb-2">
                  <p className="text-sm font-black">{selectedBranch?.name || "Restaurant"}</p>
                  <p className="mt-0.5">CASH HANDOVER SLIP</p>
                </div>

                <div className="space-y-1 pb-4 mb-4 border-b border-dashed border-outline">
                  <div className="flex justify-between">
                    <span className="text-on-surface-muted">Waiter</span>
                    <span className="font-bold">{r.waiter.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-on-surface-muted">Date</span>
                    <span>{formatDateTime(new Date().toISOString())}</span>
                  </div>
                </div>

                {r.orders?.map((o) => (
                  <div key={o.id} className="flex justify-between gap-3 pb-1.5">
                    <span>{o.orderNumber}{o.tableNumber ? ` · T${o.tableNumber}` : ""}</span>
                    <span className="font-bold">{formatCurrency(o.total)}</span>
                  </div>
                ))}

                <div className="flex justify-between items-center pt-3 pb-5 mt-3 border-t border-outline-variant/50">
                  <span className="font-black">TOTAL</span>
                  <span className="font-black text-base">{formatCurrency(r.debt)}</span>
                </div>

                <div className="grid grid-cols-2 gap-8 pt-8 pb-2">
                  <div className="border-t border-outline pt-2 text-[10px] text-on-surface-muted">Waiter Signature</div>
                  <div className="border-t border-outline pt-2 text-[10px] text-on-surface-muted">Cashier Signature</div>
                </div>

                <div className="mt-6 flex gap-2 print:hidden">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="flex-1 px-4 py-2.5 bg-primary text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 hover:bg-primary"
                  >
                    <Printer className="w-4 h-4" />
                    Print
                  </button>
                </div>
              </div>
            </div>

            <style jsx global>{`
              @media print {
                body * { visibility: hidden; }
                #print-area-handover, #print-area-handover * { visibility: visible; }
                #print-area-handover { position: absolute; top: 0; left: 0; width: 100%; padding: 24px; }
              }
            `}</style>
          </div>
        );
      })()}

      {shiftModalMode && (
        <CashShiftModal
          mode={shiftModalMode}
          shift={shift || undefined}
          onClose={() => setShiftModalMode(null)}
        />
      )}
    </div>
  );
}
