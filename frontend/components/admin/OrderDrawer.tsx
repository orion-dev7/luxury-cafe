"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Banknote,
  Clock,
  MapPin,
  Phone,
  Receipt,
  RefreshCw,
  RotateCcw,
  XCircle,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi } from "@/lib/api/admin";
import { adminErrorMessage } from "@/lib/adminErrors";
import type { AdminOrder, OrderStatus } from "@/types";
import { formatCurrency, formatDateTime } from "@/lib/format";
import Sheet from "@/components/shared/Sheet";
import Button from "@/components/shared/Button";
import StatusBadge from "@/components/shared/StatusBadge";
import { Skeleton, SkeletonText } from "@/components/shared/Skeleton";
import ErrorState from "@/components/shared/ErrorState";
import { useToast } from "@/components/shared/Toast";
import OrderAge from "@/components/admin/OrderAge";
import { PaymentEvidenceCard } from "@/components/admin/PaymentEvidenceCard";
import {
  CashPaymentForm,
  RefundPaymentForm,
  ReopenOrderForm,
  type CashPaymentSubmission,
  type RefundPaymentSubmission,
  type ReopenOrderSubmission,
} from "@/components/admin/PaymentActionForms";
import {
  canReopenExpiredOrder,
  isLatePaymentRefundable,
} from "@/lib/paymentActions";
import { nextOrderActions } from "@/lib/orderTransitions";
import {
  cancelRequestStatusOf,
  isCancelRequestPending,
} from "@/lib/cancelRequest";
import { isPaymentRejected } from "@/lib/paymentReview";
import { itemDisplayName, itemOptionSummary } from "@/lib/orderDisplay";
import {
  ORDER_STATUS_META,
  ORDER_TYPE_LABELS,
  PAYMENT_STATUS_META,
  labelOf,
  statusMetaOf,
} from "@/lib/labels";

interface OrderDrawerProps {
  orderId: string | null;
  onClose: () => void;
  initialOrder?: AdminOrder | null;
}

function DrawerSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Skeleton radius="full" height={24} width={92} />
        <Skeleton radius="full" height={24} width={110} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Skeleton radius="lg" height={88} />
        <Skeleton radius="lg" height={88} />
      </div>
      <div className="rounded-xl border border-outline-variant/50 p-4">
        <SkeletonText lines={4} />
      </div>
      <Skeleton radius="lg" height={160} />
    </div>
  );
}

function OrderDrawerContent({
  order,
}: {
  order: AdminOrder;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const { branches } = useBranch();
  const queryClient = useQueryClient();

  const [showCancel, setShowCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelDecisionNote, setCancelDecisionNote] = useState("");
  const [showRefund, setShowRefund] = useState(false);
  const [showCash, setShowCash] = useState(false);
  const [showReopen, setShowReopen] = useState(false);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["adminOrders"] });
    queryClient.invalidateQueries({ queryKey: ["adminOrder", order.id] });
    queryClient.invalidateQueries({ queryKey: ["adminPayments"] });
    queryClient.invalidateQueries({ queryKey: ["adminDashboard"] });
    queryClient.invalidateQueries({ queryKey: ["adminReports"] });
  };

  const statusMutation = useMutation({
    mutationFn: ({ status }: { status: OrderStatus }) =>
      adminApi.updateOrderStatus(order.id, { status }),
    onSuccess: (_result, vars) => {
      invalidate();
      toast({
        title: t("Order updated", "ትዕዛዝ ተሻሽሏል", "Ajajni haaromfameera"),
        description: `${t("Status changed to", "ሁኔታ ተቀይሯል ወደ", "Haalli jijjiirame gara")} ${t(...statusMetaOf(ORDER_STATUS_META, vars.status).label)}.`,
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not update order", "ትዕዛዙን ማዘመን አልተቻለም", "Ajaja haaromsuu hin dandeenye"),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (reason?: string) => adminApi.cancelOrder(order.id, reason),
    onSuccess: () => {
      invalidate();
      setShowCancel(false);
      setCancelReason("");
      toast({
        title: t("Order cancelled", "ትዕዛዝ ተሰርዟል", "Ajajni haqameera"),
        description: t(
          "The customer will see this order as cancelled.",
          "ደንበኛው ይህን ትዕዛዝ እንደተሰረዘ ያያል።",
          "Maamilli ajaja kana akka haqameetti ni ilaata.",
        ),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not cancel order", "ትዕዛዙን መሰርዝ አልተቻለም", "Ajaja haquu hin dandeenye"),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const approveCancelMutation = useMutation({
    mutationFn: (note?: string) =>
      adminApi.approveCancelRequest(order.id, note),
    onSuccess: () => {
      invalidate();
      setCancelDecisionNote("");
      toast({
        title: t(
          "Cancellation approved",
          "ስረዛው ተፈቅዷል",
          "Haquun hayyamameera",
        ),
        description:
          order.paymentStatus === "PAID"
            ? t(
                "The order was cancelled. Record the refund next.",
                "ትዕዛዙ ተሰርዟል። ቀጥሎ መመላሹን ይመዝግቡ።",
                "Ajajni haqameera. Itti aansee deebisuu galmeessi.",
              )
            : t(
                "The order was cancelled and the customer will see it on tracking.",
                "ትዕዛዙ ተሰርዟል እና ደንበኛው በክትትል ገጹ ላይ ያየዋል።",
                "Ajajni haqameera, maamillis fuula hordoffii irratti ni argata.",
              ),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t(
          "Could not approve cancellation",
          "ስረዛውን ማፅደቅ አልተቻለም",
          "Haquu hayyamuu hin dandeenye",
        ),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const declineCancelMutation = useMutation({
    mutationFn: (note?: string) =>
      adminApi.declineCancelRequest(order.id, note),
    onSuccess: () => {
      invalidate();
      setCancelDecisionNote("");
      toast({
        title: t(
          "Cancellation declined",
          "ስረዛው አልተፈቀደም",
          "Haquun hin hayyamamne",
        ),
        description: t(
          "The customer will see your message on tracking.",
          "ደንበኛው መልእክትዎን በክትትል ገጹ ላይ ያየዋል።",
          "Maamilli ergaa keessan fuula hordoffii irratti ni argata.",
        ),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t(
          "Could not decline cancellation",
          "ስረዛውን መከልከል አልተቻለም",
          "Haquu diduu hin dandeenye",
        ),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const reopenMutation = useMutation({
    mutationFn: (data: ReopenOrderSubmission) =>
      adminApi.reopenExpiredOrder(order.id, data.note),
    onSuccess: () => {
      invalidate();
      setShowReopen(false);
      toast({
        title: t(
          "Expired order reopened",
          "ጊዜው ያለፈበት ትዕዛዝ እንደገና ተከፍቷል",
          "Ajajni yeroon darbe irra deebi'amee banameera",
        ),
        description: t(
          "The order is back in Awaiting payment with a fresh payment window. Open payment review to approve the late payment or record a full refund.",
          "ትዕዛዙ አዲስ የክፍያ ጊዜ ይዞ ወደ ክፍያ በመጠበቅ ላይ ተመልሷል። የዘገየውን ክፍያ ለማጽደቅ ወይም ሙሉ መመላሽ ለመመዝገብ የክፍያ ግምገማን ክፈት።",
          "Ajajni kun yeroo kaffaltii haaraa waliin gara Kaffaltii Eegaa Jiraatti deebi'eera. Kaffaltii barfame mirkaneessuuf ykn deebisuu guutuu galmeessuuf gamaggama kaffaltii bani.",
        ),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t(
          "Could not reopen order",
          "ትዕዛዙን እንደገና መክፈት አልተቻለም",
          "Ajaja irra deebi'ii banuu hin dandeenye",
        ),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const refundMutation = useMutation({
    mutationFn: (data: RefundPaymentSubmission) =>
      adminApi.refundPayment(order.id, data),
    onSuccess: () => {
      invalidate();
      setShowRefund(false);
      toast({
        title: t("Refund recorded", "መመላሽ ተመዝግቧል", "Deebisuun galmeeffameera"),
        description: t(
          "The order was cancelled and marked as refunded.",
          "ትዕዛዙ ተሰርዟል እና ተመላሽ ሆኗል ተብሎ ተምልክቷል።",
          "Ajajni haqameera fi akka deebi'etti mallattoo godhameera.",
        ),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not record refund", "መመላሽን መመዝገብ አልተቻለም", "Deebisuu galmeessuu hin dandeenye"),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const cashMutation = useMutation({
    mutationFn: (data: CashPaymentSubmission) =>
      adminApi.recordCashPayment(order.id, data),
    onSuccess: () => {
      invalidate();
      setShowCash(false);
      toast({
        title: t(
          "Cash payment recorded",
          "የጥሬ ገንዘብ ክፍያ ተመዝግቧል",
          "Kaffaltiin maallaqa harkaa galmeeffameera",
        ),
        description: t(
          "The order is now paid and visible to the kitchen.",
          "ትዕዛዙ አሁን ተከፍሏል እና ለኩሽና ይታያል።",
          "Ajajni amma kaffalameera fi kushinaadhaaf mul'ata.",
        ),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t(
          "Could not record cash payment",
          "የጥሬ ገንዘብ ክፍያ መመዝገብ አልተቻለም",
          "Kaffaltii maallaqa harkaa galmeessuu hin dandeenye",
        ),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const isBusy =
    statusMutation.isPending ||
    cancelMutation.isPending ||
    approveCancelMutation.isPending ||
    declineCancelMutation.isPending ||
    reopenMutation.isPending ||
    refundMutation.isPending ||
    cashMutation.isPending;
  const cancelStatus = cancelRequestStatusOf(order);

  const actions = nextOrderActions(order);
  const canCancel =
    !["CANCELLED", "COMPLETED", "EXPIRED"].includes(order.status) &&
    order.paymentStatus !== "REFUNDED";
  const cancelRequestReason = order.cancelRequestNote
    ? `Customer requested cancellation: ${order.cancelRequestNote}`.slice(0, 300)
    : "Customer requested cancellation";
  const canRefundPaid = order.paymentStatus === "PAID";
  const lateRefundable = isLatePaymentRefundable(order);
  const canRefund = canRefundPaid || lateRefundable;
  const canReopen = canReopenExpiredOrder(order);
  const canRecordCash =
    order.status === "AWAITING_PAYMENT" &&
    order.paymentStatus !== "PAID" &&
    order.paymentStatus !== "REFUNDED";
  const canReviewPayment =
    (order.paymentStatus !== "PAID" &&
      order.paymentStatus !== "UNPAID") ||
    order.status === "EXPIRED";
  const paymentRejected = isPaymentRejected(order);

  const paymentAttempts =
    order.paymentAttempts && order.paymentAttempts.length > 0
      ? order.paymentAttempts
      : order.latestAttempt
        ? [order.latestAttempt]
        : [];

  const branch = branches.find((b) => b.id === order.branchId);
  const branchLabel = branch
    ? t(branch.name, branch.nameAm || branch.name, branch.nameOm || branch.name)
    : "";

  return (
    <div className="space-y-5">
      {/* Status summary */}
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge
          tone={statusMetaOf(ORDER_STATUS_META, order.status).tone}
          size="md"
        >
          {t(...statusMetaOf(ORDER_STATUS_META, order.status).label)}
        </StatusBadge>
        <StatusBadge
          tone={
            paymentRejected
              ? "danger"
              : statusMetaOf(PAYMENT_STATUS_META, order.paymentStatus).tone
          }
          size="md"
        >
          {t("Payment", "ክፍያ", "Kaffaltii")}:{" "}
          {paymentRejected
            ? t("Rejected", "ተቀባይነት አላገኘም", "Kufeera")
            : t(...statusMetaOf(PAYMENT_STATUS_META, order.paymentStatus).label)}
        </StatusBadge>
        <span className="text-[11px] font-semibold text-on-surface-muted">
          {t(...labelOf(ORDER_TYPE_LABELS, order.orderType))}
        </span>
        {branchLabel && (
          <span className="text-[11px] font-medium text-on-surface-faint">
            · {branchLabel}
          </span>
        )}
      </div>
      <div>
        <OrderAge order={order} />
      </div>

      {canReviewPayment && (
        <Link
          href={`/admin/payments?order=${order.id}`}
          className="flex items-center gap-2.5 rounded-xl border border-warning/30 bg-warning-container/40 px-3.5 py-2.5 text-xs font-semibold text-on-surface transition-colors hover:border-warning/50"
        >
          <Receipt className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            {paymentRejected
              ? t(
                  "Payment rejected — open payment review",
                  "ክፍያ ተቀባይነት አላገኘም — የክፍያ ግምገማን ክፈት",
                  "Kaffaltiin kufeera — gamaggama kaffaltii bani",
                )
              : order.paymentStatus === "NEEDS_PROOF"
                ? t(
                    "Waiting for a new payment proof — open payment review",
                    "አዲስ የክፍያ ማስረጃ በመጠበቅ ላይ — የክፍያ ግምገማን ክፈት",
                    "Ragaa kaffaltii haaraa eegaa jira — gamaggama kaffaltii bani",
                  )
                : t(
                    "Open payment review",
                    "የክፍያ ግምገማን ክፈት",
                    "Gamaggama kaffaltii bani",
                  )}
          </span>
          <span className="text-primary">
            {t("Review", "ግምገማ", "Gamaggama")}
          </span>
        </Link>
      )}

      {/* Next status actions */}
      {actions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {actions.map((action) => (
            <Button
              key={action.status}
              variant={action.primary ? "primary" : "secondary"}
              size="sm" className="min-h-11"
              loading={
                statusMutation.isPending &&
                statusMutation.variables?.status === action.status
              }
              disabled={isBusy}
              onClick={() => statusMutation.mutate({ status: action.status })}
            >
              {t(...action.label)}
            </Button>
          ))}
        </div>
      )}

      {/* Customer / delivery */}
      <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
        <div className="space-y-1 rounded-xl border border-outline-variant/40 bg-surface-container/40 p-3">
          <p className="font-bold text-on-surface">{order.customerName}</p>
          {order.customerPhone && (
            <p className="flex items-center gap-1.5 text-on-surface-muted">
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
              {order.customerPhone}
            </p>
          )}
          {order.tableNumber ? (
            <p className="text-on-surface-muted">
              {t("Table", "ጠረጴዛ", "Minii")} {order.tableNumber}
            </p>
          ) : null}
        </div>

        <div className="space-y-1 rounded-xl border border-outline-variant/40 bg-surface-container/40 p-3">
          {order.orderType === "DELIVERY" ? (
            <>
              <p className="flex items-center gap-1.5 font-bold text-on-surface">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {order.deliveryZoneName || t("Delivery", "ማድረስ", "Geessuu")}
              </p>
              <p className="leading-relaxed text-on-surface-muted">
                {order.deliveryAddress?.line1}
                {order.deliveryAddress?.landmark
                  ? ` — ${order.deliveryAddress.landmark}`
                  : ""}
              </p>
              {order.deliveryAddress?.phone && (
                <p className="text-on-surface-muted">
                  {order.deliveryAddress.phone}
                </p>
              )}
            </>
          ) : (
            <p className="text-on-surface-muted">
              {order.orderType === "PICKUP"
                ? t("Customer will pick up at the counter.", "ደንበኛው ከቆጣሪው ይወስዳል።", "Maamilli kawaa irraa fudhata.")
                : t("Served at the table.", "በጠረጴዛው ላይ ይቀርባል።", "Minjaa irratti dhiyaata.")}
            </p>
          )}
        </div>
      </div>

      {order.notes && (
        <div className="rounded-xl border border-outline-variant/40 bg-surface-container/40 p-3 text-xs">
          <p className="mb-1 font-bold text-on-surface">
            {t("Order notes", "የትዕዛዝ ማስታወሻ", "Yaada Ajajaa")}
          </p>
          <p className="text-on-surface-muted">{order.notes}</p>
        </div>
      )}

      {isCancelRequestPending(order) &&
        order.status !== "CANCELLED" &&
        order.status !== "COMPLETED" && (
          <div
            role="status"
            className="space-y-2.5 rounded-xl border border-warning/35 bg-warning-container/60 p-3.5 text-xs"
          >
            <p className="flex items-center gap-1.5 font-bold text-on-warning-container">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {t(
                "Customer requested cancellation",
                "ደንበኛው ስረዛ ጠይቋል",
                "Maamilli haquu gaafateera",
              )}
            </p>
            {order.cancelRequestNote && (
              <p className="text-on-surface">
                {t("Customer note", "የደንበኛ ማስታወሻ", "Yaadannoo maamilaa")}:{" "}
                {order.cancelRequestNote}
              </p>
            )}
            {order.cancelRequestedAt && (
              <p className="text-[11px] text-on-surface-muted">
                {t("Requested at", "የተጠየቀበት", "Yeroo gaafatame")}:{" "}
                {formatDateTime(order.cancelRequestedAt)}
              </p>
            )}
            <div>
              <label
                htmlFor="drawer-cancel-decision-note"
                className="mb-1 block text-[11px] font-bold text-on-surface"
              >
                {t(
                  "Message to customer (optional)",
                  "ለደንበኛው መልእክት (አማራጭ)",
                  "Ergaa maamilaaf (filannoo)",
                )}
              </label>
              <textarea
                id="drawer-cancel-decision-note"
                rows={2}
                maxLength={300}
                value={cancelDecisionNote}
                onChange={(event) => setCancelDecisionNote(event.target.value)}
                placeholder={t(
                  "e.g. Payment already verified; refund will follow",
                  "ለምሳሌ ክፍያው ተረጋግጧል፤ ተመላሹ ይከተላል",
                  "fkn Kaffaltiin mirkaneeffameera; deebisuun ni hordofa",
                )}
                className="min-h-11 w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
              />
              <p className="mt-1 text-[10px] text-on-surface-muted">
                {t(
                  "The customer sees this note on their tracking page.",
                  "ደንበኛው ይህን ማስታወሻ በክትትል ገጹ ላይ ያያል።",
                  "Maamilli yaadannoo kana fuula hordoffii isaa irratti ni argata.",
                )}
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                className="min-h-11"
                disabled={isBusy}
                loading={declineCancelMutation.isPending}
                onClick={() =>
                  declineCancelMutation.mutate(
                    cancelDecisionNote.trim() || undefined,
                  )
                }
              >
                {t("Decline request", "ጥያቄውን አትቀበል", "Gaaffii didi")}
              </Button>
              <Button
                variant="danger"
                size="sm"
                className="min-h-11"
                disabled={isBusy}
                loading={approveCancelMutation.isPending}
                onClick={() =>
                  approveCancelMutation.mutate(
                    cancelDecisionNote.trim() || undefined,
                  )
                }
              >
                {t("Approve cancellation", "ስረዛውን ፍቀድ", "Haquu hayyami")}
              </Button>
            </div>
          </div>
        )}

      {cancelStatus &&
        cancelStatus !== "PENDING" &&
        cancelStatus !== "APPROVED" &&
        order.status !== "CANCELLED" && (
          <div
            role="status"
            className="space-y-1 rounded-xl border border-outline-variant/50 bg-surface-container/50 p-3.5 text-xs"
          >
            <p className="font-bold text-on-surface">
              {cancelStatus === "DECLINED"
                ? t(
                    "Cancellation request declined",
                    "የስረዛ ጥያቄ አልተፈቀደም",
                    "Gaaffiin haquu hin hayyamamne",
                  )
                : t(
                    "Cancellation request withdrawn",
                    "የስረዛ ጥያቄ ተመልሷል",
                    "Gaaffiin haquu deebi'eera",
                  )}
            </p>
            {order.cancelRequestNote && (
              <p className="text-on-surface-muted">
                {t("Customer note", "የደንበኛ ማስታወሻ", "Yaadannoo maamilaa")}:{" "}
                {order.cancelRequestNote}
              </p>
            )}
            {order.cancelRequestDecisionNote && (
              <p className="text-on-surface">
                {t("Message to customer", "ለደንበኛው መልእክት", "Ergaa maamilaaf")}:{" "}
                {order.cancelRequestDecisionNote}
              </p>
            )}
            {order.cancelRequestResolvedAt && (
              <p className="text-[11px] text-on-surface-muted">
                {t("Resolved at", "የተወሰነበት", "Yeroo murtaa'e")}:{" "}
                {formatDateTime(order.cancelRequestResolvedAt)}
              </p>
            )}
          </div>
        )}

      {/* Items */}
      <div>
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-on-surface-faint">
          {t("Items", "እቃዎች", "Meeshaalee")}
        </h3>
        <div className="overflow-hidden rounded-xl border border-outline-variant/40">
          <div className="divide-y divide-outline-variant/40">
            {order.items.map((item) => {
              const opts = itemOptionSummary(item, t);
              return (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-on-surface">
                      {item.quantity} × {itemDisplayName(item, t)}
                    </p>
                    {opts && (
                      <p className="mt-0.5 text-[11px] text-on-surface-muted">
                        {opts}
                      </p>
                    )}
                    {item.notes && (
                      <p className="mt-0.5 text-on-surface-faint">{item.notes}</p>
                    )}
                  </div>
                  <span className="shrink-0 font-bold tabular-nums text-on-surface">
                    {formatCurrency(item.subtotal)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <dl className="mt-3 space-y-1 px-1 text-xs">
          <div className="flex justify-between">
            <dt className="text-on-surface-muted">
              {t("Subtotal", "ድምር", "Ida'ama")}
            </dt>
            <dd className="font-semibold tabular-nums text-on-surface">
              {formatCurrency(order.subtotal)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-on-surface-muted">
              {t("VAT (included)", "ቫት (ተካቷል)", "VAT (dabalameera)")}
            </dt>
            <dd className="font-semibold tabular-nums text-on-surface">
              {formatCurrency(order.vat)}
            </dd>
          </div>
          {order.deliveryFee > 0 && (
            <div className="flex justify-between">
              <dt className="text-on-surface-muted">
                {t("Delivery fee", "የማድረሻ ክፍያ", "Kaffaltii Geessuu")}
              </dt>
              <dd className="font-semibold tabular-nums text-on-surface">
                {formatCurrency(order.deliveryFee)}
              </dd>
            </div>
          )}
          <div className="flex justify-between border-t border-outline-variant/40 pt-2 text-sm">
            <dt className="font-bold text-on-surface">
              {t("Total", "ጠቅላላ", "Waliigala")}
            </dt>
            <dd className="font-black tabular-nums text-on-surface">
              {formatCurrency(order.total)}
            </dd>
          </div>
        </dl>
      </div>

      {/* Payment details */}
      {(order.paymentReference ||
        order.paymentMethod ||
        order.paymentAccount ||
        order.paidAmount !== undefined ||
        order.reviewNote ||
        order.refundedAmount !== undefined ||
        order.refundNote ||
        order.cancelReason ||
        order.paidAt ||
        order.reviewedAt ||
        order.reviewedByName) && (
        <div className="space-y-1 rounded-xl border border-outline-variant/40 bg-surface-container/40 p-3 text-xs">
          <p className="font-bold text-on-surface">
            {t("Payment details", "የክፍያ ዝርዝሮች", "Bal'ina kaffaltii")}
          </p>
          {order.paymentReference && (
            <p className="text-on-surface-muted">
              {t("Reference", "ማጣቀሻ", "Wabii")}:{" "}
              <span className="font-mono font-semibold text-on-surface">
                {order.paymentReference}
              </span>
            </p>
          )}
          {(order.paymentMethod || order.paymentAccount) && (
            <p className="text-on-surface-muted">
              {t("Method", "ዘዴ", "Mala")}:{" "}
              <span className="font-semibold text-on-surface">
                {[order.paymentMethod, order.paymentAccount]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </p>
          )}
          {order.paidAmount !== undefined && (
            <p className="text-on-surface-muted">
              {t("Paid amount", "የተከፈለ መጠን", "Hangii kaffalame")}:{" "}
              <span className="font-semibold tabular-nums text-on-surface">
                {formatCurrency(order.paidAmount)}
              </span>
            </p>
          )}
          {order.paidAt && (
            <p className="text-on-surface-faint">
              {t("Paid at", "የተከፈለበት", "Yeroo kaffalame")}:{" "}
              {formatDateTime(order.paidAt)}
            </p>
          )}
          {order.reviewNote && (
            <p className="text-on-surface-muted">
              {t("Review note", "የግምገማ ማስታወሻ", "Yaadannoo gamaggamaa")}:{" "}
              {order.reviewNote}
            </p>
          )}
          {(order.reviewedAt || order.reviewedByName) && (
            <p className="text-on-surface-faint">
              {t("Reviewed", "ተገምግሟል", "Gamaggameera")}
              {order.reviewedByName ? ` · ${order.reviewedByName}` : ""}
              {order.reviewedAt ? ` · ${formatDateTime(order.reviewedAt)}` : ""}
            </p>
          )}
          {order.status === "EXPIRED" && order.expiresAt && (
            <p className="text-on-surface-faint">
              {t("Expired before payment", "ከክፍያ በፊት ጊዜው አልፏል", "Osoo hin kaffalamne yeroon darbeera")}:{" "}
              {formatDateTime(order.expiresAt)}
            </p>
          )}
          {order.status === "AWAITING_PAYMENT" && order.expiresAt && (
            <p className="text-on-surface-faint">
              {t("Expires", "ያበቃል", "Yeroon xumurama")}:{" "}
              {formatDateTime(order.expiresAt)}
            </p>
          )}
          {order.cancelReason && (
            <p className="font-medium text-danger">
              {t("Cancellation reason", "የስረዛ ምክንያት", "Sababa Haquu")}:{" "}
              {order.cancelReason}
            </p>
          )}
          {order.cancelRequestDecisionNote && (
            <p className="text-on-surface-muted">
              {t("Message to customer", "ለደንበኛው መልእክት", "Ergaa maamilaaf")}:{" "}
              {order.cancelRequestDecisionNote}
            </p>
          )}
          {order.refundedAmount !== undefined && (
            <div className="mt-1.5 space-y-1 border-t border-outline-variant/40 pt-1.5">
              <p className="font-bold text-danger tabular-nums">
                {t("Refund", "መመላሽ", "Deebisuu")}:{" "}
                {formatCurrency(order.refundedAmount)}
                {order.refundMethod ? ` · ${order.refundMethod}` : ""}
              </p>
              {order.refundReference && (
                <p className="text-on-surface-muted">
                  {t("Refund reference", "የመመላሽ ማጣቀሻ", "Wabii deebisuu")}:{" "}
                  <span className="font-mono font-semibold text-on-surface">
                    {order.refundReference}
                  </span>
                </p>
              )}
              {order.refundNote && (
                <p className="text-on-surface-muted">
                  {t("Refund note", "የመመላሽ ማስታወሻ", "Yaadannoo deebisuu")}:{" "}
                  {order.refundNote}
                </p>
              )}
              {order.refundedAt && (
                <p className="text-on-surface-faint">
                  {t("Refunded at", "የተመለሰበት", "Yeroo deebi'e")}:{" "}
                  {formatDateTime(order.refundedAt)}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Payment evidence */}
      {paymentAttempts.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-on-surface-faint">
            {t("Payment evidence", "የክፍያ ማስረጃ", "Ragaa kaffaltii")}
          </h3>
          <div className="space-y-2.5">
            {paymentAttempts.map((attempt) => (
              <PaymentEvidenceCard
                key={attempt.id}
                attempt={attempt}
                orderTotal={order.total}
              />
            ))}
          </div>
        </div>
      )}

      {/* Timeline */}
      {order.statusHistory && order.statusHistory.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-on-surface-faint">
            {t("Status history", "የሁኔታ ታሪክ", "Seenaa haalaa")}
          </h3>
          <ol className="space-y-2.5">
            {order.statusHistory.map((event, index) => (
              <li
                key={`${event.status}-${event.at}-${index}`}
                className="flex items-start gap-2.5 text-xs"
              >
                <Clock
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-on-surface-faint"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="font-semibold text-on-surface">
                    {t(...statusMetaOf(ORDER_STATUS_META, event.status).label)}
                    <span className="ml-2 font-normal text-on-surface-faint">
                      {formatDateTime(event.at)}
                    </span>
                  </p>
                  {event.note && (
                    <p className="text-on-surface-muted">{event.note}</p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Forms */}
      {showCash && canRecordCash && (
        <CashPaymentForm
          order={order}
          busy={isBusy}
          pending={cashMutation.isPending}
          onCancel={() => setShowCash(false)}
          onSubmit={(input) => cashMutation.mutate(input)}
        />
      )}

      {showCancel && canCancel && (
        <div className="space-y-2.5 rounded-xl border border-danger/25 bg-danger-container/30 p-3.5">
          <label
            htmlFor="drawer-cancel-reason"
            className="block text-xs font-bold text-on-surface"
          >
            {t("Reason for cancelling", "የመሰረዝ ምክንያት", "Sababa haquu")}
          </label>
          <textarea
            id="drawer-cancel-reason"
            rows={2}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder={t("e.g. Customer requested cancellation", "ለምሳሌ ደንበኛው ስረዛ ጠይቋል", "fkn maamilli haquu gaafateera")}
            className="min-h-11 w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm" className="min-h-11"
              disabled={cancelMutation.isPending}
              onClick={() => {
                setShowCancel(false);
                setCancelReason("");
              }}
            >
              {t("Keep order", "ትዕዛዙን አቆይ", "Ajaja tursi")}
            </Button>
            <Button
              variant="danger"
              size="sm" className="min-h-11"
              loading={cancelMutation.isPending}
              disabled={isBusy}
              onClick={() =>
                cancelMutation.mutate(cancelReason.trim() || undefined)
              }
            >
              {t("Confirm cancel", "ስረዛውን አረጋግጥ", "Haquu mirkaneessi")}
            </Button>
          </div>
        </div>
      )}

      {showReopen && canReopen && (
        <ReopenOrderForm
          order={order}
          busy={isBusy}
          pending={reopenMutation.isPending}
          onCancel={() => setShowReopen(false)}
          onSubmit={(input) => reopenMutation.mutate(input)}
        />
      )}

      {showRefund && canRefund && (
        <RefundPaymentForm
          order={order}
          busy={isBusy}
          pending={refundMutation.isPending}
          latePayment={!canRefundPaid}
          onCancel={() => setShowRefund(false)}
          onSubmit={(input) => refundMutation.mutate(input)}
        />
      )}

      {/* Action footer */}
      {(actions.length > 0 || canCancel || canRefund || canRecordCash || canReopen) &&
        !showCancel &&
        !showRefund &&
        !showCash &&
        !showReopen && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-outline-variant/40 pt-3">
            {canRecordCash && (
              <Button
                variant="ghost"
                size="sm"
                disabled={isBusy}
                icon={<Banknote className="min-h-11 h-4 w-4" />}
                onClick={() => {
                  setShowRefund(false);
                  setShowCancel(false);
                  setShowReopen(false);
                  setShowCash(true);
                }}
              >
                {t("Record cash", "ጥሬ ገንዘብ መዝግብ", "Maallaqa harkaa galmeessi")}
              </Button>
            )}
            {canReopen && (
              <Button
                variant="ghost"
                size="sm"
                disabled={isBusy}
                icon={<RefreshCw className="min-h-11 h-4 w-4" />}
                onClick={() => {
                  setShowRefund(false);
                  setShowCancel(false);
                  setShowCash(false);
                  setShowReopen(true);
                }}
              >
                {t("Reopen order", "ትዕዛዙን እንደገና ክፈት", "Ajaja irra deebi'ii bani")}
              </Button>
            )}
            {canRefund && (
              <Button
                variant="ghost"
                size="sm"
                disabled={isBusy}
                icon={<RotateCcw className="min-h-11 h-4 w-4" />}
                onClick={() => {
                  setShowCancel(false);
                  setShowCash(false);
                  setShowReopen(false);
                  setShowRefund(true);
                }}
              >
                {lateRefundable && !canRefundPaid
                  ? t(
                      "Refund late payment",
                      "የዘገየ ክፍያ መላሽ አድርግ",
                      "Kaffaltii barfame deebisi",
                    )
                  : t("Refund payment", "ክፍያ መላሽ አድርግ", "Kaffaltii deebisi")}
              </Button>
            )}
            {canCancel && (
              <Button
                variant="ghost"
                size="sm"
                disabled={isBusy}
                icon={<XCircle className="min-h-11 h-4 w-4" />}
                onClick={() => {
                  setShowRefund(false);
                  setShowCash(false);
                  setShowReopen(false);
                  setCancelReason(
                    isCancelRequestPending(order) ? cancelRequestReason : "",
                  );
                  setShowCancel(true);
                }}
              >
                {t("Cancel order", "ትዕዛዝ ሰርዝ", "Ajaja haqi")}
              </Button>
            )}
            {actions.map((action) => (
              <Button
                key={action.status}
                variant={action.primary ? "primary" : "secondary"}
                size="sm" className="min-h-11"
                loading={
                  statusMutation.isPending &&
                  statusMutation.variables?.status === action.status
                }
                disabled={isBusy}
                onClick={() => statusMutation.mutate({ status: action.status })}
              >
                {t(...action.label)}
              </Button>
            ))}
          </div>
        )}

      {order.status === "EXPIRED" && order.paymentStatus !== "PAID" && (
        <p className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning-container/30 px-3 py-2.5 text-[11px] leading-relaxed text-on-surface-muted">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
          {t(
            "This order expired before payment. Reopen it to give it a fresh payment window and review late payment proof, or record a full late-payment refund if money was sent. Do not approve or cancel it while it is expired.",
            "ይህ ትዕዛዝ ከመከፈሉ በፊት ጊዜው አልፏል። አዲስ የክፍያ ጊዜ ሰጥቶ የዘገየውን የክፍያ ማስረጃ ለመገምገም እንደገና ይክፈቱት፣ ወይም ገንዘብ ከተላከ ሙሉ የዘገየ ክፍያ መመላሽ ይመዝግቡ። ጊዜው ካለፈ ማጽደቅ ወይም መሰርዝ አይደለም።",
            "Ajajni kun osoo hin kaffalamne yeroon darbeera. Yeroo kaffaltii haaraa kennuudhaan ragaa kaffaltii barfame gamaggamuuf irra deebi'ii bani, ykn maallaqni ergame yoo ta'e deebisuu kaffaltii barfame guutuu galmeessi. Yeroo darbe mirkaneessuu ykn haquu hin qabdu.",
          )}
        </p>
      )}
    </div>
  );
}

export default function OrderDrawer({
  orderId,
  onClose,
  initialOrder,
}: OrderDrawerProps) {
  const { t } = useLanguage();
  const detailQuery = useQuery({
    queryKey: ["adminOrder", orderId],
    queryFn: () => adminApi.getOrder(orderId as string),
    enabled: Boolean(orderId),
  });

  const fallback =
    initialOrder && orderId && initialOrder.id === orderId ? initialOrder : null;
  const order = detailQuery.data ?? fallback;

  return (
    <Sheet
      isOpen={Boolean(orderId)}
      onClose={onClose}
      title={order ? `#${order.orderNumber}` : t("Order", "ትዕዛዝ", "Ajaja")}
      description={order ? formatDateTime(order.createdAt) : undefined}
      widthClass="sm:w-[520px] lg:w-[560px]"
      mobileFullScreen
      closeLabel={t("Close", "ዝጋ", "Cufi")}
    >
      {!orderId ? null : detailQuery.isLoading && !order ? (
        <DrawerSkeleton />
      ) : detailQuery.isError && !order ? (
        <ErrorState
          title={t("Could not load order", "ትዕዛዙን መጫን አልተቻለም", "Ajaja fe'uu hin dandeenye")}
          description={t(
            "The order may have been removed or is outside your branch access.",
            "ትዕዛዙ ተወግዶ ሊሆን ይችላል ወይም ከቅርንጫፍ ተደራሽነትዎ ውጭ ሊሆን ይችላል።",
            "Ajajni haqamuu danda'a ykn damee hayyama kee keessa hin jiru.",
          )}
          onRetry={() => detailQuery.refetch()}
        />
      ) : !order ? (
        <p className="py-8 text-center text-sm text-on-surface-muted">
          {t("Order not found.", "ትዕዛዝ አልተገኘም።", "Ajajni hin argamne.")}
        </p>
      ) : (
        <OrderDrawerContent key={order.id} order={order} onClose={onClose} />
      )}
    </Sheet>
  );
}

export { OrderDrawer };
