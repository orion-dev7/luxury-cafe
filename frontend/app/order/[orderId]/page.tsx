"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BellRing,
  CheckCircle2,
  ChefHat,
  Clock,
  RefreshCw,
  SearchX,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Utensils,
  WifiOff,
  XCircle,
} from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
import { publicApi } from "@/lib/api/public";
import { ApiError } from "@/lib/api/client";
import type { PublicOrder } from "@/types";
import { formatDateTime } from "@/lib/format";
import { getIntlLocale } from "@/lib/i18n";
import { getPollingIntervalMs } from "@/lib/tracking";
import { saveRecentOrder } from "@/lib/recentOrder";
import {
  ORDER_STATUS_META,
  ORDER_TYPE_LABELS,
  PAYMENT_STATUS_META,
  statusMetaOf,
} from "@/lib/labels";
import Button from "@/components/shared/Button";
import { OfflineIndicator } from "@/components/shared/OfflineIndicator";
import { Skeleton, SkeletonText } from "@/components/shared/Skeleton";
import StatusBadge from "@/components/shared/StatusBadge";
import { useToast } from "@/components/shared/Toast";
import { useOnline } from "@/hooks/useOnline";
import PaymentSection from "@/components/customer/tracking/PaymentSection";
import CancelRequestSection from "@/components/customer/tracking/CancelRequestSection";
import ReorderSheet from "@/components/customer/tracking/ReorderSheet";
import {
  FulfilmentSection,
  ItemsSection,
  OrderProgress,
  ReceiptSheet,
  TrackingTopBar,
} from "@/components/customer/tracking/TrackingPanels";
import PrintableReceipt from "@/components/customer/PrintableReceipt";
import {
  nextStepFor,
  type NextStepIcon,
  type NextStepTone,
  type Triple,
} from "@/components/customer/tracking/copy";

const NEXT_TONE_STYLES: Record<
  NextStepTone,
  { wrap: string; icon: string; eyebrow: string }
> = {
  neutral: {
    wrap: "bg-surface-container-low",
    icon: "bg-surface-container-high text-on-surface-muted",
    eyebrow: "text-on-surface-muted",
  },
  info: {
    wrap: "bg-info-container/60",
    icon: "bg-surface-container-lowest text-info",
    eyebrow: "text-info",
  },
  warning: {
    wrap: "bg-warning-container/70",
    icon: "bg-surface-container-lowest text-warning",
    eyebrow: "text-warning",
  },
  success: {
    wrap: "bg-success-container/70",
    icon: "bg-surface-container-lowest text-success",
    eyebrow: "text-success",
  },
  danger: {
    wrap: "bg-danger-container/70",
    icon: "bg-surface-container-lowest text-danger",
    eyebrow: "text-danger",
  },
};

function NextStepIconView({ icon }: { icon: NextStepIcon }) {
  switch (icon) {
    case "refresh":
      return <RefreshCw className="h-5 w-5" aria-hidden="true" />;
    case "alert":
      return <AlertTriangle className="h-5 w-5" aria-hidden="true" />;
    case "x":
      return <XCircle className="h-5 w-5" aria-hidden="true" />;
    case "check":
      return <ShieldCheck className="h-5 w-5" aria-hidden="true" />;
    case "chef":
      return <ChefHat className="h-5 w-5" aria-hidden="true" />;
    case "bell":
      return <BellRing className="h-5 w-5" aria-hidden="true" />;
    case "truck":
      return <Truck className="h-5 w-5" aria-hidden="true" />;
    case "done":
      return <CheckCircle2 className="h-5 w-5" aria-hidden="true" />;
    default:
      return <Clock className="h-5 w-5" aria-hidden="true" />;
  }
}

export default function OrderTrackingPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId: token } = use(params);
  const { t } = useLanguage();
  const tr = (value: Triple) => t(value[0], value[1], value[2]);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const online = useOnline();

  const [showVerification, setShowVerification] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [reorderOpen, setReorderOpen] = useState(false);
  const autoPrintState = useRef<"idle" | "scheduled" | "done">("idle");

  const orderQuery = useQuery({
    queryKey: ["publicOrder", token],
    queryFn: () => publicApi.getOrder(token),
    enabled: Boolean(token),
    staleTime: 0,
    // Adaptive polling: 3s while payment/early stage, 8s mid-order, 20s closed.
    // React Query pauses the interval while the tab is hidden and refetches on
    // focus and reconnect automatically.
    refetchInterval: (query) => {
      const data = query.state.data;
      return data ? getPollingIntervalMs(data) : false;
    },
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: (failureCount, error) => {
      if (
        error instanceof ApiError &&
        (error.status === 404 || error.status === 400)
      ) {
        return false;
      }
      return failureCount < 2;
    },
  });

  const order = orderQuery.data;
  const apiError = orderQuery.error instanceof ApiError ? orderQuery.error : null;
  const notFound = apiError?.status === 404;
  const lastUpdated = orderQuery.dataUpdatedAt
    ? new Date(orderQuery.dataUpdatedAt)
    : null;

  // Remember this order so the menu drawer/footer can link back to it.
  useEffect(() => {
    if (!order) return;
    saveRecentOrder({
      token: order.publicToken || token,
      orderNumber: order.orderNumber,
      branchId: order.branch.id,
      total: order.total,
      createdAt: order.createdAt,
    });
  }, [order, token]);

  // Auto-print from the admin device preference: opens this page with
  // `?print=1`, waits for the receipt data, then opens the browser print dialog.
  useEffect(() => {
    if (!order || autoPrintState.current !== "idle") return;
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("print") !== "1") return;
    autoPrintState.current = "scheduled";
    const timer = window.setTimeout(() => {
      autoPrintState.current = "done";
      window.print();
    }, 600);
    return () => {
      window.clearTimeout(timer);
      if (autoPrintState.current === "scheduled") {
        autoPrintState.current = "idle";
      }
    };
  }, [order]);

  const handleManualRefresh = async () => {
    const result = await orderQuery.refetch();
    if (result.isError) {
      if (result.error instanceof ApiError && result.error.status === 404) {
        return;
      }
      toast({
        type: "error",
        title: t(
          "Could not refresh",
          "ማደስ አልተቻለም",
          "Haaromsuu hin dandeenye",
        ),
        description: online
          ? t(
              "Check your connection and try again.",
              "ግንኙነትዎን ያረጋግጡና እንደገና ይሞክሩ።",
              "Wal qunnamtii kee ilaaliitii irra deebi'ii yaali.",
            )
          : t(
              "You're offline. We'll refresh when you reconnect.",
              "ከመስመር ውጭ ነዎት። ሲገናኙ እናድሳለን።",
              "Offline jirta. Yeroo wal qunnamtu ni haaromsina.",
            ),
      });
      return;
    }
    toast({
      type: "success",
      title: t("Order updated", "ትዕዛዙ ተዘምኗል", "Ajajni haaromfameera"),
      duration: 2500,
    });
  };

  const handlePaymentSubmitted = (updated: PublicOrder) => {
    queryClient.setQueryData(["publicOrder", token], updated);
    setShowVerification(false);
    const paid = updated.paymentStatus === "PAID";
    toast({
      type: "success",
      title: paid
        ? t(
            "Payment confirmed",
            "ክፍያ ተረጋግጧል",
            "Kaffaltiin mirkaneeffameera",
          )
        : t(
            "Reference received",
            "ማጣቀሻ ተቀብለናል",
            "Wabiin fudhatameera",
          ),
      description: paid
        ? t(
            "Your payment is verified and the kitchen has been notified.",
            "ክፍያዎ ተረጋግጧል ኩሽናውም ተነግሯል።",
            "Kaffaltiin kee mirkanaa'eera, kushinaanis beeksifteera.",
          )
        : t(
            "We're verifying your payment. This page updates automatically.",
            "ክፍያዎን በማረጋገጥ ላይ ነን። ይህ ገጽ በራሱ ይታደሳል።",
            "Kaffaltii kee mirkaneessaa jirra. Fuulli kun ofumaan ni haaroma.",
          ),
    });
    void orderQuery.refetch();
  };

  /* ─── Not found ────────────────────────────────────────────────────────── */

  if (notFound) {
    return (
      <div className="min-h-screen bg-surface font-sans text-on-surface">
        <a href="#main-content" className="skip-link">
          {t("Skip to content", "ወደ ይዘት ዝለል", "Gara Qabiyyee Darbi")}
        </a>
        <OfflineIndicator />
        <TrackingTopBar menuHref="/" />
        <main
          id="main-content"
          className="mx-auto flex max-w-lg items-center px-4 py-16"
        >
          <div className="w-full rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-8 text-center shadow-xs">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-surface-container-high text-on-surface-muted">
              <SearchX className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="font-display text-2xl font-semibold text-on-surface">
              {t("Order not found", "ትዕዛዝ አልተገኘም", "Ajajni hin argamne")}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-on-surface-muted">
              {t(
                "This tracking link is invalid or the order no longer exists. Check that you opened the full link.",
                "ይህ የመከታተያ አገናኝ ልክ አይደለም ወይም ትዕዛዙ አሁን የለም። ሙሉውን አገናኝ ከከፈቱ ያረጋግጡ።",
                "Liinkiin hordoffii kun sirrii miti ykn ajajni kun hin jiru. Liinkii guutuu akka bante mirkaneessi.",
              )}
            </p>
            <Link
              href="/"
              className="mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-on-primary shadow-xs"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {t("Back to Menu", "ወደ ምናሌ ተመለስ", "Gara Menyuu Deebi'i")}
            </Link>
          </div>
        </main>
      </div>
    );
  }

  /* ─── Initial error / offline ──────────────────────────────────────────── */

  if (!order) {
    if (orderQuery.isError) {
      return (
        <div className="min-h-screen bg-surface font-sans text-on-surface">
          <a href="#main-content" className="skip-link">
            {t("Skip to content", "ወደ ይዘት ዝለል", "Gara Qabiyyee Darbi")}
          </a>
          <OfflineIndicator />
          <TrackingTopBar menuHref="/" />
          <main
            id="main-content"
            className="mx-auto flex max-w-lg items-center px-4 py-16"
          >
            <div
              role="alert"
              className="w-full rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-8 text-center shadow-xs"
            >
              <div
                className={`mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full ${
                  online
                    ? "bg-danger-container text-danger"
                    : "bg-warning-container text-warning"
                }`}
              >
                {online ? (
                  <AlertCircle className="h-6 w-6" aria-hidden="true" />
                ) : (
                  <WifiOff className="h-6 w-6" aria-hidden="true" />
                )}
              </div>
              <h1 className="font-display text-2xl font-semibold text-on-surface">
                {online
                  ? t(
                      "Could not load your order",
                      "ትዕዛዝዎን መጫን አልተቻለም",
                      "Ajaja kee fe'uu hin dandeenye",
                    )
                  : t(
                      "You're offline",
                      "ከመስመር ውጭ ነዎት",
                      "Offline jirta",
                    )}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-on-surface-muted">
                {online
                  ? t(
                      "Check your connection and try again. Your order is safe.",
                      "ግንኙነትዎን ያረጋግጡና እንደገና ይሞክሩ። ትዕዛዝዎ ደህንነቱ የተጠበቀ ነው።",
                      "Wal qunnamtii kee ilaaliitii irra deebi'ii yaali. Ajajni kee nageenya qaba.",
                    )
                  : t(
                      "Connect to the internet to see your order status. We'll retry automatically when you're back online.",
                      "የትዕዛዝዎን ሁኔታ ለማየት ከኢንተርኔት ጋር ይገናኙ። ሲገናኙ በራስ-ሰር እንደገና እንሞክራለን።",
                      "Haala ajaja kee ilaaluuf interneedhaan wal qunnami. Yeroo deebitee wal qunnamtu ofumaan irra deebi'inee yaalla.",
                    )}
              </p>
              <div className="mt-6 flex flex-col items-center justify-center gap-2 sm:flex-row">
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => void orderQuery.refetch()}
                  loading={orderQuery.isFetching}
                  icon={<RefreshCw className="h-4 w-4" />}
                >
                  {t("Try again", "እንደገና ሞክር", "Irra Deebi'i Yaali")}
                </Button>
                <Link
                  href="/"
                  className="inline-flex h-11 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-on-surface-muted transition-colors hover:bg-surface-container hover:text-on-surface"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  {t("Back to Menu", "ወደ ምናሌ ተመለስ", "Gara Menyuu Deebi'i")}
                </Link>
              </div>
            </div>
          </main>
        </div>
      );
    }

    /* ─── Loading skeleton ─────────────────────────────────────────────── */

    return (
      <div className="min-h-screen bg-surface font-sans text-on-surface">
        <a href="#main-content" className="skip-link">
          {t("Skip to content", "ወደ ይዘት ዝለል", "Gara Qabiyyee Darbi")}
        </a>
        <OfflineIndicator />
        <TrackingTopBar menuHref="/" />
        <main
          id="main-content"
          aria-busy="true"
          className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6 sm:py-8"
        >
          <span role="status" className="sr-only">
            {t(
              "Loading your order…",
              "ትዕዛዝዎን በመጫን ላይ…",
              "Ajaja kee fe'aa jira…",
            )}
          </span>
          <div className="space-y-4 rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-5 shadow-xs sm:p-6">
            <Skeleton height={12} width={70} />
            <Skeleton height={34} width={150} />
            <Skeleton height={12} width={220} />
            <div className="mt-4 space-y-2.5 rounded-xl border border-outline-variant/50 p-4">
              <Skeleton height={10} width={110} />
              <Skeleton height={18} width="55%" />
              <SkeletonText lines={2} />
            </div>
          </div>
          <div className="space-y-4 rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-5 shadow-xs sm:p-6">
            <Skeleton height={12} width={90} />
            <SkeletonText lines={4} />
          </div>
          <div className="space-y-3 rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-5 shadow-xs sm:p-6">
            <Skeleton height={18} width={140} />
            {[0, 1, 2].map((row) => (
              <div
                key={row}
                className="flex items-center justify-between gap-3 rounded-xl border border-outline-variant/40 p-3"
              >
                <div className="flex-1 space-y-2">
                  <Skeleton height={12} width="55%" />
                  <Skeleton height={10} width="35%" />
                </div>
                <Skeleton height={20} width={62} />
              </div>
            ))}
          </div>
        </main>
      </div>
    );
  }

  /* ─── Loaded order ─────────────────────────────────────────────────────── */

  const menuHref = order.branch?.slug
    ? `/b/${order.branch.slug}`
    : order.branch?.id
      ? `/?branchId=${order.branch.id}`
      : "/";
  const next = nextStepFor(order);
  const tone = NEXT_TONE_STYLES[next.tone];
  const orderMeta = statusMetaOf(ORDER_STATUS_META, order.status);
  const paymentMeta = statusMetaOf(PAYMENT_STATUS_META, order.paymentStatus);
  const branchName = order.branch?.name
    ? t(
        order.branch.name,
        order.branch.nameAm ?? order.branch.name,
        order.branch.nameOm ?? order.branch.name,
      )
    : null;
  const refreshFailed = orderQuery.isError;
  const canExpireNotice =
    order.status === "AWAITING_PAYMENT" &&
    Boolean(order.expiresAt) &&
    (order.paymentStatus === "UNPAID" || order.paymentStatus === "FAILED");

  return (
    <div className="min-h-screen bg-surface font-sans text-on-surface">
      <a href="#main-content" className="skip-link">
        {t("Skip to content", "ወደ ይዘት ዝለል", "Gara Qabiyyee Darbi")}
      </a>
      <OfflineIndicator />
      <TrackingTopBar
        menuHref={menuHref}
        onRefresh={() => void handleManualRefresh()}
        refreshing={orderQuery.isFetching}
        onOpenReceipt={() => setReceiptOpen(true)}
      />

      <main
        id="main-content"
        className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6 sm:py-8"
      >
        {/* Order hero + next step */}
        <section
          aria-live="polite"
          className="overflow-hidden rounded-2xl border border-outline-variant/70 bg-surface-container-lowest shadow-sm"
        >
          <div className="border-b border-outline-variant/50 bg-gradient-to-br from-primary-container/60 via-surface-container-lowest to-surface-container-lowest px-5 py-5 sm:px-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
                  {t("Order", "ትዕዛዝ", "Ajaja")}
                </p>
                <h1 className="mt-0.5 font-display text-3xl font-semibold leading-tight tracking-[-0.01em] text-on-surface sm:text-4xl">
                  #{order.orderNumber}
                </h1>
                <p className="mt-1.5 text-[11px] text-on-surface-muted">
                  {formatDateTime(order.createdAt)}
                  {branchName ? ` · ${branchName}` : ""}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <StatusBadge tone={orderMeta.tone} size="md" dot>
                  {tr(orderMeta.label)}
                </StatusBadge>
                <StatusBadge tone={paymentMeta.tone} size="sm">
                  {tr(paymentMeta.label)}
                </StatusBadge>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant/60 bg-surface-container-lowest/80 px-2.5 py-1 font-semibold text-on-surface-muted">
                {order.orderType === "DINE_IN" ? (
                  <Utensils className="h-3.5 w-3.5" aria-hidden="true" />
                ) : order.orderType === "DELIVERY" ? (
                  <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {tr(ORDER_TYPE_LABELS[order.orderType])}
              </span>
              {order.orderType === "DINE_IN" && order.tableNumber && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant/60 bg-surface-container-lowest/80 px-2.5 py-1 font-semibold text-on-surface-muted">
                  {t("Table", "ጠረጴዛ", "Minjaa")} #{order.tableNumber}
                </span>
              )}
              {order.orderType === "DELIVERY" && order.deliveryZoneName && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant/60 bg-surface-container-lowest/80 px-2.5 py-1 font-semibold text-on-surface-muted">
                  {order.deliveryZoneName}
                </span>
              )}
            </div>
          </div>

          <div className={`px-5 py-4 sm:px-6 ${tone.wrap}`}>
            <div className="flex items-start gap-3">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone.icon}`}
              >
                <NextStepIconView icon={next.icon} />
              </span>
              <div className="min-w-0">
                <p
                  className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${tone.eyebrow}`}
                >
                  {t(
                    "What happens next",
                    "ቀጣዩ ምን ይሆናል",
                    "Itti aanu maal ta'a",
                  )}
                </p>
                <h2 className="mt-0.5 font-display text-xl font-semibold leading-snug text-on-surface">
                  {tr(next.title)}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-on-surface-muted">
                  {tr(next.body)}
                </p>
                {canExpireNotice && order.expiresAt && (
                  <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-surface-container-lowest/70 px-2.5 py-1 text-[11px] font-semibold text-on-warning-container">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("Pay before", "ከዚህ በፊት ይክፈሉ", "Dura kaffali")}:{" "}
                    {formatDateTime(order.expiresAt)}
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Background refresh failure keeps last known state */}
        {refreshFailed && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/35 bg-warning-container/70 px-4 py-3 text-[11px] font-semibold text-on-warning-container"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {t(
                "Couldn't refresh — showing your last known status.",
                "ማደስ አልተቻለም — የመጨረሻውን የሚታወቅ ሁኔታ በማሳየት ላይ።",
                "Haaromsuu hin dandeenye — haala dhumarratti beekamaa jiru agarsiisaa jira.",
              )}
            </span>
            <button
              type="button"
              onClick={() => void handleManualRefresh()}
              className="inline-flex h-11 items-center rounded-lg border border-warning/35 bg-surface-container-lowest px-3 text-[11px] font-bold text-on-surface transition-colors hover:bg-surface-container-low"
            >
              {t("Retry", "እንደገና ሞክር", "Irra Deebi'i Yaali")}
            </button>
          </div>
        )}

        <PaymentSection
          order={order}
          token={token}
          showVerification={showVerification}
          onShowVerification={() => setShowVerification(true)}
          onHideVerification={() => setShowVerification(false)}
          onSubmitted={handlePaymentSubmitted}
        />

        <CancelRequestSection order={order} token={token} />

        <OrderProgress order={order} />

        <FulfilmentSection order={order} />

        <ItemsSection
          order={order}
          onOpenReceipt={() => setReceiptOpen(true)}
          onOrderAgain={() => setReorderOpen(true)}
        />

        <footer className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 pb-4 text-center text-[11px] text-on-surface-faint">
          <span className="inline-flex items-center gap-1.5">
            <RefreshCw
              className={`h-3 w-3 ${orderQuery.isFetching ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {online
              ? t(
                  "Updates automatically",
                  "በራሱ ይታደሳል",
                  "Ofumaan ni haaroma",
                )
              : t(
                  "Updates paused while offline",
                  "ከመስመር ውጭ ሲሆኑ ማደስ ቆሟል",
                  "Offline jirtuun haaromsi dhaabbateera",
                )}
          </span>
          {lastUpdated && (
            <span className="tabular-nums">
              · {t("Last updated", "መጨረሻ የታደሰው", "Dhumarratti haaromfame")}{" "}
              {lastUpdated.toLocaleTimeString(getIntlLocale(), {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          )}
        </footer>
      </main>

      <ReceiptSheet
        isOpen={receiptOpen}
        onClose={() => setReceiptOpen(false)}
        order={order}
      />
      <ReorderSheet
        isOpen={reorderOpen}
        onClose={() => setReorderOpen(false)}
        order={order}
        menuHref={menuHref}
      />
      <PrintableReceipt order={order} />
    </div>
  );
}
