"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileQuestion,
  RotateCcw,
  XCircle,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi } from "@/lib/api/admin";
import { adminErrorMessage } from "@/lib/adminErrors";
import type { AdminOrder } from "@/types";
import { formatCurrency, formatDateTime } from "@/lib/format";
import Sheet from "@/components/shared/Sheet";
import Button from "@/components/shared/Button";
import StatusBadge from "@/components/shared/StatusBadge";
import { Skeleton, SkeletonText } from "@/components/shared/Skeleton";
import ErrorState from "@/components/shared/ErrorState";
import { useToast } from "@/components/shared/Toast";
import { PaymentEvidenceCard } from "@/components/admin/PaymentEvidenceCard";
import PaymentComparison from "@/components/admin/PaymentComparison";
import OrderAge from "@/components/admin/OrderAge";
import { itemDisplayName, itemOptionSummary } from "@/lib/orderDisplay";
import {
  ORDER_STATUS_META,
  ORDER_TYPE_LABELS,
  PAYMENT_STATUS_META,
  labelOf,
  statusMetaOf,
  type LocalizedLabel,
} from "@/lib/labels";
import {
  buildDecisionAudit,
  latestAttemptOf,
  type DecisionKind,
} from "@/lib/paymentReview";

export type PaymentActionMode =
  | "reject"
  | "request_proof"
  | "refund"
  | "cash"
  | null;

const DECISION_LABELS: Record<DecisionKind, LocalizedLabel> = {
  approved: ["Approved", "ጸድቋል", "Mirkanaa'eera"],
  rejected: ["Rejected", "ተቀባይነት አላገኘም", "Kufeera"],
  refunded: ["Refunded", "ተመላሽ ሆኗል", "Deebi'eera"],
  cash: ["Cash recorded", "ጥሬ ገንዘብ ተመዝግቧል", "Maallaqni harkaa galmeeffameera"],
  none: ["No decision yet", "እስካሁን ውሳኔ የለም", "Ammaaf murtiin hin jiru"],
};

function DrawerSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Skeleton radius="full" height={24} width={104} />
        <Skeleton radius="full" height={24} width={90} />
        <Skeleton radius="full" height={24} width={80} />
      </div>
      <Skeleton radius="lg" height={72} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Skeleton radius="lg" height={130} />
        <Skeleton radius="lg" height={130} />
      </div>
      <div className="rounded-xl border border-outline-variant/50 p-4">
        <SkeletonText lines={4} />
      </div>
      <Skeleton radius="lg" height={160} />
    </div>
  );
}

function ReviewContent({
  order,
  initialMode,
  onClose,
}: {
  order: AdminOrder;
  initialMode: PaymentActionMode;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const { branches, selectedBranch } = useBranch();
  const queryClient = useQueryClient();

  const canApprove =
    order.paymentStatus !== "PAID" &&
    order.paymentStatus !== "REFUNDED" &&
    !["EXPIRED", "CANCELLED", "COMPLETED"].includes(order.status);
  const canReject =
    order.paymentStatus !== "PAID" &&
    order.paymentStatus !== "REFUNDED" &&
    order.status !== "CANCELLED";
  const canRequestProof =
    ["SUBMITTED", "VERIFYING", "NEEDS_REVIEW"].includes(order.paymentStatus) &&
    !["EXPIRED", "CANCELLED", "COMPLETED"].includes(order.status);
  const canRecordCash =
    order.status === "AWAITING_PAYMENT" &&
    order.paymentStatus !== "PAID" &&
    order.paymentStatus !== "REFUNDED";
  const canRefund = order.paymentStatus === "PAID";

  const initialSafeMode: PaymentActionMode =
    initialMode === "refund" && canRefund
      ? "refund"
      : initialMode === "cash" && canRecordCash
        ? "cash"
        : initialMode === "reject" && canReject
          ? "reject"
          : initialMode === "request_proof" && canRequestProof
            ? "request_proof"
            : null;

  const [mode, setMode] = useState<PaymentActionMode>(initialSafeMode);
  const [approveNote, setApproveNote] = useState("");
  const [approveReference, setApproveReference] = useState("");
  const [approveAccount, setApproveAccount] = useState("");
  const [rejectNote, setRejectNote] = useState("");
  const [proofNote, setProofNote] = useState("");
  const [refundNote, setRefundNote] = useState("");
  const [refundAmount, setRefundAmount] = useState(() =>
    initialSafeMode === "refund"
      ? String(order.paidAmount ?? order.total)
      : "",
  );
  const [refundMethod, setRefundMethod] = useState(() =>
    initialSafeMode === "refund" ? order.paymentMethod ?? "" : "",
  );
  const [refundReference, setRefundReference] = useState("");
  const [cashAmount, setCashAmount] = useState(() =>
    initialSafeMode === "cash" ? String(order.total) : "",
  );
  const [cashNote, setCashNote] = useState("");
  const [cashReference, setCashReference] = useState("");

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["adminPayments"] });
    queryClient.invalidateQueries({ queryKey: ["adminOrders"] });
    queryClient.invalidateQueries({ queryKey: ["adminOrder", order.id] });
    queryClient.invalidateQueries({ queryKey: ["adminDashboard"] });
    queryClient.invalidateQueries({ queryKey: ["adminReports"] });
    queryClient.invalidateQueries({ queryKey: ["adminNotifications"] });
  };

  const approveMutation = useMutation({
    mutationFn: () =>
      adminApi.approvePayment(order.id, {
        note: approveNote.trim() || undefined,
        reference: approveReference.trim() || undefined,
        account: approveAccount.trim() || undefined,
      }),
    onSuccess: () => {
      invalidate();
      onClose();
      toast({
        title: t("Payment approved", "ክፍያ ጸድቋል", "Kaffaltiin mirkanaa'eera"),
        description: t(
          "The order is now paid and sent to the kitchen.",
          "ትዕዛዙ አሁን ተከፍሏል እና ወደ ኩሽና ተልኳል።",
          "Ajajni amma kaffalameera fi gara kushinaa ergameera.",
        ),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t(
          "Could not approve payment",
          "ክፍያውን ማጽደቅ አልተቻለም",
          "Kaffaltii mirkaneessuu hin dandeenye",
        ),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: () => adminApi.rejectPayment(order.id, rejectNote.trim()),
    onSuccess: () => {
      invalidate();
      onClose();
      toast({
        title: t("Payment rejected", "ክፍያ ተቀባይነት አላገኘም", "Kaffaltiin kufeera"),
        description: t(
          "The decision and reason were recorded.",
          "ውሳኔውና ምክንያቱ ተመዝግበዋል።",
          "Murtiin fi sababni galmeeffamaniiru.",
        ),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t(
          "Could not reject payment",
          "ክፍያውን አለመቀበል አልተቻለም",
          "Kaffaltii kufuu hin dandeenye",
        ),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const requestProofMutation = useMutation({
    mutationFn: () =>
      adminApi.requestPaymentProof(order.id, proofNote.trim() || undefined),
    onSuccess: () => {
      invalidate();
      onClose();
      toast({
        title: t(
          "New proof requested",
          "አዲስ ማስረጃ ተጠይቋል",
          "Ragaan haaraan gaafatameera",
        ),
        description: t(
          "The customer will be asked to submit a new transaction reference.",
          "ደንበኛው አዲስ የግብይት ማጣቀሻ እንዲያስገባ ይጠየቃል።",
          "Maamilli wabii daldalaa haaraa galchuu akka isa gaafatu ni taasifama.",
        ),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t(
          "Could not request new proof",
          "አዲስ ማስረጃ መጠየቅ አልተቻለም",
          "Ragaa haaraa gaafachuu hin dandeenye",
        ),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const refundMutation = useMutation({
    mutationFn: () =>
      adminApi.refundPayment(order.id, {
        note: refundNote.trim(),
        amount: refundAmount.trim() ? Number(refundAmount) : undefined,
        method: refundMethod.trim() || undefined,
        reference: refundReference.trim() || undefined,
      }),
    onSuccess: () => {
      invalidate();
      onClose();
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
        title: t(
          "Could not record refund",
          "መመላሽን መመዝገብ አልተቻለም",
          "Deebisuu galmeessuu hin dandeenye",
        ),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const cashMutation = useMutation({
    mutationFn: () =>
      adminApi.recordCashPayment(order.id, {
        amount: cashAmount.trim() ? Number(cashAmount) : undefined,
        note: cashNote.trim() || undefined,
        reference: cashReference.trim() || undefined,
      }),
    onSuccess: () => {
      invalidate();
      onClose();
      toast({
        title: t(
          "Cash payment recorded",
          "የጥሬ ገንዘብ ክፍያ ተመዝግቧል",
          "Kaffaltiin maallaqa harkaa galmeeffameera",
        ),
        description: t(
          "The order is now paid and sent to the kitchen.",
          "ትዕዛዙ አሁን ተከፍሏል እና ወደ ኩሽና ተልኳል።",
          "Ajajni amma kaffalameera fi gara kushinaa ergameera.",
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
    approveMutation.isPending ||
    rejectMutation.isPending ||
    requestProofMutation.isPending ||
    refundMutation.isPending ||
    cashMutation.isPending;

  const parsedRefundAmount = Number(refundAmount);
  const refundAmountValid =
    refundAmount.trim() === "" ||
    (Number.isFinite(parsedRefundAmount) &&
      parsedRefundAmount > 0 &&
      parsedRefundAmount <= (order.paidAmount ?? order.total) + 0.005);
  const parsedCashAmount = Number(cashAmount);
  const cashAmountValid = Boolean(
    cashAmount.trim() &&
      Number.isFinite(parsedCashAmount) &&
      parsedCashAmount > 0 &&
      parsedCashAmount + 0.005 >= order.total,
  );

  const branch =
    branches.find((b) => b.id === order.branchId) ??
    (selectedBranch?.id === order.branchId ? selectedBranch : null);
  const branchLabel = branch
    ? t(branch.name, branch.nameAm || branch.name, branch.nameOm || branch.name)
    : "";

  const attempt = latestAttemptOf(order);
  const attempts =
    order.paymentAttempts && order.paymentAttempts.length > 0
      ? order.paymentAttempts
      : attempt
        ? [attempt]
        : [];
  const audit = buildDecisionAudit(order);

  return (
    <div className="space-y-5">
      {/* Status row */}
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge
          tone={statusMetaOf(PAYMENT_STATUS_META, order.paymentStatus).tone}
          size="md"
        >
          {t(...statusMetaOf(PAYMENT_STATUS_META, order.paymentStatus).label)}
        </StatusBadge>
        <StatusBadge
          tone={statusMetaOf(ORDER_STATUS_META, order.status).tone}
          size="md"
        >
          {t(...statusMetaOf(ORDER_STATUS_META, order.status).label)}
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

      <div className="flex flex-wrap items-center gap-3">
        <OrderAge order={order} />
        <Link
          href={`/admin/orders?order=${order.id}`}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
        >
          {t("Open full order", "ሙሉ ትዕዛዙን ክፈት", "Ajaja guutuu bani")}
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>

      {order.status === "EXPIRED" && order.paymentStatus !== "PAID" && (
        <p className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning-container/30 px-3.5 py-3 text-[11px] leading-relaxed text-on-surface-muted">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-warning"
            aria-hidden="true"
          />
          {t(
            "This order expired before it was paid. Approval is blocked for expired orders — reject the payment (or refund manually if money was sent) and ask the customer to place a new order.",
            "ይህ ትዕዛዝ ከመከፈሉ በፊት ጊዜው አልፏል። ለጊዜው ያለፉ ትዕዛዞች ማጽደቅ ታግዷል — ክፍያውን ውድቅ ያድርጉ (ወይም ገንዘብ ከተላከ በእጅ ይመልሱ) እና ደንበኛው አዲስ ትዕዛዝ እንዲያዝዝ ይጠይቁ።",
            "Ajajni kun osoo hin kaffalamne yeroon darbeera. Ajajawwan yeroon darbaniif mirkaneessuun dhorkameera — kaffaltii kufi (ykn maallaqni ergame yoo ta'e harkaan deebisi) maamilaa ajaja haaraa akka kennu gaafadhu.",
          )}
        </p>
      )}

      {order.paymentStatus === "NEEDS_PROOF" && (
        <p className="flex items-start gap-2 rounded-xl border border-info/25 bg-info-container/40 px-3.5 py-3 text-[11px] leading-relaxed text-on-surface-muted">
          <FileQuestion
            className="mt-0.5 h-4 w-4 shrink-0 text-info"
            aria-hidden="true"
          />
          <span>
            {t(
              "Waiting for the customer to submit a new transaction reference.",
              "ደንበኛው አዲስ የግብይት ማጣቀሻ እስኪያስገባ በመጠበቅ ላይ።",
              "Maamilli wabii daldalaa haaraa galchuu eegaa jira.",
            )}
            {order.reviewNote ? ` — ${order.reviewNote}` : ""}
          </span>
        </p>
      )}

      {/* Expected vs submitted + Verify.ET summary */}
      <PaymentComparison order={order} branch={branch} />

      {/* Customer + total */}
      <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
        <div className="space-y-1 rounded-xl border border-outline-variant/40 bg-surface-container/40 p-3">
          <p className="font-bold text-on-surface">{order.customerName}</p>
          {order.customerPhone && (
            <p className="text-on-surface-muted">{order.customerPhone}</p>
          )}
          {order.orderType === "DELIVERY" && order.deliveryAddress?.line1 && (
            <p className="leading-relaxed text-on-surface-muted">
              {order.deliveryAddress.line1}
              {order.deliveryAddress.landmark
                ? ` — ${order.deliveryAddress.landmark}`
                : ""}
            </p>
          )}
        </div>
        <div className="space-y-1 rounded-xl border border-outline-variant/40 bg-surface-container/40 p-3">
          <p className="text-on-surface-muted">
            {t("Order total", "የትዕዛዝ ድምር", "Waliigala ajajaa")}:{" "}
            <span className="text-sm font-black tabular-nums text-on-surface">
              {formatCurrency(order.total)}
            </span>
          </p>
          {order.paidAmount !== undefined && (
            <p className="text-on-surface-muted">
              {t("Paid amount", "የተከፈለ መጠን", "Hangii kaffalame")}:{" "}
              <span className="font-semibold tabular-nums text-on-surface">
                {formatCurrency(order.paidAmount)}
              </span>
            </p>
          )}
          {attempt && (
            <p className="text-[11px] text-on-surface-faint">
              {t("Submitted", "ቀርቧል", "Dhiyaateera")}:{" "}
              {formatDateTime(attempt.createdAt)}
            </p>
          )}
          {order.status === "AWAITING_PAYMENT" && order.expiresAt && (
            <p className="text-[11px] text-on-surface-faint">
              {t("Expires", "ያበቃል", "Yeroon xumurama")}:{" "}
              {formatDateTime(order.expiresAt)}
            </p>
          )}
        </div>
      </div>

      {/* Items */}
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
                    <p className="mt-0.5 text-[11px] text-on-surface-faint">
                      {item.notes}
                    </p>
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

      {/* Payment evidence */}
      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-faint">
          {t("Payment evidence", "የክፍያ ማስረጃ", "Ragaa kaffaltii")} ({attempts.length})
        </h3>
        {attempts.length === 0 ? (
          <p className="rounded-xl border border-dashed border-outline-variant/60 p-3.5 text-xs text-on-surface-muted">
            {t(
              "No transaction reference has been submitted for this order yet.",
              "ለዚህ ትዕዛዝ እስካሁን የግብይት ማጣቀሻ አልቀረበም።",
              "Ajaja kanaaf ammaaf wabiin daldalaa hin dhiyaanne.",
            )}
          </p>
        ) : (
          <div className="space-y-2.5">
            {attempts.map((item) => (
              <PaymentEvidenceCard
                key={item.id}
                attempt={item}
                orderTotal={order.total}
              />
            ))}
          </div>
        )}
      </div>

      {/* Decision audit */}
      <section className="rounded-xl border border-outline-variant/40 bg-surface-container/30 p-3.5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-faint">
          {t("Decision trail", "የውሳኔ መዝገብ", "Galmee murtii")}
        </h3>
        <dl className="mt-2 space-y-1 text-xs">
          <div className="flex items-center gap-2">
            <dt className="text-on-surface-muted">
              {t("Decision", "ውሳኔ", "Murtii")}:
            </dt>
            <dd className="font-bold text-on-surface">
              {t(...DECISION_LABELS[audit.decision])}
            </dd>
            {audit.cashRecorded && (
              <span className="inline-flex items-center gap-1 rounded-full bg-success-container px-2 py-0.5 text-[10px] font-bold text-success">
                <Banknote className="h-3 w-3" aria-hidden="true" />
                {t("Cash recorded", "ጥሬ ገንዘብ", "Maallaqa harkaa")}
              </span>
            )}
          </div>
          {audit.decidedBy && (
            <div className="flex items-center gap-2">
              <dt className="text-on-surface-muted">
                {t("By", "በ", "Kan")}:
              </dt>
              <dd className="font-semibold text-on-surface">
                {audit.decidedBy}
              </dd>
            </div>
          )}
          {audit.decidedAt && (
            <div className="flex items-center gap-2">
              <dt className="text-on-surface-muted">
                {t("When", "መቼ", "Yoom")}:
              </dt>
              <dd className="inline-flex items-center gap-1 text-on-surface-faint">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {formatDateTime(audit.decidedAt)}
              </dd>
            </div>
          )}
          {audit.note && (
            <div className="flex items-start gap-2">
              <dt className="shrink-0 text-on-surface-muted">
                {t("Note", "ማስታወሻ", "Yaadannoo")}:
              </dt>
              <dd className="min-w-0 text-on-surface-muted">{audit.note}</dd>
            </div>
          )}
        </dl>
      </section>

      {/* Previous review note */}
      {order.reviewNote && order.paymentStatus !== "NEEDS_PROOF" && (
        <p className="text-xs text-on-surface-muted">
          {t("Review note", "የግምገማ ማስታወሻ", "Yaadannoo gamaggamaa")}:{" "}
          {order.reviewNote}
        </p>
      )}

      {/* Refunded / cancelled summary */}
      {order.refundedAmount !== undefined && (
        <div className="space-y-1 rounded-xl border border-danger/25 bg-danger-container/25 p-3 text-xs">
          <p className="font-bold tabular-nums text-danger">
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
            <p className="text-[11px] text-on-surface-faint">
              {t("Refunded at", "የተመለሰበት", "Yeroo deebi'e")}:{" "}
              {formatDateTime(order.refundedAt)}
            </p>
          )}
        </div>
      )}

      {/* Primary actions */}
      {(canApprove || canReject || canRequestProof || canRecordCash || canRefund) && (
        <div className="flex flex-wrap gap-2 border-t border-outline-variant/40 pt-3">
          {canApprove && (
            <Button
              variant="primary"
              size="sm"
              icon={<CheckCircle2 className="min-h-11 h-4 w-4" />}
              loading={approveMutation.isPending}
              disabled={isBusy}
              onClick={() => approveMutation.mutate()}
            >
              {t(
                "Approve & send to kitchen",
                "አጽድቅ እና ወደ ኩሽና ላክ",
                "Mirkaneessiitii gara kushinaa ergi",
              )}
            </Button>
          )}
          {canRequestProof && (
            <Button
              variant={mode === "request_proof" ? "secondary" : "ghost"}
              size="sm"
              icon={<FileQuestion className="min-h-11 h-4 w-4" />}
              disabled={isBusy}
              onClick={() =>
                setMode(mode === "request_proof" ? null : "request_proof")
              }
            >
              {t("Request new proof", "አዲስ ማስረጃ ጠይቅ", "Ragaa haaraa gaafadhu")}
            </Button>
          )}
          {canReject && (
            <Button
              variant={mode === "reject" ? "danger" : "ghost"}
              size="sm"
              icon={<XCircle className="min-h-11 h-4 w-4" />}
              disabled={isBusy}
              onClick={() => setMode(mode === "reject" ? null : "reject")}
            >
              {t("Reject payment", "ክፍያ አትቀበል", "Kaffaltii kufi")}
            </Button>
          )}
          {canRecordCash && (
            <Button
              variant={mode === "cash" ? "secondary" : "ghost"}
              size="sm"
              icon={<Banknote className="min-h-11 h-4 w-4" />}
              disabled={isBusy}
              onClick={() => {
                setMode(mode === "cash" ? null : "cash");
                setCashAmount(String(order.total));
              }}
            >
              {t("Record cash", "ጥሬ ገንዘብ መዝግብ", "Maallaqa harkaa galmeessi")}
            </Button>
          )}
          {canRefund && (
            <Button
              variant={mode === "refund" ? "danger" : "ghost"}
              size="sm"
              icon={<RotateCcw className="min-h-11 h-4 w-4" />}
              disabled={isBusy}
              onClick={() => {
                setMode(mode === "refund" ? null : "refund");
                setRefundAmount(String(order.paidAmount ?? order.total));
                setRefundMethod(order.paymentMethod ?? "");
              }}
            >
              {t("Refund payment", "ክፍያ መላሽ አድርግ", "Kaffaltii deebisi")}
            </Button>
          )}
        </div>
      )}

      {canApprove && (
        <details className="rounded-xl border border-outline-variant/40 bg-surface-container/30">
          <summary className="cursor-pointer px-3.5 py-2.5 text-[11px] font-bold text-on-surface-muted hover:text-on-surface">
            {t(
              "Optional approval details (note, reference, account override)",
              "አማራጭ የማጽደቅ ዝርዝሮች (ማስታወሻ፣ ማጣቀሻ፣ የመለያ ምትክ)",
              "Bal'ina mirkaneessaa filannoo (yaadannoo, wabii, herrega bakka bu'aa)",
            )}
          </summary>
          <div className="space-y-2.5 border-t border-outline-variant/40 p-3.5">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="drawer-approve-reference"
                  className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
                >
                  {t("Reference (optional)", "ማጣቀሻ (አማራጭ)", "Wabii (filannoo)")}
                </label>
                <input
                  id="drawer-approve-reference"
                  type="text"
                  value={approveReference}
                  onChange={(e) => setApproveReference(e.target.value)}
                  placeholder={
                    order.paymentReference ||
                    t("Transaction reference", "የግብይት ማጣቀሻ", "Wabii Daldalaa")
                  }
                  className="min-h-11 w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="drawer-approve-account"
                  className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
                >
                  {t(
                    "Receiving account (optional)",
                    "ተቀባይ መለያ (አማራጭ)",
                    "Herrega fudhattootaa (filannoo)",
                  )}
                </label>
                <input
                  id="drawer-approve-account"
                  type="text"
                  value={approveAccount}
                  onChange={(e) => setApproveAccount(e.target.value)}
                  placeholder={
                    order.paymentAccount ||
                    t("e.g. CBE · 1000…", "ለምሳሌ CBE · 1000…", "fkn CBE · 1000…")
                  }
                  className="min-h-11 w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label
                htmlFor="drawer-approve-note"
                className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
              >
                {t("Note (optional)", "ማስታወሻ (አማራጭ)", "Yaadannoo (filannoo)")}
              </label>
              <textarea
                id="drawer-approve-note"
                rows={2}
                value={approveNote}
                onChange={(e) => setApproveNote(e.target.value)}
                placeholder={t(
                  "e.g. Matched on bank statement",
                  "ለምሳሌ በባንክ ማስታወሻ ላይ ተመሳስሏል",
                  "fkn ibsaa baankii irratti walsimameera",
                )}
                className="min-h-11 w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
          </div>
        </details>
      )}

      {/* Request new proof form */}
      {mode === "request_proof" && canRequestProof && (
        <div className="space-y-3 rounded-xl border border-info/25 bg-info-container/30 p-3.5">
          <p className="text-xs font-bold text-on-surface">
            {t(
              "Ask the customer for a new transfer proof",
              "ከደንበኛው አዲስ የዝውውር ማስረጃ ይጠይቁ",
              "Maamila irraa ragaa dabarsa haaraa gaafadhu",
            )}
          </p>
          <p className="text-[11px] leading-relaxed text-on-surface-muted">
            {t(
              "The current proof will be marked rejected and the order will wait for the customer to submit a new transaction reference. The order stays out of the kitchen.",
              "አሁናዊው ማስረጃ ውድቅ ተብሎ ይምልከታል እና ትዕዛዙ ደንበኛው አዲስ የግብይት ማጣቀሻ እስኪያስገባ ይጠብቃል። ትዕዛዙ ከኩሽና ውጭ ይቆያል።",
              "Ragaan amma jiru akka kufetti mallattoo godhamee ajajni maamilli wabii daldalaa haaraa galchuu eega. Ajajni kushinaa ala tura.",
            )}
          </p>
          <div>
            <label
              htmlFor="drawer-proof-note"
              className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
            >
              {t(
                "Message to customer (optional)",
                "ለደንበኛው መልእክት (አማራጭ)",
                "Ergaa maamilaa (filannoo)",
              )}
            </label>
            <textarea
              id="drawer-proof-note"
              rows={2}
              value={proofNote}
              onChange={(e) => setProofNote(e.target.value)}
              placeholder={t(
                "e.g. The screenshot is blurry — please resubmit a clear reference",
                "ለምሳሌ ስክሪኑ ግልጽ አይደለም — እባክዎ ግልጽ ማጣቀሻ በድጋሚ ያስገቡ",
                "fkn suuraan hin ifne — maaloo wabii ifa ta'e irra deebi'ii galchi",
              )}
              className="min-h-11 w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm" className="min-h-11"
              disabled={isBusy}
              onClick={() => setMode(null)}
            >
              {t("Cancel", "ሰርዝ", "Haqi")}
            </Button>
            <Button
              variant="primary"
              size="sm" className="min-h-11"
              loading={requestProofMutation.isPending}
              disabled={isBusy}
              onClick={() => requestProofMutation.mutate()}
            >
              {t("Request new proof", "አዲስ ማስረጃ ጠይቅ", "Ragaa haaraa gaafadhu")}
            </Button>
          </div>
        </div>
      )}

      {/* Reject form */}
      {mode === "reject" && canReject && (
        <div className="space-y-3 rounded-xl border border-danger/25 bg-danger-container/30 p-3.5">
          <p className="text-xs font-bold text-on-surface">
            {t("Reject this payment", "ይህን ክፍያ አትቀበል", "Kaffaltii kana kufi")}
          </p>
          <div>
            <label
              htmlFor="drawer-reject-note"
              className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
            >
              {t("Reason (required)", "ምክንያት (ያስፈልጋል)", "Sababa (barbaachisa)")}
            </label>
            <textarea
              id="drawer-reject-note"
              rows={2}
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              placeholder={t(
                "e.g. Transaction reference not found",
                "ለምሳሌ የግብይት ማጣቀሻ አልተገኘም",
                "fkn wabii daldalaa hin argamne",
              )}
              className={`w-full rounded-lg border bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:outline-none ${
                rejectNote.trim()
                  ? "border-outline-variant/60 focus:border-primary"
                  : "border-danger/50 focus:border-danger"
              }`}
            />
            {!rejectNote.trim() && (
              <p className="mt-1 text-[10px] font-semibold text-danger">
                {t(
                  "A rejection reason is required.",
                  "የአለመቀበል ምክንያት ያስፈልጋል።",
                  "Sababni kufuu barbaachisa.",
                )}
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm" className="min-h-11"
              disabled={isBusy}
              onClick={() => setMode(null)}
            >
              {t("Cancel", "ሰርዝ", "Haqi")}
            </Button>
            <Button
              variant="danger"
              size="sm" className="min-h-11"
              loading={rejectMutation.isPending}
              disabled={isBusy || !rejectNote.trim()}
              onClick={() => rejectMutation.mutate()}
            >
              {t("Confirm rejection", "አለመቀበልን አረጋግጥ", "Kufuu mirkaneessi")}
            </Button>
          </div>
        </div>
      )}

      {/* Cash form */}
      {mode === "cash" && canRecordCash && (
        <div className="space-y-3 rounded-xl border border-success/25 bg-success-container/30 p-3.5">
          <p className="text-xs font-bold text-on-surface">
            {t(
              "Record a cash payment",
              "የጥሬ ገንዘብ ክፍያ መዝግብ",
              "Kaffaltii maallaqa harkaa galmeessi",
            )}
          </p>
          <p className="text-[11px] leading-relaxed text-on-surface-muted">
            {t(
              "Cash is not a customer-facing option. Record it here as an audited exception — the order will be marked paid and sent to the kitchen.",
              "ጥሬ ገንዘብ ለደንበኛ የሚቀርብ አማራጭ አይደለም። እንደ ተመዝጋቢ ልዩ ሁኔታ እዚህ ይመዝግቡ — ትዕዛዙ የተከፈለ ሆኖ ወደ ኩሽና ይላካል።",
              "Maallaqni harkaa filannoo maamilaa miti. Akka ol'aantummaa galmeeffameetti asitti galmeessi — ajajni kaffalamee gara kushinaa ergama.",
            )}
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="drawer-cash-amount"
                className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
              >
                {t(
                  "Amount received (ETB)",
                  "የተቀበለው መጠን (ብር)",
                  "Hangii fudhatame (ETB)",
                )}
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
                      —{" "}
                      {t(
                        "cannot be less than the total",
                        "ከድምሩ ማነስ አይችልም",
                        "waliigalaa gadi ta'uu hin danda'u",
                      )}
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
                placeholder={t(
                  "e.g. Receipt no.",
                  "ለምሳሌ የደረሰኝ ቁጥር",
                  "fkn lakkoofsa nagahee",
                )}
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
              onClick={() => setMode(null)}
            >
              {t("Cancel", "ሰርዝ", "Haqi")}
            </Button>
            <Button
              variant="primary"
              size="sm" className="min-h-11"
              loading={cashMutation.isPending}
              disabled={isBusy || !cashAmountValid}
              onClick={() => cashMutation.mutate()}
            >
              {t(
                "Confirm cash payment",
                "የጥሬ ገንዘብ ክፍያን አረጋግጥ",
                "Kaffaltii maallaqa harkaa mirkaneessi",
              )}
            </Button>
          </div>
        </div>
      )}

      {/* Refund form */}
      {mode === "refund" && canRefund && (
        <div className="space-y-3 rounded-xl border border-warning/30 bg-warning-container/30 p-3.5">
          <p className="text-xs font-bold text-on-surface">
            {t("Record a refund", "መመላሽ መዝግብ", "Deebisuu galmeessi")}
          </p>
          <p className="text-[11px] leading-relaxed text-on-surface-muted">
            {t(
              "Money is returned manually outside the app. Record the refund details here for the audit trail — the order will be cancelled.",
              "ገንዘቡ ከመተግበሪያው ውጭ በእጅ ይመለሳል። ለኦዲት መዝገብ የመመላሹን ዝርዝር እዚህ ይመዝግቡ — ትዕዛዙ ይሰረዛል።",
              "Maallaqni ala appii harkaan deebi'a. Galmee odiitii keessatti bal'ina deebii asitti galmeessi — ajajni ni haqama.",
            )}
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div>
              <label
                htmlFor="drawer-refund-amount"
                className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
              >
                {t("Amount (ETB)", "መጠን (ብር)", "Hangii (ETB)")}
              </label>
              <input
                id="drawer-refund-amount"
                type="number"
                min="0.01"
                step="0.01"
                max={order.paidAmount ?? order.total}
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                placeholder={String(order.paidAmount ?? order.total)}
                className={`w-full rounded-lg border bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:outline-none ${
                  refundAmountValid
                    ? "border-outline-variant/60 focus:border-primary"
                    : "border-danger/60 focus:border-danger"
                }`}
              />
              {!refundAmountValid && (
                <p className="mt-1 text-[10px] font-semibold text-danger">
                  {t(
                    "Refund amount must be greater than 0 and not exceed the paid amount.",
                    "የመመላሽ መጠን ከ0 በላይ መሆን አለበት እና ከተከፈለው መጠን መብለጥ አይችልም።",
                    "Hangiin deebisuu 0 ol ta'uu qaba, hangii kaffalamees hin darbuu qabu.",
                  )}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="drawer-refund-method"
                className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
              >
                {t("Method", "ዘዴ", "Mala")}
              </label>
              <input
                id="drawer-refund-method"
                type="text"
                value={refundMethod}
                onChange={(e) => setRefundMethod(e.target.value)}
                placeholder={t(
                  "e.g. Telebirr, CBE, cash",
                  "ለምሳሌ ቴሌብር፣ CBE፣ ጥሬ ገንዘብ",
                  "fkn Telebirr, CBE, maallaqa harkaa",
                )}
                className="min-h-11 w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="drawer-refund-reference"
                className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
              >
                {t("Reference", "ማጣቀሻ", "Wabii")}
              </label>
              <input
                id="drawer-refund-reference"
                type="text"
                value={refundReference}
                onChange={(e) => setRefundReference(e.target.value)}
                placeholder={t(
                  "e.g. refund transaction no.",
                  "ለምሳሌ የመመላሽ ግብይት ቁጥር",
                  "fkn lakkoofsa daldalaa deebisuu",
                )}
                className="min-h-11 w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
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
              placeholder={t(
                "e.g. Refunded in cash at the counter",
                "ለምሳሌ በቆጣሪው በጥሬ ገንዘብ ተመላሽ ሆኗል",
                "fkn kawaa irratti maallaqa harkaan deebi'eera",
              )}
              className={`w-full rounded-lg border bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:outline-none ${
                refundNote.trim()
                  ? "border-outline-variant/60 focus:border-primary"
                  : "border-danger/50 focus:border-danger"
              }`}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm" className="min-h-11"
              disabled={isBusy}
              onClick={() => setMode(null)}
            >
              {t("Cancel", "ሰርዝ", "Haqi")}
            </Button>
            <Button
              variant="danger"
              size="sm" className="min-h-11"
              loading={refundMutation.isPending}
              disabled={isBusy || !refundNote.trim() || !refundAmountValid}
              onClick={() => refundMutation.mutate()}
            >
              {t("Confirm refund", "መመላሽን አረጋግጥ", "Deebisuu mirkaneessi")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PaymentReviewDrawer({
  orderId,
  onClose,
  initialOrder,
  initialMode = null,
}: {
  orderId: string | null;
  onClose: () => void;
  initialOrder?: AdminOrder | null;
  initialMode?: PaymentActionMode;
}) {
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
      title={
        order
          ? `${t("Payment", "ክፍያ", "Kaffaltii")} · #${order.orderNumber}`
          : t("Payment", "ክፍያ", "Kaffaltii")
      }
      description={order ? formatDateTime(order.createdAt) : undefined}
      widthClass="sm:w-[620px] lg:w-[700px]"
      mobileFullScreen
      closeLabel={t("Close", "ዝጋ", "Cufi")}
    >
      {!orderId ? null : detailQuery.isLoading && !order ? (
        <DrawerSkeleton />
      ) : detailQuery.isError && !order ? (
        <ErrorState
          title={t(
            "Could not load payment",
            "ክፍያውን መጫን አልተቻለም",
            "Kaffaltii fe'uu hin dandeenye",
          )}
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
        <ReviewContent
          key={`${order.id}:${initialMode ?? "review"}`}
          order={order}
          initialMode={initialMode}
          onClose={onClose}
        />
      )}
    </Sheet>
  );
}

export { PaymentReviewDrawer };
