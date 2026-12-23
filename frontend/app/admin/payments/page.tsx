"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  Eye,
  RotateCcw,
  XCircle,
  Zap,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi } from "@/lib/api/admin";
import type { AdminOrder, PaymentStatus } from "@/types";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import ErrorState from "@/components/shared/ErrorState";
import EmptyState from "@/components/shared/EmptyState";
import Modal from "@/components/shared/Modal";
import Button from "@/components/shared/Button";
import { useToast } from "@/components/shared/Toast";
import { PaymentEvidenceCard } from "@/components/admin/PaymentEvidenceCard";

type ActionMode = "reject" | "refund" | "cash";

const PAYMENT_LABELS: Record<PaymentStatus, string> = {
  UNPAID: "Unpaid",
  SUBMITTED: "Submitted",
  VERIFYING: "Verifying",
  NEEDS_REVIEW: "Needs review",
  PAID: "Paid",
  FAILED: "Failed",
  REFUNDED: "Refunded",
};

const PAYMENT_STYLES: Record<string, string> = {
  PAID: "bg-emerald-50 text-emerald-700 border-emerald-200",
  SUBMITTED: "bg-sky-50 text-sky-700 border-sky-200",
  VERIFYING: "bg-sky-50 text-sky-700 border-sky-200",
  NEEDS_REVIEW: "bg-amber-50 text-amber-700 border-amber-200",
  FAILED: "bg-rose-50 text-rose-700 border-rose-200",
  REFUNDED: "bg-slate-50 text-slate-700 border-slate-200",
  UNPAID: "bg-surface-container text-on-surface-muted border-outline-variant/50",
};

const ORDER_STATUS_LABELS: Record<string, string> = {
  AWAITING_PAYMENT: "Awaiting Payment",
  PAID: "Paid",
  PREPARING: "Preparing",
  READY: "Ready",
  OUT_FOR_DELIVERY: "Out for Delivery",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
};

function PaymentBadge({ status }: { status: PaymentStatus }) {
  return (
    <span
      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
        PAYMENT_STYLES[status] ??
        "bg-surface-container text-on-surface-muted border-outline-variant/50"
      }`}
    >
      {PAYMENT_LABELS[status] ?? status}
    </span>
  );
}

export default function AdminPaymentsPage() {
  const { selectedBranch } = useBranch();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [mode, setMode] = useState<ActionMode | null>(null);

  const [approveNote, setApproveNote] = useState("");
  const [approveReference, setApproveReference] = useState("");
  const [approveAccount, setApproveAccount] = useState("");
  const [rejectNote, setRejectNote] = useState("");
  const [refundNote, setRefundNote] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundMethod, setRefundMethod] = useState("");
  const [refundReference, setRefundReference] = useState("");
  const [cashAmount, setCashAmount] = useState("");
  const [cashNote, setCashNote] = useState("");
  const [cashReference, setCashReference] = useState("");

  const paymentsQuery = useQuery({
    queryKey: ["adminPayments", selectedBranch?.id ?? "all"],
    queryFn: () => adminApi.getPayments(),
    refetchInterval: 15_000,
  });

  const paidQuery = useQuery({
    queryKey: ["adminOrders", selectedBranch?.id ?? "all", "paid-recent"],
    queryFn: () => adminApi.getOrders({ paymentStatus: "PAID", limit: 30 }),
    refetchInterval: 30_000,
  });

  const queue = paymentsQuery.data?.queue ?? [];
  const awaiting = paymentsQuery.data?.awaiting ?? [];
  const recentPaid = (paidQuery.data?.orders ?? []).filter(
    (order) => order.status !== "CANCELLED",
  );

  const allOrders = [...queue, ...awaiting, ...recentPaid];
  const selectedOrder: AdminOrder | undefined = allOrders.find(
    (o) => o.id === selectedOrderId,
  );

  const resetModalState = () => {
    setApproveNote("");
    setApproveReference("");
    setApproveAccount("");
    setRejectNote("");
    setRefundNote("");
    setRefundAmount("");
    setRefundMethod("");
    setRefundReference("");
    setCashAmount("");
    setCashNote("");
    setCashReference("");
    setMode(null);
  };

  const openOrder = (
    order: AdminOrder,
    initialMode: ActionMode | null = null,
  ) => {
    setSelectedOrderId(order.id);
    resetModalState();
    if (initialMode === "refund") {
      setMode("refund");
      setRefundAmount(String(order.paidAmount ?? order.total));
      setRefundMethod(order.paymentMethod ?? "");
    }
    if (initialMode === "cash") {
      setMode("cash");
      setCashAmount(String(order.total));
    }
  };

  const closeOrder = () => {
    setSelectedOrderId(null);
    resetModalState();
  };

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["adminPayments"] });
    queryClient.invalidateQueries({ queryKey: ["adminOrders"] });
    queryClient.invalidateQueries({ queryKey: ["adminDashboard"] });
    queryClient.invalidateQueries({ queryKey: ["adminNotifications"] });
  };

  const approveMutation = useMutation({
    mutationFn: (orderId: string) =>
      adminApi.approvePayment(orderId, {
        note: approveNote.trim() || undefined,
        reference: approveReference.trim() || undefined,
        account: approveAccount.trim() || undefined,
      }),
    onSuccess: () => {
      invalidate();
      closeOrder();
      toast({
        title: t("Payment approved"),
        description: t("The order is now paid and visible to the kitchen."),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not approve payment"),
        description: err.message,
        type: "error",
      });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (orderId: string) =>
      adminApi.rejectPayment(orderId, rejectNote.trim()),
    onSuccess: () => {
      invalidate();
      closeOrder();
      toast({
        title: t("Payment rejected"),
        description: t("The decision and reason were recorded."),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not reject payment"),
        description: err.message,
        type: "error",
      });
    },
  });

  const devMarkPaidMutation = useMutation({
    mutationFn: (orderId: string) => adminApi.devMarkOrderPaid(orderId),
    onSuccess: () => {
      invalidate();
      toast({
        title: t("Order marked paid (dev)"),
        description: t("The order is now visible to the kitchen."),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not mark order paid"),
        description: err.message,
        type: "error",
      });
    },
  });

  const refundMutation = useMutation({
    mutationFn: (orderId: string) =>
      adminApi.refundPayment(orderId, {
        note: refundNote.trim(),
        amount: refundAmount.trim() ? Number(refundAmount) : undefined,
        method: refundMethod.trim() || undefined,
        reference: refundReference.trim() || undefined,
      }),
    onSuccess: () => {
      invalidate();
      closeOrder();
      toast({
        title: t("Refund recorded"),
        description: t("The order was cancelled and marked as refunded."),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not record refund"),
        description: err.message,
        type: "error",
      });
    },
  });

  const cashMutation = useMutation({
    mutationFn: (orderId: string) =>
      adminApi.recordCashPayment(orderId, {
        amount: cashAmount.trim() ? Number(cashAmount) : undefined,
        note: cashNote.trim() || undefined,
        reference: cashReference.trim() || undefined,
      }),
    onSuccess: () => {
      invalidate();
      closeOrder();
      toast({
        title: t("Cash payment recorded"),
        description: t("The order is now paid and visible to the kitchen."),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not record cash payment"),
        description: err.message,
        type: "error",
      });
    },
  });

  const isBusy =
    approveMutation.isPending ||
    rejectMutation.isPending ||
    refundMutation.isPending ||
    cashMutation.isPending ||
    devMarkPaidMutation.isPending;

  const showDevActions = process.env.NODE_ENV !== "production";
  const isPaidSelected = selectedOrder?.paymentStatus === "PAID";
  const canApprove = Boolean(
    selectedOrder &&
      selectedOrder.paymentStatus !== "PAID" &&
      selectedOrder.status !== "EXPIRED" &&
      selectedOrder.status !== "CANCELLED" &&
      selectedOrder.status !== "COMPLETED",
  );
  const canReject = Boolean(
    selectedOrder &&
      selectedOrder.paymentStatus !== "PAID" &&
      selectedOrder.paymentStatus !== "REFUNDED" &&
      selectedOrder.status !== "CANCELLED",
  );
  const canRecordCash = Boolean(
    selectedOrder &&
      selectedOrder.status === "AWAITING_PAYMENT" &&
      selectedOrder.paymentStatus !== "PAID" &&
      selectedOrder.paymentStatus !== "REFUNDED",
  );

  const parseRefundAmount = (): number | null => {
    if (!refundAmount.trim()) return null;
    const value = Number(refundAmount);
    if (!Number.isFinite(value) || value <= 0) return null;
    return value;
  };
  const refundAmountValid =
    refundAmount.trim() === "" || parseRefundAmount() !== null;

  const cashAmountNumber = Number(cashAmount);
  const cashAmountValid = Boolean(
    cashAmount.trim() &&
      Number.isFinite(cashAmountNumber) &&
      cashAmountNumber > 0 &&
      selectedOrder &&
      cashAmountNumber + 0.005 >= selectedOrder.total,
  );

  const handleReject = () => {
    if (!selectedOrder || !rejectNote.trim()) return;
    rejectMutation.mutate(selectedOrder.id);
  };

  const handleRefund = () => {
    if (!selectedOrder || !refundNote.trim() || !refundAmountValid) return;
    refundMutation.mutate(selectedOrder.id);
  };

  const handleCash = () => {
    if (!selectedOrder || !cashAmountValid) return;
    cashMutation.mutate(selectedOrder.id);
  };

  const renderOrderRow = (
    order: AdminOrder,
    opts?: { rightAction?: React.ReactNode },
  ) => (
    <div
      key={`${order.id}-${order.paymentStatus}`}
      className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-surface-container/60 transition-colors"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-on-surface">
            #{order.orderNumber}
          </span>
          <PaymentBadge status={order.paymentStatus} />
          <span className="text-[10px] font-semibold text-on-surface-muted">
            {t(ORDER_STATUS_LABELS[order.status] ?? order.status)}
          </span>
        </div>
        <p className="text-[11px] text-on-surface-muted mt-1 truncate">
          {order.customerName}
          {order.customerPhone ? ` · ${order.customerPhone}` : ""} ·{" "}
          {formatDateTime(order.createdAt)}
        </p>
        <p className="text-[11px] text-on-surface-faint mt-0.5 truncate">
          {order.items
            .map((item) => `${item.quantity}× ${item.name}`)
            .join(", ")}
        </p>
        {order.latestAttempt?.reason && (
          <p className="text-[10px] text-amber-700 mt-0.5 truncate">
            {order.latestAttempt.reason}
          </p>
        )}
      </div>

      <div className="text-right shrink-0">
        <p className="text-sm font-black text-on-surface">
          {formatCurrency(order.total)}
        </p>
        {order.paymentReference && (
          <p className="text-[10px] font-mono text-on-surface-faint truncate max-w-28">
            {order.paymentReference}
          </p>
        )}
      </div>

      {opts?.rightAction ?? (
        <Button
          variant="secondary"
          size="sm"
          icon={<Eye className="w-3.5 h-3.5" />}
          onClick={() => openOrder(order)}
        >
          {t("Review")}
        </Button>
      )}
    </div>
  );

  const attempts = selectedOrder
    ? selectedOrder.paymentAttempts?.length
      ? selectedOrder.paymentAttempts
      : selectedOrder.latestAttempt
        ? [selectedOrder.latestAttempt]
        : []
    : [];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-on-surface tracking-tight">
          {t("Payments")}
        </h1>
        <p className="text-xs text-on-surface-muted font-medium mt-1">
          {t(
            "Review submitted transfers and approve them before the kitchen starts preparing.",
          )}
        </p>
      </div>

      {paymentsQuery.isLoading ? (
        <div className="flex items-center justify-center py-24">
          <LoadingSpinner size="lg" label={t("Loading payments…")} />
        </div>
      ) : paymentsQuery.isError ? (
        <ErrorState
          title={t("Failed to load payments")}
          onRetry={() => paymentsQuery.refetch()}
        />
      ) : (
        <>
          {/* Verification queue */}
          <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-outline-variant/40">
              <div>
                <h2 className="text-sm font-bold text-on-surface flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                  {t("Payment Review Queue")}
                </h2>
                <p className="text-[11px] text-on-surface-muted mt-0.5">
                  {t("Submitted payments waiting for verification or manual review")}
                </p>
              </div>
              <span className="text-[11px] font-bold text-on-surface-muted">
                {queue.length}
              </span>
            </div>

            {queue.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="w-7 h-7" />}
                title={t("No payments waiting for review")}
                description={t("New payment submissions will appear here.")}
                className="py-8"
              />
            ) : (
              <div className="divide-y divide-outline-variant/40">
                {queue.map((order) => renderOrderRow(order))}
              </div>
            )}
          </section>

          {/* Awaiting payment */}
          <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-outline-variant/40">
              <div>
                <h2 className="text-sm font-bold text-on-surface flex items-center gap-2">
                  <Clock className="w-4 h-4 text-on-surface-faint" />
                  {t("Awaiting Payment")}
                </h2>
                <p className="text-[11px] text-on-surface-muted mt-0.5">
                  {t(
                    "Orders created but not yet paid — these are never sent to the kitchen.",
                  )}
                </p>
              </div>
              <span className="text-[11px] font-bold text-on-surface-muted">
                {awaiting.length}
              </span>
            </div>

            {awaiting.length === 0 ? (
              <EmptyState
                icon={<Clock className="w-7 h-7" />}
                title={t("No unpaid orders")}
                description={t("Unpaid checkouts will appear here until they expire.")}
                className="py-8"
              />
            ) : (
              <div className="divide-y divide-outline-variant/40">
                {awaiting.map((order) =>
                  renderOrderRow(order, {
                    rightAction: (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {order.status === "AWAITING_PAYMENT" &&
                          order.paymentStatus !== "PAID" &&
                          order.paymentStatus !== "REFUNDED" && (
                            <Button
                              variant="secondary"
                              size="sm"
                              icon={<Banknote className="w-3.5 h-3.5" />}
                              disabled={isBusy}
                              onClick={() => openOrder(order, "cash")}
                            >
                              {t("Cash")}
                            </Button>
                          )}
                        {showDevActions && order.status === "AWAITING_PAYMENT" && (
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={<Zap className="w-3.5 h-3.5" />}
                            loading={
                              devMarkPaidMutation.isPending &&
                              devMarkPaidMutation.variables === order.id
                            }
                            disabled={isBusy}
                            onClick={() => devMarkPaidMutation.mutate(order.id)}
                          >
                            {t("Mark paid (dev)")}
                          </Button>
                        )}
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<Eye className="w-3.5 h-3.5" />}
                          onClick={() => openOrder(order)}
                        >
                          {t("Review")}
                        </Button>
                      </div>
                    ),
                  }),
                )}
              </div>
            )}
          </section>

          {/* Recently paid */}
          <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-outline-variant/40">
              <div>
                <h2 className="text-sm font-bold text-on-surface flex items-center gap-2">
                  <Banknote className="w-4 h-4 text-emerald-600" />
                  {t("Recently Paid")}
                </h2>
                <p className="text-[11px] text-on-surface-muted mt-0.5">
                  {t("Paid orders — record a refund here if money was returned")}
                </p>
              </div>
              <span className="text-[11px] font-bold text-on-surface-muted">
                {recentPaid.length}
              </span>
            </div>

            {paidQuery.isLoading ? (
              <div className="flex items-center justify-center py-10">
                <LoadingSpinner size="sm" label={t("Loading…")} />
              </div>
            ) : recentPaid.length === 0 ? (
              <EmptyState
                icon={<Banknote className="w-7 h-7" />}
                title={t("No paid orders yet")}
                description={t("Approved and verified payments will appear here.")}
                className="py-8"
              />
            ) : (
              <div className="divide-y divide-outline-variant/40">
                {recentPaid.map((order) =>
                  renderOrderRow(order, {
                    rightAction: (
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={<RotateCcw className="w-3.5 h-3.5" />}
                        onClick={() => openOrder(order, "refund")}
                      >
                        {t("Refund")}
                      </Button>
                    ),
                  }),
                )}
              </div>
            )}
          </section>
        </>
      )}

      {/* Review modal */}
      <Modal
        isOpen={Boolean(selectedOrderId)}
        onClose={closeOrder}
        title={
          selectedOrder
            ? `${t("Payment")} · #${selectedOrder.orderNumber}`
            : t("Payment")
        }
        description={selectedOrder ? formatDateTime(selectedOrder.createdAt) : undefined}
        size="xl"
      >
        {!selectedOrder ? (
          <p className="text-sm text-on-surface-muted py-8 text-center">
            {t("This order is no longer in the list. Refresh to see the latest state.")}
          </p>
        ) : (
          <div className="space-y-5">
            {/* Summary */}
            <div className="flex flex-wrap items-center gap-2">
              <PaymentBadge status={selectedOrder.paymentStatus} />
              <span className="text-[11px] font-semibold text-on-surface-muted">
                {t("Order status")}:{" "}
                {t(ORDER_STATUS_LABELS[selectedOrder.status] ?? selectedOrder.status)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-outline-variant/40 bg-surface-container/40 p-3 space-y-1">
                <p className="font-bold text-on-surface">
                  {selectedOrder.customerName}
                </p>
                {selectedOrder.customerPhone && (
                  <p className="text-on-surface-muted">
                    {selectedOrder.customerPhone}
                  </p>
                )}
                {selectedOrder.orderType === "DELIVERY" &&
                  selectedOrder.deliveryAddress?.line1 && (
                    <p className="text-on-surface-muted">
                      {selectedOrder.deliveryAddress.line1}
                    </p>
                  )}
              </div>
              <div className="rounded-xl border border-outline-variant/40 bg-surface-container/40 p-3 space-y-1">
                <p className="text-on-surface-muted">
                  {t("Total")}:{" "}
                  <span className="font-black text-on-surface text-sm">
                    {formatCurrency(selectedOrder.total)}
                  </span>
                </p>
                {selectedOrder.paymentReference && (
                  <p className="text-on-surface-muted">
                    {t("Submitted reference")}:{" "}
                    <span className="font-mono font-semibold text-on-surface">
                      {selectedOrder.paymentReference}
                    </span>
                  </p>
                )}
                {selectedOrder.paymentMethod && (
                  <p className="text-on-surface-muted">
                    {t("Method")}:{" "}
                    <span className="font-semibold text-on-surface">
                      {selectedOrder.paymentMethod}
                    </span>
                  </p>
                )}
                {selectedOrder.paymentAccount && (
                  <p className="text-on-surface-muted">
                    {t("Account")}: {selectedOrder.paymentAccount}
                  </p>
                )}
                {selectedOrder.paidAmount !== undefined && (
                  <p className="text-on-surface-muted">
                    {t("Verified paid amount")}:{" "}
                    <span className="font-semibold text-on-surface">
                      {formatCurrency(selectedOrder.paidAmount)}
                    </span>
                  </p>
                )}
                {selectedOrder.refundedAmount !== undefined && (
                  <>
                    <p className="text-on-surface-muted">
                      {t("Refunded")}:{" "}
                      <span className="font-semibold text-on-surface">
                        {formatCurrency(selectedOrder.refundedAmount)}
                        {selectedOrder.refundMethod
                          ? ` · ${selectedOrder.refundMethod}`
                          : ""}
                      </span>
                    </p>
                    {selectedOrder.refundReference && (
                      <p className="text-on-surface-muted">
                        {t("Refund reference")}:{" "}
                        <span className="font-mono font-semibold text-on-surface">
                          {selectedOrder.refundReference}
                        </span>
                      </p>
                    )}
                    {selectedOrder.refundedAt && (
                      <p className="text-on-surface-faint">
                        {t("Refunded at")}: {formatDateTime(selectedOrder.refundedAt)}
                      </p>
                    )}
                    {selectedOrder.refundNote && (
                      <p className="text-on-surface-muted">
                        {t("Refund note")}: {selectedOrder.refundNote}
                      </p>
                    )}
                  </>
                )}
                {(selectedOrder.expiresAt &&
                  selectedOrder.status === "AWAITING_PAYMENT") ||
                selectedOrder.status === "EXPIRED" ? (
                  <p className="text-on-surface-faint">
                    {selectedOrder.status === "EXPIRED"
                      ? t("This order expired before payment.")
                      : `${t("Expires")}: ${formatDateTime(selectedOrder.expiresAt!)}`}
                  </p>
                ) : null}
              </div>
            </div>

            {/* Items */}
            <div className="rounded-xl border border-outline-variant/40 overflow-hidden">
              <div className="divide-y divide-outline-variant/40">
                {selectedOrder.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-semibold text-on-surface">
                      {item.quantity} × {item.name}
                    </span>
                    <span className="font-bold text-on-surface shrink-0">
                      {formatCurrency(item.subtotal)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Payment attempt evidence */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-on-surface">
                {t("Payment evidence")} ({attempts.length})
              </h3>
              {attempts.length === 0 ? (
                <p className="rounded-xl border border-dashed border-outline-variant/60 p-3.5 text-xs text-on-surface-muted">
                  {t(
                    "No transaction reference has been submitted for this order yet.",
                  )}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {attempts.map((attempt) => (
                    <PaymentEvidenceCard
                      key={attempt.id}
                      attempt={attempt}
                      orderTotal={selectedOrder.total}
                    />
                  ))}
                </div>
              )}
            </div>

            {selectedOrder.reviewNote && (
              <p className="text-xs text-on-surface-muted">
                {t("Previous review note")}: {selectedOrder.reviewNote}
              </p>
            )}

            {selectedOrder.status === "EXPIRED" &&
              selectedOrder.paymentStatus !== "PAID" && (
                <p className="rounded-xl border border-amber-200 bg-amber-50/60 px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-800">
                  {t(
                    "This order expired before it was paid. Approval is blocked for expired orders — reject the payment (or refund manually if money was sent) and ask the customer to place a new order.",
                  )}
                </p>
              )}

            {/* Action buttons */}
            <div className="flex flex-wrap gap-2 pt-3 border-t border-outline-variant/40">
              {canApprove && (
                <Button
                  variant="primary"
                  size="sm"
                  icon={<CheckCircle2 className="w-4 h-4" />}
                  loading={approveMutation.isPending}
                  disabled={isBusy}
                  onClick={() => approveMutation.mutate(selectedOrder.id)}
                >
                  {t("Approve Payment")}
                </Button>
              )}
              {canReject && (
                <Button
                  variant={mode === "reject" ? "danger" : "ghost"}
                  size="sm"
                  icon={<XCircle className="w-4 h-4" />}
                  disabled={isBusy}
                  onClick={() => setMode(mode === "reject" ? null : "reject")}
                >
                  {t("Reject Payment")}
                </Button>
              )}
              {canRecordCash && (
                <Button
                  variant={mode === "cash" ? "primary" : "ghost"}
                  size="sm"
                  icon={<Banknote className="w-4 h-4" />}
                  disabled={isBusy}
                  onClick={() => {
                    if (mode === "cash") {
                      setMode(null);
                    } else {
                      setMode("cash");
                      setCashAmount(String(selectedOrder.total));
                    }
                  }}
                >
                  {t("Record cash payment")}
                </Button>
              )}
              {isPaidSelected && (
                <Button
                  variant={mode === "refund" ? "danger" : "ghost"}
                  size="sm"
                  icon={<RotateCcw className="w-4 h-4" />}
                  disabled={isBusy}
                  onClick={() => {
                    setMode(mode === "refund" ? null : "refund");
                    setRefundAmount(
                      String(selectedOrder.paidAmount ?? selectedOrder.total),
                    );
                    setRefundMethod(selectedOrder.paymentMethod ?? "");
                  }}
                >
                  {t("Refund Payment")}
                </Button>
              )}
            </div>

            {/* Optional approval details */}
            {canApprove && (
              <details className="rounded-xl border border-outline-variant/40 bg-surface-container/30">
                <summary className="cursor-pointer px-3.5 py-2.5 text-[11px] font-bold text-on-surface-muted hover:text-on-surface">
                  {t("Optional approval details (note, reference, account override)")}
                </summary>
                <div className="space-y-2.5 border-t border-outline-variant/40 p-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="approve-reference"
                        className="block text-[11px] font-semibold text-on-surface-muted mb-1"
                      >
                        {t("Reference (optional)")}
                      </label>
                      <input
                        id="approve-reference"
                        type="text"
                        value={approveReference}
                        onChange={(e) => setApproveReference(e.target.value)}
                        placeholder={
                          selectedOrder.paymentReference ||
                          t("Transaction reference")
                        }
                        className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="approve-account"
                        className="block text-[11px] font-semibold text-on-surface-muted mb-1"
                      >
                        {t("Receiving account (optional)")}
                      </label>
                      <input
                        id="approve-account"
                        type="text"
                        value={approveAccount}
                        onChange={(e) => setApproveAccount(e.target.value)}
                        placeholder={
                          selectedOrder.paymentAccount ||
                          t("e.g. CBE · 1000…")
                        }
                        className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="approve-note"
                      className="block text-[11px] font-semibold text-on-surface-muted mb-1"
                    >
                      {t("Note (optional)")}
                    </label>
                    <textarea
                      id="approve-note"
                      rows={2}
                      value={approveNote}
                      onChange={(e) => setApproveNote(e.target.value)}
                      placeholder={t("e.g. Matched on bank statement")}
                      className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>
              </details>
            )}

            {/* Reject form */}
            {mode === "reject" && canReject && (
              <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3.5 space-y-3">
                <p className="text-xs font-bold text-on-surface">
                  {t("Reject this payment")}
                </p>
                <div>
                  <label
                    htmlFor="reject-note"
                    className="block text-[11px] font-semibold text-on-surface-muted mb-1"
                  >
                    {t("Reason (required)")}
                  </label>
                  <textarea
                    id="reject-note"
                    rows={2}
                    value={rejectNote}
                    onChange={(e) => setRejectNote(e.target.value)}
                    placeholder={t("e.g. Transaction reference not found")}
                    className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => setMode(null)}
                  >
                    {t("Cancel")}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    loading={rejectMutation.isPending}
                    disabled={isBusy || !rejectNote.trim()}
                    onClick={handleReject}
                  >
                    {t("Confirm Rejection")}
                  </Button>
                </div>
              </div>
            )}

            {/* Cash payment form */}
            {mode === "cash" && canRecordCash && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-3">
                <p className="text-xs font-bold text-on-surface">
                  {t("Record a cash payment")}
                </p>
                <p className="text-[11px] leading-relaxed text-on-surface-muted">
                  {t(
                    "Cash is not a customer-facing option. Record it here as an audited exception — the order will be marked paid and sent to the kitchen.",
                  )}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="cash-amount"
                      className="block text-[11px] font-semibold text-on-surface-muted mb-1"
                    >
                      {t("Amount received (ETB)")}
                    </label>
                    <input
                      id="cash-amount"
                      type="number"
                      min={selectedOrder.total}
                      step="0.01"
                      value={cashAmount}
                      onChange={(e) => setCashAmount(e.target.value)}
                      placeholder={String(selectedOrder.total)}
                      className={`w-full rounded-lg border bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:outline-none ${
                        cashAmountValid
                          ? "border-outline-variant/60 focus:border-primary"
                          : "border-rose-400 focus:border-rose-500"
                      }`}
                    />
                    <p className="mt-1 text-[10px] text-on-surface-faint">
                      {t("Order total")}: {formatCurrency(selectedOrder.total)}
                      {cashAmount.trim() &&
                        !Number.isNaN(cashAmountNumber) &&
                        cashAmountNumber + 0.005 < selectedOrder.total && (
                          <span className="ml-1 font-semibold text-rose-600">
                            — {t("cannot be less than the total")}
                          </span>
                        )}
                    </p>
                  </div>
                  <div>
                    <label
                      htmlFor="cash-reference"
                      className="block text-[11px] font-semibold text-on-surface-muted mb-1"
                    >
                      {t("Reference (optional)")}
                    </label>
                    <input
                      id="cash-reference"
                      type="text"
                      value={cashReference}
                      onChange={(e) => setCashReference(e.target.value)}
                      placeholder={t("e.g. Receipt no. or counter note")}
                      className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="cash-note"
                    className="block text-[11px] font-semibold text-on-surface-muted mb-1"
                  >
                    {t("Note (optional)")}
                  </label>
                  <textarea
                    id="cash-note"
                    rows={2}
                    value={cashNote}
                    onChange={(e) => setCashNote(e.target.value)}
                    placeholder={t("e.g. Paid at the counter before pickup")}
                    className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => setMode(null)}
                  >
                    {t("Cancel")}
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    loading={cashMutation.isPending}
                    disabled={isBusy || !cashAmountValid}
                    onClick={handleCash}
                  >
                    {t("Confirm cash payment")}
                  </Button>
                </div>
              </div>
            )}

            {/* Refund form */}
            {mode === "refund" && isPaidSelected && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-3">
                <p className="text-xs font-bold text-on-surface">
                  {t("Record a refund")}
                </p>
                <p className="text-[11px] leading-relaxed text-on-surface-muted">
                  {t(
                    "Money is returned manually outside the app. Record the refund details here for the audit trail — the order will be cancelled.",
                  )}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label
                      htmlFor="refund-amount"
                      className="block text-[11px] font-semibold text-on-surface-muted mb-1"
                    >
                      {t("Amount (ETB)")}
                    </label>
                    <input
                      id="refund-amount"
                      type="number"
                      min="0.01"
                      step="0.01"
                      max={selectedOrder.paidAmount ?? selectedOrder.total}
                      value={refundAmount}
                      onChange={(e) => setRefundAmount(e.target.value)}
                      placeholder={String(
                        selectedOrder.paidAmount ?? selectedOrder.total,
                      )}
                      className={`w-full rounded-lg border bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:outline-none ${
                        refundAmountValid
                          ? "border-outline-variant/60 focus:border-primary"
                          : "border-rose-400 focus:border-rose-500"
                      }`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="refund-method"
                      className="block text-[11px] font-semibold text-on-surface-muted mb-1"
                    >
                      {t("Method")}
                    </label>
                    <input
                      id="refund-method"
                      type="text"
                      value={refundMethod}
                      onChange={(e) => setRefundMethod(e.target.value)}
                      placeholder={t("e.g. TELEBIRR, CBE, CASH")}
                      className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="refund-reference"
                      className="block text-[11px] font-semibold text-on-surface-muted mb-1"
                    >
                      {t("Reference")}
                    </label>
                    <input
                      id="refund-reference"
                      type="text"
                      value={refundReference}
                      onChange={(e) => setRefundReference(e.target.value)}
                      placeholder={t("e.g. refund transaction no.")}
                      className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="refund-note"
                    className="block text-[11px] font-semibold text-on-surface-muted mb-1"
                  >
                    {t("Refund note (required)")}
                  </label>
                  <textarea
                    id="refund-note"
                    rows={2}
                    value={refundNote}
                    onChange={(e) => setRefundNote(e.target.value)}
                    placeholder={t("e.g. Refunded in cash at the counter")}
                    className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => setMode(null)}
                  >
                    {t("Cancel")}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    loading={refundMutation.isPending}
                    disabled={
                      isBusy || !refundNote.trim() || !refundAmountValid
                    }
                    onClick={handleRefund}
                  >
                    {t("Confirm Refund")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
