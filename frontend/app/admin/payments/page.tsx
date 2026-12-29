"use client";

import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  Eye,
  RotateCcw,
  Store,
  Zap,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi } from "@/lib/api/admin";
import { adminErrorMessage } from "@/lib/adminErrors";
import type { AdminOrder } from "@/types";
import { formatCurrency, formatDateTime } from "@/lib/format";
import ErrorState from "@/components/shared/ErrorState";
import EmptyState from "@/components/shared/EmptyState";
import Button from "@/components/shared/Button";
import StatusBadge from "@/components/shared/StatusBadge";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { SkeletonList } from "@/components/shared/Skeleton";
import { useToast } from "@/components/shared/Toast";
import { formatMinutesLabel } from "@/components/admin/OrderAge";
import dynamic from "next/dynamic";
import type { PaymentActionMode } from "@/components/admin/PaymentReviewDrawer";
import { paymentUrgency } from "@/lib/orderUrgency";
import {
  buildDecisionAudit,
  isPaymentRejected,
  sortPaymentQueue,
} from "@/lib/paymentReview";
import { itemDisplayName, itemOptionSummary } from "@/lib/orderDisplay";
import {
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  statusMetaOf,
} from "@/lib/labels";

const PaymentReviewDrawer = dynamic(
  () => import("@/components/admin/PaymentReviewDrawer"),
  { ssr: false },
);

function PaymentsSkeleton() {
  return (
    <div className="space-y-5">
      <SkeletonList rows={4} />
      <SkeletonList rows={3} />
    </div>
  );
}

function PaymentsPageInner() {
  const { selectedBranch, branches } = useBranch();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const orderIdParam = searchParams.get("order");
  const openedFromUiRef = useRef(false);

  const [now, setNow] = useState<number>(() => Date.now());
  const [actionMode, setActionMode] = useState<{
    orderId: string;
    mode: PaymentActionMode;
  } | null>(null);
  const [cashTarget, setCashTarget] = useState<AdminOrder | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!orderIdParam) openedFromUiRef.current = false;
  }, [orderIdParam]);

  const paymentsQuery = useQuery({
    queryKey: ["adminPayments", selectedBranch?.id ?? "all"],
    queryFn: () => adminApi.getPayments(),
  });

  const paidQuery = useQuery({
    queryKey: ["adminOrders", selectedBranch?.id ?? "all", "paid-recent"],
    queryFn: () => adminApi.getOrders({ paymentStatus: "PAID", limit: 30 }),
  });

  const queue = useMemo(
    () => sortPaymentQueue(paymentsQuery.data?.queue ?? [], now),
    [paymentsQuery.data, now],
  );
  const awaiting = useMemo(
    () => paymentsQuery.data?.awaiting ?? [],
    [paymentsQuery.data],
  );
  const recentPaid = useMemo(
    () =>
      (paidQuery.data?.orders ?? []).filter(
        (order) => order.status !== "CANCELLED",
      ),
    [paidQuery.data],
  );

  const allOrders = useMemo(
    () => [...queue, ...awaiting, ...recentPaid],
    [queue, awaiting, recentPaid],
  );
  const initialOrder = useMemo(
    () =>
      orderIdParam
        ? allOrders.find((order) => order.id === orderIdParam) ?? null
        : null,
    [allOrders, orderIdParam],
  );
  const initialMode: PaymentActionMode =
    orderIdParam && actionMode?.orderId === orderIdParam
      ? actionMode.mode
      : null;

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["adminPayments"] });
    queryClient.invalidateQueries({ queryKey: ["adminOrders"] });
    queryClient.invalidateQueries({ queryKey: ["adminDashboard"] });
    queryClient.invalidateQueries({ queryKey: ["adminReports"] });
    queryClient.invalidateQueries({ queryKey: ["adminNotifications"] });
    if (orderIdParam) {
      queryClient.invalidateQueries({
        queryKey: ["adminOrder", orderIdParam],
      });
    }
  };

  const openOrder = (order: AdminOrder, mode: PaymentActionMode = null) => {
    setActionMode(mode ? { orderId: order.id, mode } : null);
    openedFromUiRef.current = true;
    router.push(`/admin/payments?order=${encodeURIComponent(order.id)}`);
  };

  const closeOrder = () => {
    setActionMode(null);
    if (openedFromUiRef.current) {
      openedFromUiRef.current = false;
      router.back();
    } else {
      router.replace("/admin/payments");
    }
  };

  const devMarkPaidMutation = useMutation({
    mutationFn: (orderId: string) => adminApi.devMarkOrderPaid(orderId),
    onSuccess: () => {
      invalidate();
      toast({
        title: t(
          "Order marked paid (dev)",
          "ትዕዛዝ ተከፍሏል ተብሎ ተምልክቷል (dev)",
          "Ajajni kaffalameera jedhamee mallattoo godhameera (dev)",
        ),
        description: t(
          "The order is now visible to the kitchen.",
          "ትዕዛዙ አሁን ለኩሽና ይታያል።",
          "Ajajni amma kushinaadhaaf mul'ata.",
        ),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t(
          "Could not mark order paid",
          "ትዕዛዙን የተከፈለ ማድረግ አልተቻለም",
          "Ajaja kaffalameera gochuu hin dandeenye",
        ),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const cashMutation = useMutation({
    mutationFn: (order: AdminOrder) =>
      adminApi.recordCashPayment(order.id, { amount: order.total }),
    onSuccess: () => {
      invalidate();
      setCashTarget(null);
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
      setCashTarget(null);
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

  const isBusy = cashMutation.isPending || devMarkPaidMutation.isPending;
  const showDevActions = process.env.NODE_ENV !== "production";

  const branchName = useMemo(() => {
    const map = new Map(branches.map((b) => [b.id, b]));
    return (branchId: string) => {
      const branch = map.get(branchId);
      if (!branch) return "";
      return t(branch.name, branch.nameAm, branch.nameOm);
    };
  }, [branches, t]);

  const renderOrderRow = (
    order: AdminOrder,
    opts?: { rightAction?: ReactNode; waiting?: boolean },
  ) => {
    const urgency = paymentUrgency(order, now);
    const waitingLabel = formatMinutesLabel(urgency.waitingMs / 60_000, t);
    const rejected = isPaymentRejected(order);
    const audit = rejected ? buildDecisionAudit(order) : null;
    const itemsSummary = order.items
      .map((item) => {
        const options = itemOptionSummary(item, t);
        return `${item.quantity}× ${itemDisplayName(item, t)}${
          options ? ` (${options})` : ""
        }`;
      })
      .join(", ");

    return (
      <div
        key={`${order.id}-${order.paymentStatus}`}
        className="flex flex-wrap items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-container/60"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openOrder(order)}
              className="inline-flex min-h-11 items-center text-sm font-bold text-on-surface transition-colors hover:text-primary"
            >
              #{order.orderNumber}
            </button>
            <StatusBadge tone={rejected ? "danger" : statusMetaOf(PAYMENT_STATUS_META, order.paymentStatus).tone} size="sm">
              {rejected
                ? t(
                    "Rejected",
                    "ተቀባይነት አላገኘም",
                    "Kufeera",
                  )
                : t(
                    ...statusMetaOf(PAYMENT_STATUS_META, order.paymentStatus).label,
                  )}
            </StatusBadge>
            <span className="text-[10px] font-semibold text-on-surface-muted">
              {t(...statusMetaOf(ORDER_STATUS_META, order.status).label)}
            </span>
            {!selectedBranch && branchName(order.branchId) && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-on-surface-faint">
                <Store className="h-3 w-3" aria-hidden="true" />
                {branchName(order.branchId)}
              </span>
            )}
            {opts?.waiting && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                  urgency.isOverdue
                    ? "bg-danger-container text-danger"
                    : urgency.level === "watch"
                      ? "bg-warning-container text-warning"
                      : "bg-surface-container text-on-surface-muted"
                }`}
              >
                <Clock className="h-3 w-3" aria-hidden="true" />
                {t("Waiting", "በመጠበቅ ላይ", "Eegaa jira")} {waitingLabel}
              </span>
            )}
          </div>
          <p className="mt-1 truncate text-[11px] text-on-surface-muted">
            {order.customerName}
            {order.customerPhone ? ` · ${order.customerPhone}` : ""} ·{" "}
            {formatDateTime(order.createdAt)}
          </p>
          {itemsSummary && (
            <p className="mt-0.5 truncate text-[11px] text-on-surface-faint">
              {itemsSummary}
            </p>
          )}
          {order.latestAttempt?.reason && (
            <p className="mt-0.5 truncate text-[10px] font-medium text-warning">
              {order.latestAttempt.reason}
            </p>
          )}
          {rejected && (
            <p className="mt-0.5 truncate text-[10px] font-semibold text-danger">
              {t(
                "Payment rejected",
                "ክፍያ ተቀባይነት አላገኘም",
                "Kaffaltiin kufeera",
              )}
              {audit?.decidedBy ? ` · ${audit.decidedBy}` : ""}
              {audit?.decidedAt ? ` · ${formatDateTime(audit.decidedAt)}` : ""}
            </p>
          )}
        </div>

        <div className="shrink-0 text-right">
          <p className="text-sm font-black tabular-nums text-on-surface">
            {formatCurrency(order.total)}
          </p>
          {order.paymentReference && (
            <p className="max-w-28 truncate font-mono text-[10px] text-on-surface-faint">
              {order.paymentReference}
            </p>
          )}
        </div>

        {opts?.rightAction ?? (
          <Button
            variant="secondary"
            size="sm"
            icon={<Eye className="min-h-11 h-3.5 w-3.5" />}
            onClick={() => openOrder(order)}
          >
            {t("Review", "ግምገማ", "Gamaggama")}
          </Button>
        )}
      </div>
    );
  };

  const canCashOrder = (order: AdminOrder) =>
    order.status === "AWAITING_PAYMENT" &&
    order.paymentStatus !== "PAID" &&
    order.paymentStatus !== "REFUNDED";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-on-surface">
          {t("Payments", "ክፍያዎች", "Kaffaltiiwwan")}
        </h1>
        <p className="mt-1 text-xs font-medium text-on-surface-muted">
          {t(
            "Compare each submitted transfer with the expected account, then approve it before the kitchen starts preparing.",
            "የቀረበውን ዝውውር ከሚጠበቀው መለያ ጋር ያመሳስሉ፣ ከዚያም ኩሽና ከመዘጋጀቱ በፊት ያጽድቁ።",
            "Dabarsa dhiyaate herrega eegamu waliin madaalii, sana booda osoo kushinaan hin qopheessin dura mirkaneessi.",
          )}
        </p>
      </div>

      {paymentsQuery.isLoading ? (
        <PaymentsSkeleton />
      ) : paymentsQuery.isError ? (
        <ErrorState
          title={t(
            "Failed to load payments",
            "ክፍያዎችን መጫን አልተሳካም",
            "Kaffaltiiwwan fe'uu hin milkoofne",
          )}
          onRetry={() => paymentsQuery.refetch()}
        />
      ) : (
        <>
          {/* Verification queue */}
          <section className="overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs">
            <div className="flex items-center justify-between border-b border-outline-variant/40 px-5 py-3.5">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-on-surface">
                  <AlertTriangle
                    className="h-4 w-4 text-warning"
                    aria-hidden="true"
                  />
                  {t(
                    "Payment review queue",
                    "የክፍያ ግምገማ ወረፋ",
                    "Tarree Gamaggama Kaffaltii",
                  )}
                </h2>
                <p className="mt-0.5 text-[11px] text-on-surface-muted">
                  {t(
                    "Submitted payments waiting for verification or manual review",
                    "ለማረጋገጥ ወይም በእጅ ግምገማ የሚጠብቁ የቀረቡ ክፍያዎች",
                    "Kaffaltiiwwan dhiyaatan kanneen mirkaneessa ykn gamaggama harkaa eegaa jiran",
                  )}
                </p>
              </div>
              <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-on-surface-muted">
                {queue.length}
              </span>
            </div>

            {queue.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-7 w-7" />}
                title={t(
                  "No payments waiting for review",
                  "በግምገማ የሚጠበቅ ክፍያ የለም",
                  "Kaffaltiin gamaggama eegaa jiru hin jiru",
                )}
                description={t(
                  "New payment submissions will appear here.",
                  "አዲስ የክፍያ ማስገቢያዎች እዚህ ይታያሉ።",
                  "Galchawwan kaffaltii haaraan asitti mul'atu.",
                )}
                className="py-8"
              />
            ) : (
              <div className="divide-y divide-outline-variant/40">
                {queue.map((order) =>
                  renderOrderRow(order, { waiting: true }),
                )}
              </div>
            )}
          </section>

          {/* Awaiting payment */}
          <section className="overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs">
            <div className="flex items-center justify-between border-b border-outline-variant/40 px-5 py-3.5">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-on-surface">
                  <Clock
                    className="h-4 w-4 text-on-surface-faint"
                    aria-hidden="true"
                  />
                  {t(
                    "Awaiting payment",
                    "ክፍያ በመጠበቅ ላይ",
                    "Kaffaltii Eegaa Jira",
                  )}
                </h2>
                <p className="mt-0.5 text-[11px] text-on-surface-muted">
                  {t(
                    "Orders created but not yet paid — these are never sent to the kitchen.",
                    "የተፈጠሩ ግን ያልተከፈሉ ትዕዛዞች — እነዚህ ወደ ኩሽና አይላኩም።",
                    "Ajajawwan uumaman garuu hin kaffalamne — kunniin gara kushinaa hin ergamu.",
                  )}
                </p>
              </div>
              <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-on-surface-muted">
                {awaiting.length}
              </span>
            </div>

            {awaiting.length === 0 ? (
              <EmptyState
                icon={<Clock className="h-7 w-7" />}
                title={t(
                  "No unpaid orders",
                  "ያልተከፈለ ትዕዛዝ የለም",
                  "Ajajni hin kaffalamne hin jiru",
                )}
                description={t(
                  "Unpaid checkouts will appear here until they expire.",
                  "ያልተከፈሉ ማዘዣዎች እስኪያበቁ ድረስ እዚህ ይታያሉ።",
                  "Ajajawwan hin kaffalamne hanga yeroon isaanii xumuramutti asitti mul'atu.",
                )}
                className="py-8"
              />
            ) : (
              <div className="divide-y divide-outline-variant/40">
                {awaiting.map((order) =>
                  renderOrderRow(order, {
                    rightAction: (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {canCashOrder(order) && (
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={<Banknote className="min-h-11 h-3.5 w-3.5" />}
                            disabled={isBusy}
                            onClick={() => setCashTarget(order)}
                          >
                            {t("Cash", "ጥሬ ገንዘብ", "Maallaqa Harkaa")}
                          </Button>
                        )}
                        {showDevActions &&
                          order.status === "AWAITING_PAYMENT" && (
                            <Button
                              variant="secondary"
                              size="sm"
                              icon={<Zap className="min-h-11 h-3.5 w-3.5" />}
                              loading={
                                devMarkPaidMutation.isPending &&
                                devMarkPaidMutation.variables === order.id
                              }
                              disabled={isBusy}
                              onClick={() =>
                                devMarkPaidMutation.mutate(order.id)
                              }
                            >
                              {t(
                                "Mark paid (dev)",
                                "ተከፍሏል ምልክት አድርግ (dev)",
                                "Kaffalameera mallattoo godhi (dev)",
                              )}
                            </Button>
                          )}
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<Eye className="min-h-11 h-3.5 w-3.5" />}
                          onClick={() => openOrder(order)}
                        >
                          {t("Review", "ግምገማ", "Gamaggama")}
                        </Button>
                      </div>
                    ),
                  }),
                )}
              </div>
            )}
          </section>

          {/* Recently paid */}
          <section className="overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs">
            <div className="flex items-center justify-between border-b border-outline-variant/40 px-5 py-3.5">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-on-surface">
                  <Banknote
                    className="h-4 w-4 text-success"
                    aria-hidden="true"
                  />
                  {t(
                    "Recently paid",
                    "በቅርቡ የተከፈሉ",
                    "Dhiyeenya kana kaffalaman",
                  )}
                </h2>
                <p className="mt-0.5 text-[11px] text-on-surface-muted">
                  {t(
                    "Paid orders — record a refund here if money was returned",
                    "የተከፈሉ ትዕዛዞች — ገንዘብ ከተመለሰ እዚህ መመላሽ ይመዝገቡ",
                    "Ajajawwan kaffalaman — maallaqni deebi'e yoo ta'e deebisuu asitti galmeessi",
                  )}
                </p>
              </div>
              <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-on-surface-muted">
                {recentPaid.length}
              </span>
            </div>

            {paidQuery.isLoading ? (
              <div className="p-4">
                <SkeletonList rows={3} />
              </div>
            ) : recentPaid.length === 0 ? (
              <EmptyState
                icon={<Banknote className="h-7 w-7" />}
                title={t(
                  "No paid orders yet",
                  "እስካሁን የተከፈለ ትዕዛዝ የለም",
                  "Ammaaf ajajni kaffalame hin jiru",
                )}
                description={t(
                  "Approved and verified payments will appear here.",
                  "የተጸደቁ እና የተረጋገጡ ክፍያዎች እዚህ ይታያሉ።",
                  "Kaffaltiiwwan mirkanaa'anii fi mirkaneeffaman asitti mul'atu.",
                )}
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
                        icon={<RotateCcw className="min-h-11 h-3.5 w-3.5" />}
                        onClick={() => openOrder(order, "refund")}
                      >
                        {t("Refund", "መመላሽ", "Deebisuu")}
                      </Button>
                    ),
                  }),
                )}
              </div>
            )}
          </section>
        </>
      )}

      {orderIdParam && (
        <PaymentReviewDrawer
          orderId={orderIdParam}
          initialOrder={initialOrder}
          initialMode={initialMode}
          onClose={closeOrder}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(cashTarget)}
        onClose={() => setCashTarget(null)}
        onConfirm={() => {
          if (cashTarget) cashMutation.mutate(cashTarget);
        }}
        title={
          cashTarget
            ? `${t("Record cash payment", "የጥሬ ገንዘብ ክፍያ መዝግብ", "Kaffaltii maallaqa harkaa galmeessi")} · #${cashTarget.orderNumber}`
            : t(
                "Record cash payment",
                "የጥሬ ገንዘብ ክፍያ መዝግብ",
                "Kaffaltii maallaqa harkaa galmeessi",
              )
        }
        description={
          cashTarget
            ? t(
                `Confirm ${formatCurrency(cashTarget.total)} was received in cash. The order will be marked paid and sent to the kitchen.`,
                `${formatCurrency(cashTarget.total)} በጥሬ ገንዘብ መቀበሉን ያረጋግጡ። ትዕዛዙ የተከፈለ ሆኖ ወደ ኩሽና ይላካል።`,
                `${formatCurrency(cashTarget.total)} maallaqa harkaan fudhatamuu isaa mirkaneessi. Ajajni kaffalamee gara kushinaa ergama.`,
              )
            : undefined
        }
        confirmLabel={t(
          "Confirm cash payment",
          "የጥሬ ገንዘብ ክፍያን አረጋግጥ",
          "Kaffaltii maallaqa harkaa mirkaneessi",
        )}
        cancelLabel={t("Cancel", "ሰርዝ", "Haqi")}
        variant="info"
        loading={cashMutation.isPending}
      />
    </div>
  );
}

function PaymentsPageFallback() {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="skeleton-shimmer h-7 w-32 rounded-md bg-surface-container-high/80" />
        <div className="skeleton-shimmer h-3 w-72 rounded-sm bg-surface-container-high/80" />
      </div>
      <PaymentsSkeleton />
    </div>
  );
}

export default function AdminPaymentsPage() {
  return (
    <Suspense fallback={<PaymentsPageFallback />}>
      <PaymentsPageInner />
    </Suspense>
  );
}
