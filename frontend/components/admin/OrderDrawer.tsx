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
import { nextOrderActions } from "@/lib/orderTransitions";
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
  const [showRefund, setShowRefund] = useState(false);
  const [refundNote, setRefundNote] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundMethod, setRefundMethod] = useState("");
  const [refundReference, setRefundReference] = useState("");
  const [showCash, setShowCash] = useState(false);
  const [cashAmount, setCashAmount] = useState(String(order.total));
  const [cashNote, setCashNote] = useState("");
  const [cashReference, setCashReference] = useState("");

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

  const refundMutation = useMutation({
    mutationFn: (data: {
      note: string;
      amount?: number;
      method?: string;
      reference?: string;
    }) => adminApi.refundPayment(order.id, data),
    onSuccess: () => {
      invalidate();
      setShowRefund(false);
      setRefundNote("");
      setRefundAmount("");
      setRefundMethod("");
      setRefundReference("");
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
    mutationFn: (data: { amount?: number; note?: string; reference?: string }) =>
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
    refundMutation.isPending ||
    cashMutation.isPending;

  const actions = nextOrderActions(order);
  const canCancel =
    !["CANCELLED", "COMPLETED"].includes(order.status) &&
    order.paymentStatus !== "REFUNDED";
  const cancelRequestReason = order.cancelRequestNote
    ? `Customer requested cancellation: ${order.cancelRequestNote}`.slice(0, 300)
    : "Customer requested cancellation";
  const canRefund = order.paymentStatus === "PAID";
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

  const parsedRefundAmount = Number(refundAmount);
  const refundAmountValid =
    refundAmount.trim() === "" ||
    (Number.isFinite(parsedRefundAmount) && parsedRefundAmount > 0);
  const parsedCashAmount = Number(cashAmount);
  const cashAmountValid = Boolean(
    cashAmount.trim() &&
      Number.isFinite(parsedCashAmount) &&
      parsedCashAmount > 0 &&
      parsedCashAmount + 0.005 >= order.total,
  );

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

      {order.cancelRequestedAt && order.status !== "CANCELLED" && (
        <div
          role="status"
          className="space-y-1 rounded-xl border border-warning/35 bg-warning-container/60 p-3.5 text-xs"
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
          <p className="text-[11px] text-on-surface-muted">
            {t("Requested at", "የተጠየቀበት", "Yeroo gaafatame")}:{" "}
            {formatDateTime(order.cancelRequestedAt)}
          </p>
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
          {order.cancelReason && (
            <p className="font-medium text-danger">
              {t("Cancellation reason", "የስረዛ ምክንያት", "Sababa Haquu")}:{" "}
              {order.cancelReason}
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
        <div className="space-y-3 rounded-xl border border-success/30 bg-success-container/30 p-3.5">
          <p className="text-xs font-bold text-on-surface">
            {t("Record a cash payment", "የጥሬ ገንዘብ ክፍያ መዝግብ", "Kaffaltii maallaqa harkaa galmeessi")}
          </p>
          <p className="text-[11px] leading-relaxed text-on-surface-muted">
            {t(
              "Cash is not a customer-facing option. Record it here as an audited exception — the order will be marked paid and sent to the kitchen.",
              "ጥሬ ገንዘብ ለደንበኛ የሚቀርብ አማራጭ አይደለም። እንደ ተመዝጋቢ ልዩ ሁኔታ እዚህ ይመዝገቡ — ትዕዛዙ የተከፈለ ሆኖ ወደ ኩሽና ይላካል።",
              "Maallaqni harkaa filannoo maamilaa miti. Akka ol'aantummaa galmeeffameetti asitti galmeessi — ajajni kaffalamee gara kushinaa ergama.",
            )}
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="drawer-cash-amount"
                className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
              >
                {t("Amount received (ETB)", "የተቀበለው መጠን (ብር)", "Hangii fudhatame (ETB)")}
              </label>
              <input
                id="drawer-cash-amount"
                type="number"
                min={order.total}
                step="0.01"
                value={cashAmount}
                onChange={(e) => setCashAmount(e.target.value)}
                className={`w-full rounded-lg border bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:outline-none ${
                  cashAmountValid
                    ? "border-outline-variant/60 focus:border-primary"
                    : "border-danger/60 focus:border-danger"
                }`}
              />
              <p className="mt-1 text-[10px] text-on-surface-faint">
                {t("Order total", "የትዕዛዝ ድምር", "Waliigala ajajaa")}:{" "}
                <span className="tabular-nums">{formatCurrency(order.total)}</span>
                {cashAmount.trim() &&
                  Number.isFinite(parsedCashAmount) &&
                  parsedCashAmount + 0.005 < order.total && (
                    <span className="ml-1 font-semibold text-danger">
                      — {t("cannot be less than the total", "ከድምሩ ማነስ አይችልም", "waliigalaa gadi ta'uu hin danda'u")}
                    </span>
                  )}
              </p>
            </div>
            <div>
              <label
                htmlFor="drawer-cash-reference"
                className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
              >
                {t("Reference (optional)", "ማጣቀሻ (አማራጭ)", "Wabii (filannoo)")}
              </label>
              <input
                id="drawer-cash-reference"
                type="text"
                value={cashReference}
                onChange={(e) => setCashReference(e.target.value)}
                placeholder={t("e.g. Receipt no.", "ለምሳሌ የደረሰኝ ቁጥር", "fkn lakkoofsa nagahee")}
                className="min-h-11 w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="drawer-cash-note"
              className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
            >
              {t("Note (optional)", "ማስታወሻ (አማራጭ)", "Yaadannoo (filannoo)")}
            </label>
            <textarea
              id="drawer-cash-note"
              rows={2}
              value={cashNote}
              onChange={(e) => setCashNote(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm" className="min-h-11"
              disabled={isBusy}
              onClick={() => setShowCash(false)}
            >
              {t("Cancel", "ሰርዝ", "Haqi")}
            </Button>
            <Button
              variant="primary"
              size="sm" className="min-h-11"
              loading={cashMutation.isPending}
              disabled={isBusy || !cashAmountValid}
              onClick={() =>
                cashMutation.mutate({
                  amount: parsedCashAmount,
                  note: cashNote.trim() || undefined,
                  reference: cashReference.trim() || undefined,
                })
              }
            >
              {t("Confirm cash payment", "የጥሬ ገንዘብ ክፍያን አረጋግጥ", "Kaffaltii maallaqa harkaa mirkaneessi")}
            </Button>
          </div>
        </div>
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

      {showRefund && canRefund && (
        <div className="space-y-2.5 rounded-xl border border-warning/30 bg-warning-container/30 p-3.5">
          <p className="text-xs font-bold text-on-surface">
            {t("Record a refund", "መመላሽ መዝግብ", "Deebisuu galmeessi")}
          </p>
          <p className="text-[11px] leading-relaxed text-on-surface-muted">
            {t(
              "Recording a refund cancels the order and marks the payment as refunded.",
              "መመላሽ መመዝገብ ትዕዛዙን ይሰርዛል እና ክፍያውን ተመላሽ ሆኗል ብሎ ይምልከታል።",
              "Deebisuu galmeessuun ajaja haqee kaffaltii deebi'eera jedhee mallattoo godha.",
            )}
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="drawer-refund-amount"
                className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
              >
                {t("Refund amount (ETB)", "የመመላሽ መጠን (ብር)", "Hangii deebisuu (ETB)")}
              </label>
              <input
                id="drawer-refund-amount"
                type="number"
                min="0"
                step="0.01"
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                className={`w-full rounded-lg border bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:outline-none ${
                  refundAmountValid
                    ? "border-outline-variant/60 focus:border-primary"
                    : "border-danger/60 focus:border-danger"
                }`}
              />
              {!refundAmountValid && (
                <p className="mt-1 text-[10px] font-semibold text-danger">
                  {t("Refund amount must be greater than 0.", "የመመላሽ መጠን ከ0 በላይ መሆን አለበት።", "Hangiin deebisuu 0 ol ta'uu qaba.")}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="drawer-refund-method"
                className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
              >
                {t("Refund method (optional)", "የመመላሽ ዘዴ (አማራጭ)", "Mala deebisuu (filannoo)")}
              </label>
              <input
                id="drawer-refund-method"
                type="text"
                value={refundMethod}
                onChange={(e) => setRefundMethod(e.target.value)}
                placeholder={t("e.g. Telebirr, cash", "ለምሳሌ ቴሌብር፣ ጥሬ ገንዘብ", "fkn Telebirr, maallaqa harkaa")}
                className="min-h-11 w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="drawer-refund-reference"
              className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
            >
              {t("Refund reference (optional)", "የመመላሽ ማጣቀሻ (አማራጭ)", "Wabii deebisuu (filannoo)")}
            </label>
            <input
              id="drawer-refund-reference"
              type="text"
              value={refundReference}
              onChange={(e) => setRefundReference(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="drawer-refund-note"
              className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
            >
              {t("Refund note (required)", "የመመላሽ ማስታወሻ (ያስፈልጋል)", "Yaadannoo deebisuu (barbaachisa)")}
            </label>
            <textarea
              id="drawer-refund-note"
              rows={2}
              value={refundNote}
              onChange={(e) => setRefundNote(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm" className="min-h-11"
              disabled={isBusy}
              onClick={() => setShowRefund(false)}
            >
              {t("Cancel", "ሰርዝ", "Haqi")}
            </Button>
            <Button
              variant="danger"
              size="sm" className="min-h-11"
              loading={refundMutation.isPending}
              disabled={isBusy || !refundNote.trim() || !refundAmountValid}
              onClick={() =>
                refundMutation.mutate({
                  note: refundNote.trim(),
                  amount: refundAmount.trim() ? parsedRefundAmount : undefined,
                  method: refundMethod.trim() || undefined,
                  reference: refundReference.trim() || undefined,
                })
              }
            >
              {t("Confirm refund", "መመላሽን አረጋግጥ", "Deebisuu mirkaneessi")}
            </Button>
          </div>
        </div>
      )}

      {/* Action footer */}
      {(actions.length > 0 || canCancel || canRefund || canRecordCash) &&
        !showCancel &&
        !showRefund &&
        !showCash && (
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
                  setShowCash(true);
                  setCashAmount(String(order.total));
                }}
              >
                {t("Record cash", "ጥሬ ገንዘብ መዝግብ", "Maallaqa harkaa galmeessi")}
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
                  setShowRefund(true);
                  setRefundAmount(String(order.paidAmount ?? order.total));
                  setRefundMethod(order.paymentMethod ?? "");
                }}
              >
                {t("Refund payment", "ክፍያ መላሽ አድርግ", "Kaffaltii deebisi")}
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
                  setCancelReason(
                    order.cancelRequestedAt ? cancelRequestReason : "",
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
            "This order expired before payment. Payments for expired orders cannot be approved; reject or refund manually if money was sent.",
            "ይህ ትዕዛዝ ከመከፈሉ በፊት ጊዜው አልፏል። ለጊዜው ያለፉ ትዕዛዞች ክፍያ ማጽደቅ አይቻልም፤ ገንዘብ ከተላከ ውድቅ ያድርጉ ወይም በእጅ ይመልሱ።",
            "Ajajni kun osoo hin kaffalamne yeroon darbeera. Kaffaltii ajajawwan yeroon darbaniif mirkaneessuun hin danda'amu; maallaqni ergame yoo ta'e kufi ykn harkaan deebisi.",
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
